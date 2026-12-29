use crate::audio::wav::{compute_rms_normalized, pcm_i16_to_le_bytes, resample_to_16khz_mono};
use crate::error::VoisprError;
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::SampleFormat;
use crossbeam_channel::{bounded, Receiver, Sender};
use serde::Serialize;
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};
use tokio::sync::mpsc::UnboundedSender;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioDeviceInfo {
    pub name: String,
    pub is_default: bool,
}

#[derive(Debug)]
pub struct CapturedAudio {
    pub pcm_16k: Vec<i16>,
    pub duration_ms: u64,
    pub peak_rms: f32,
}

pub fn list_input_devices() -> Result<Vec<AudioDeviceInfo>, VoisprError> {
    let host = cpal::default_host();
    let default_name = host
        .default_input_device()
        .and_then(|d| d.name().ok())
        .unwrap_or_default();

    let devices = host
        .input_devices()
        .map_err(|e| VoisprError::MicUnavailable(e.to_string()))?;

    let mut result = Vec::new();
    for dev in devices {
        if let Ok(name) = dev.name() {
            result.push(AudioDeviceInfo {
                is_default: name == default_name,
                name,
            });
        }
    }
    Ok(result)
}

pub struct AudioRecorder {
    stop_tx: Option<Sender<()>>,
    result_rx: Receiver<Result<CapturedAudio, VoisprError>>,
    join_handle: Option<JoinHandle<()>>,
}

impl AudioRecorder {
    pub fn start(
        preferred_device: Option<String>,
        on_level: Arc<dyn Fn(f32) + Send + Sync>,
        live_pcm_tx: Option<UnboundedSender<Vec<u8>>>,
    ) -> Result<Self, VoisprError> {
        let (stop_tx, stop_rx) = bounded::<()>(1);
        let (ready_tx, ready_rx) = bounded::<Result<(), VoisprError>>(1);
        let (result_tx, result_rx) = bounded::<Result<CapturedAudio, VoisprError>>(1);

        let join_handle = thread::spawn(move || {
            let host = cpal::default_host();
            let device = match preferred_device
                .as_deref()
                .filter(|name| !name.trim().is_empty())
            {
                Some(target) => host
                    .input_devices()
                    .ok()
                    .and_then(|mut devs| devs.find(|d| d.name().ok().as_deref() == Some(target)))
                    .or_else(|| host.default_input_device()),
                None => host.default_input_device(),
            };

            let Some(device) = device else {
                let _ = ready_tx.send(Err(VoisprError::MicUnavailable(
                    "No microphone input device found".to_string(),
                )));
                return;
            };

            let config = match device.default_input_config() {
                Ok(c) => c,
                Err(e) => {
                    let _ = ready_tx.send(Err(VoisprError::MicUnavailable(e.to_string())));
                    return;
                }
            };

            let sample_format = config.sample_format();
            let channels = config.channels() as usize;
            let sample_rate = config.sample_rate().0;
            let stream_config: cpal::StreamConfig = config.into();

            let pcm_buffer = Arc::new(Mutex::new(Vec::<i16>::with_capacity(16_000 * 15)));
            let peak_rms = Arc::new(Mutex::new(0.0f32));
            let last_emit = Arc::new(Mutex::new(Instant::now() - Duration::from_millis(50)));

            let process_f32 = {
                let pcm_buffer = Arc::clone(&pcm_buffer);
                let peak_rms = Arc::clone(&peak_rms);
                let last_emit = Arc::clone(&last_emit);
                let on_level = Arc::clone(&on_level);
                move |chunk: &[f32]| {
                    let rms = compute_rms_normalized(chunk);
                    if let Ok(mut p) = peak_rms.lock() {
                        if rms > *p {
                            *p = rms;
                        }
                    }
                    if let Ok(mut last) = last_emit.lock() {
                        if last.elapsed() >= Duration::from_millis(33) {
                            *last = Instant::now();
                            on_level(rms);
                        }
                    }

                    let resampled = resample_to_16khz_mono(chunk, channels, sample_rate);
                    if !resampled.is_empty() {
                        if let Some(ref tx) = live_pcm_tx {
                            let _ = tx.send(pcm_i16_to_le_bytes(&resampled));
                        }
                        if let Ok(mut buf) = pcm_buffer.lock() {
                            buf.extend_from_slice(&resampled);
                        }
                    }
                }
            };

            let err_fn = |err| {
                eprintln!("cpal audio stream error: {err}");
            };

            let stream_res = match sample_format {
                SampleFormat::F32 => device.build_input_stream(
                    &stream_config,
                    move |data: &[f32], _| process_f32(data),
                    err_fn,
                    None,
                ),
                SampleFormat::I16 => device.build_input_stream(
                    &stream_config,
                    move |data: &[i16], _| {
                        let floats: Vec<f32> =
                            data.iter().map(|&s| s as f32 / i16::MAX as f32).collect();
                        process_f32(&floats);
                    },
                    err_fn,
                    None,
                ),
                SampleFormat::U16 => device.build_input_stream(
                    &stream_config,
                    move |data: &[u16], _| {
                        let floats: Vec<f32> =
                            data.iter().map(|&s| (s as f32 / 32768.0) - 1.0).collect();
                        process_f32(&floats);
                    },
                    err_fn,
                    None,
                ),
                other => {
                    let _ = ready_tx.send(Err(VoisprError::MicUnavailable(format!(
                        "Unsupported sample format: {other:?}"
                    ))));
                    return;
                }
            };

            let stream = match stream_res {
                Ok(s) => s,
                Err(e) => {
                    let _ = ready_tx.send(Err(VoisprError::MicUnavailable(e.to_string())));
                    return;
                }
            };

            if let Err(e) = stream.play() {
                let _ = ready_tx.send(Err(VoisprError::MicUnavailable(e.to_string())));
                return;
            }

            let started = Instant::now();
            let _ = ready_tx.send(Ok(()));

            // Block until stop signal is received; dropping `stream` closes the mic cleanly.
            let _ = stop_rx.recv();
            drop(stream);

            let duration_ms = started.elapsed().as_millis() as u64;
            let pcm_16k = pcm_buffer
                .lock()
                .map(|mut g| std::mem::take(&mut *g))
                .unwrap_or_default();
            let peak = peak_rms.lock().map(|g| *g).unwrap_or(0.0);

            let _ = result_tx.send(Ok(CapturedAudio {
                pcm_16k,
                duration_ms,
                peak_rms: peak,
            }));
        });

        match ready_rx.recv_timeout(Duration::from_secs(3)) {
            Ok(Ok(())) => Ok(Self {
                stop_tx: Some(stop_tx),
                result_rx,
                join_handle: Some(join_handle),
            }),
            Ok(Err(e)) => Err(e),
            Err(_) => Err(VoisprError::MicUnavailable(
                "Timed out opening microphone stream".to_string(),
            )),
        }
    }

    pub fn stop(mut self) -> Result<CapturedAudio, VoisprError> {
        if let Some(tx) = self.stop_tx.take() {
            let _ = tx.send(());
        }
        let captured = self
            .result_rx
            .recv_timeout(Duration::from_secs(3))
            .map_err(|_| {
                VoisprError::MicUnavailable("Audio thread did not stop cleanly".into())
            })??;
        if let Some(handle) = self.join_handle.take() {
            let _ = handle.join();
        }
        Ok(captured)
    }

    pub fn abort(mut self) {
        if let Some(tx) = self.stop_tx.take() {
            let _ = tx.send(());
        }
        if let Some(handle) = self.join_handle.take() {
            let _ = handle.join();
        }
    }
}
