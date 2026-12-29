use crate::ai::{run_dictation_pipeline, soniox, PipelineInput};
use crate::audio::capture::AudioRecorder;
use crate::audio::wav::{encode_wav_16khz_mono, trim_edge_silence, TARGET_SAMPLE_RATE};
use crate::db::{AppSettings, Database, PipelineMode, SttProvider, TranscriptRecord};
use crate::error::VoisprError;
use crate::paste::active_app::{capture_active_app, ActiveAppContext};
use crate::paste::{clipboard_safe_paste, copy_to_clipboard_only};
use crate::pill_window;
use crate::secrets::{get_api_key, AiProvider};
use crate::tray;
use chrono::Utc;
use reqwest::Client;
use serde::Serialize;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::async_runtime::JoinHandle;
use tauri::{AppHandle, Emitter};
use tokio::sync::mpsc::UnboundedSender;
use uuid::Uuid;

const SHORT_TAP_GUARD_MS: u64 = 350;
const HANDS_FREE_RAPID_CANCEL_MS: u64 = 500;
const SILENCE_RMS_FLOOR: f32 = 0.012;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum DictationMode {
    PushToTalk,
    HandsFree,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "phase", rename_all = "snake_case")]
pub enum DictationStatePayload {
    Idle,
    Listening {
        mode: DictationMode,
        started_at_ms: i64,
        language_mode: String,
    },
    Processing {
        language_mode: String,
    },
    Pasted {
        latency_ms: u64,
        text_preview: String,
    },
    Error {
        code: String,
        message: String,
        can_retry: bool,
        transcript_id: Option<String>,
    },
}

struct ActiveSession {
    mode: DictationMode,
    started_instant: Instant,
    active_app: ActiveAppContext,
    recorder: AudioRecorder,
    live_pcm_tx: Option<UnboundedSender<Vec<u8>>>,
    soniox_handle: Option<JoinHandle<Result<String, VoisprError>>>,
}

pub struct AppState {
    pub db: Database,
    pub app_data_dir: PathBuf,
    pub http_client: Client,
    settings: Mutex<AppSettings>,
    phase: Mutex<DictationStatePayload>,
    active_session: Mutex<Option<ActiveSession>>,
    last_transcript: Mutex<Option<String>>,
    cancel_flag: Arc<AtomicBool>,
    pill_temp_hidden: Arc<AtomicBool>,
}

impl AppState {
    pub fn new(db: Database, app_data_dir: PathBuf) -> Result<Self, VoisprError> {
        let settings = db.load_settings()?;
        let http_client = Client::builder()
            .timeout(Duration::from_secs(30))
            .connect_timeout(Duration::from_secs(10))
            .build()
            .map_err(|e| VoisprError::ProviderError(format!("HTTP client init error: {e}")))?;

        Ok(Self {
            db,
            app_data_dir,
            http_client,
            settings: Mutex::new(settings),
            phase: Mutex::new(DictationStatePayload::Idle),
            active_session: Mutex::new(None),
            last_transcript: Mutex::new(None),
            cancel_flag: Arc::new(AtomicBool::new(false)),
            pill_temp_hidden: Arc::new(AtomicBool::new(false)),
        })
    }

    pub fn get_settings(&self) -> AppSettings {
        self.settings.lock().map(|g| g.clone()).unwrap_or_default()
    }

    pub fn update_settings(&self, new_settings: AppSettings) -> Result<AppSettings, VoisprError> {
        self.db.save_settings(&new_settings)?;
        if let Ok(mut guard) = self.settings.lock() {
            *guard = new_settings.clone();
        }
        Ok(new_settings)
    }

    pub fn current_state(&self) -> DictationStatePayload {
        self.phase
            .lock()
            .map(|g| g.clone())
            .unwrap_or(DictationStatePayload::Idle)
    }

    pub fn is_listening(&self) -> bool {
        matches!(
            self.current_state(),
            DictationStatePayload::Listening { .. }
        )
    }

    pub fn is_active(&self) -> bool {
        matches!(
            self.current_state(),
            DictationStatePayload::Listening { .. } | DictationStatePayload::Processing { .. }
        )
    }

    pub fn get_last_transcript(&self) -> Option<String> {
        self.last_transcript.lock().ok().and_then(|g| g.clone())
    }

    pub fn set_and_emit_state(&self, app: &AppHandle, payload: DictationStatePayload) {
        if let Ok(mut guard) = self.phase.lock() {
            *guard = payload.clone();
        }
        let settings = self.get_settings();
        tray::update_tray_state(app, &payload);
        pill_window::sync_pill_for_state(
            app,
            &payload,
            &settings,
            self.pill_temp_hidden.load(Ordering::SeqCst),
        );
        let _ = app.emit("voispr://state", &payload);
    }

    pub fn is_pill_temporarily_hidden(&self) -> bool {
        self.pill_temp_hidden.load(Ordering::SeqCst)
    }

    pub fn clear_temporary_pill_hide(&self) {
        self.pill_temp_hidden.store(false, Ordering::SeqCst);
    }

    pub fn hide_pill_for_duration(&self, app: &AppHandle, duration: Duration) {
        self.pill_temp_hidden.store(true, Ordering::SeqCst);
        let cur = self.current_state();
        let settings = self.get_settings();
        pill_window::sync_pill_for_state(app, &cur, &settings, true);

        let flag = Arc::clone(&self.pill_temp_hidden);
        let app_clone = app.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(duration).await;
            if flag.swap(false, Ordering::SeqCst) {
                if let Some(st) = tauri::Manager::try_state::<Arc<AppState>>(&app_clone) {
                    let cur_state = st.current_state();
                    let cur_settings = st.get_settings();
                    pill_window::sync_pill_for_state(&app_clone, &cur_state, &cur_settings, false);
                }
            }
        });
    }

    pub fn start_dictation(&self, app: &AppHandle, mode: DictationMode) -> Result<(), VoisprError> {
        {
            let guard = self
                .active_session
                .lock()
                .map_err(|_| VoisprError::ProviderError("Session mutex poisoned".into()))?;
            if guard.is_some() {
                return Ok(());
            }
        }

        self.cancel_flag.store(false, Ordering::SeqCst);
        let settings = self.get_settings();
        let active_app = capture_active_app();

        // If Soniox real-time WebSocket is configured, stream live PCM chunks during speech.
        let (live_pcm_tx, soniox_handle) = if settings.pipeline_mode == PipelineMode::TwoStep
            && settings.stt_provider == SttProvider::Soniox
        {
            if let Ok(api_key) = get_api_key(AiProvider::Soniox) {
                let (tx, rx) = tokio::sync::mpsc::unbounded_channel();
                let dict = self.db.list_dictionary().unwrap_or_default();
                let model = if settings.stt_model.starts_with("stt-") {
                    settings.stt_model.clone()
                } else {
                    "stt-rt-v5".to_string()
                };
                let lang = settings.language_mode;
                let handle = tauri::async_runtime::spawn(async move {
                    soniox::stream_soniox_ws(api_key, model, lang, dict, rx).await
                });
                (Some(tx), Some(handle))
            } else {
                (None, None)
            }
        } else {
            (None, None)
        };

        let app_clone = app.clone();
        let on_level: Arc<dyn Fn(f32) + Send + Sync> = Arc::new(move |rms: f32| {
            let _ = app_clone.emit("pill://audio-level", rms);
        });

        let recorder = AudioRecorder::start(
            settings.audio_device_name.clone(),
            on_level,
            live_pcm_tx.clone(),
        )
        .inspect_err(|e| {
            self.set_and_emit_state(
                app,
                DictationStatePayload::Error {
                    code: e.code().to_string(),
                    message: e.to_string(),
                    can_retry: false,
                    transcript_id: None,
                },
            );
        })?;

        let started_at_ms = Utc::now().timestamp_millis();
        {
            let mut guard = self
                .active_session
                .lock()
                .map_err(|_| VoisprError::ProviderError("Session mutex poisoned".into()))?;
            *guard = Some(ActiveSession {
                mode,
                started_instant: Instant::now(),
                active_app,
                recorder,
                live_pcm_tx,
                soniox_handle,
            });
        }

        self.set_and_emit_state(
            app,
            DictationStatePayload::Listening {
                mode,
                started_at_ms,
                language_mode: settings.language_mode.as_str().to_string(),
            },
        );
        Ok(())
    }

    pub fn cancel_dictation(&self, app: &AppHandle) {
        self.cancel_flag.store(true, Ordering::SeqCst);
        if let Ok(mut guard) = self.active_session.lock() {
            if let Some(session) = guard.take() {
                drop(session.live_pcm_tx);
                if let Some(handle) = session.soniox_handle {
                    handle.abort();
                }
                session.recorder.abort();
            }
        }
        self.set_and_emit_state(app, DictationStatePayload::Idle);
    }

    pub fn toggle_hands_free(self: &Arc<Self>, app: &AppHandle) -> Result<(), VoisprError> {
        let existing_mode = self
            .active_session
            .lock()
            .ok()
            .and_then(|g| g.as_ref().map(|s| (s.mode, s.started_instant.elapsed())));

        match existing_mode {
            Some((DictationMode::HandsFree, elapsed)) => {
                if elapsed < Duration::from_millis(HANDS_FREE_RAPID_CANCEL_MS) {
                    self.cancel_dictation(app);
                    Ok(())
                } else {
                    self.spawn_stop_and_process(app.clone());
                    Ok(())
                }
            }
            Some((DictationMode::PushToTalk, _)) => {
                // Upgrade active PTT session to stop & process if triggered.
                self.spawn_stop_and_process(app.clone());
                Ok(())
            }
            None => self.start_dictation(app, DictationMode::HandsFree),
        }
    }

    pub fn spawn_stop_and_process(self: &Arc<Self>, app: AppHandle) {
        let state = Arc::clone(self);
        tauri::async_runtime::spawn(async move {
            let _ = state.stop_and_process(&app).await;
        });
    }

    pub async fn stop_and_process(
        &self,
        app: &AppHandle,
    ) -> Result<Option<TranscriptRecord>, VoisprError> {
        let session = {
            let mut guard = self
                .active_session
                .lock()
                .map_err(|_| VoisprError::ProviderError("Session mutex poisoned".into()))?;
            guard.take()
        };

        let Some(session) = session else {
            return Ok(None);
        };

        // Close live PCM channel so Soniox knows speech ended.
        drop(session.live_pcm_tx);

        let elapsed_ms = session.started_instant.elapsed().as_millis() as u64;
        let captured = tokio::task::spawn_blocking(move || session.recorder.stop())
            .await
            .map_err(|e| VoisprError::MicUnavailable(e.to_string()))??;

        // Guard against accidental brief taps (< 350ms) or dead silence.
        if elapsed_ms < SHORT_TAP_GUARD_MS
            || captured.duration_ms < SHORT_TAP_GUARD_MS
            || captured.peak_rms < SILENCE_RMS_FLOOR
            || captured.pcm_16k.is_empty()
        {
            if let Some(handle) = session.soniox_handle {
                handle.abort();
            }
            self.set_and_emit_state(app, DictationStatePayload::Idle);
            return Ok(None);
        }

        let mut effective_settings = self.get_settings();
        effective_settings.style_mode = self.db.resolve_style_for_app(
            &session.active_app.app_name,
            &session.active_app.window_title,
            effective_settings.style_mode,
        );
        let settings = effective_settings;
        self.set_and_emit_state(
            app,
            DictationStatePayload::Processing {
                language_mode: settings.language_mode.as_str().to_string(),
            },
        );

        let processing_started = Instant::now();
        let pcm_final = if settings.trim_silence {
            let trimmed = trim_edge_silence(&captured.pcm_16k, TARGET_SAMPLE_RATE, 320, 120);
            if trimmed.is_empty() {
                captured.pcm_16k
            } else {
                trimmed
            }
        } else {
            captured.pcm_16k
        };

        let wav_bytes = encode_wav_16khz_mono(&pcm_final)?;
        let transcript_id = Uuid::new_v4().to_string();
        let rel_audio_path = if settings.audio_retention_days > 0 {
            self.save_audio_file(&transcript_id, &wav_bytes).ok()
        } else {
            None
        };

        let pre_streamed_stt = match session.soniox_handle {
            Some(handle) => handle.await.ok().and_then(|r| r.ok()),
            None => None,
        };

        if self.cancel_flag.load(Ordering::SeqCst) {
            self.set_and_emit_state(app, DictationStatePayload::Idle);
            return Err(VoisprError::Cancelled);
        }

        let dictionary = self.db.list_dictionary().unwrap_or_default();
        let snippets = self.db.list_snippets().unwrap_or_default();

        let pipeline_res = run_dictation_pipeline(
            &self.http_client,
            PipelineInput {
                settings: &settings,
                active_app: &session.active_app,
                dictionary: &dictionary,
                snippets: &snippets,
                wav_bytes: wav_bytes.clone(),
                pcm_16k: &pcm_final,
                pre_streamed_stt,
            },
        )
        .await;

        if self.cancel_flag.load(Ordering::SeqCst) {
            self.set_and_emit_state(app, DictationStatePayload::Idle);
            return Err(VoisprError::Cancelled);
        }

        let latency_ms = processing_started.elapsed().as_millis() as u64;

        match pipeline_res {
            Ok(output) => {
                let word_count = output.cleaned_text.split_whitespace().count() as i64;
                let record = TranscriptRecord {
                    id: transcript_id,
                    created_at: Utc::now().timestamp_millis(),
                    status: "completed".to_string(),
                    raw_text: output.raw_text,
                    cleaned_text: Some(output.cleaned_text.clone()),
                    language_mode: settings.language_mode.as_str().to_string(),
                    style_mode: settings.style_mode.as_str().to_string(),
                    target_app: Some(session.active_app.app_name),
                    stt_provider: output.stt_provider_label,
                    llm_provider: output.llm_provider_label,
                    audio_path: rel_audio_path,
                    audio_duration_ms: captured.duration_ms as i64,
                    latency_ms: latency_ms as i64,
                    word_count,
                    error_message: None,
                };

                let _ = self.db.upsert_transcript(&record);
                let _ = self
                    .db
                    .record_daily_stat(word_count, captured.duration_ms as i64);

                if let Ok(mut last) = self.last_transcript.lock() {
                    *last = Some(output.cleaned_text.clone());
                }

                let text_to_paste = output.cleaned_text.clone();
                let auto_paste = settings.auto_paste;
                let restore_cb = settings.restore_clipboard;
                let paste_res = tokio::task::spawn_blocking(move || {
                    if auto_paste {
                        clipboard_safe_paste(&text_to_paste, restore_cb)
                    } else {
                        copy_to_clipboard_only(&text_to_paste)
                    }
                })
                .await
                .map_err(|e| VoisprError::PasteError(e.to_string()))?;

                if let Err(err) = paste_res {
                    self.set_and_emit_state(
                        app,
                        DictationStatePayload::Error {
                            code: err.code().to_string(),
                            message: err.to_string(),
                            can_retry: false,
                            transcript_id: Some(record.id.clone()),
                        },
                    );
                    return Err(err);
                }

                let preview: String = output.cleaned_text.chars().take(60).collect();
                self.set_and_emit_state(
                    app,
                    DictationStatePayload::Pasted {
                        latency_ms,
                        text_preview: preview,
                    },
                );
                let _ = app.emit("voispr://history-updated", &record);

                // Reset pill & tray back to Idle cleanly after brief confirmation flash.
                let app_reset = app.clone();
                tauri::async_runtime::spawn(async move {
                    tokio::time::sleep(Duration::from_millis(700)).await;
                    if let Some(st) = tauri::Manager::try_state::<Arc<AppState>>(&app_reset) {
                        if matches!(st.current_state(), DictationStatePayload::Pasted { .. }) {
                            st.set_and_emit_state(&app_reset, DictationStatePayload::Idle);
                        }
                    }
                });

                Ok(Some(record))
            }
            Err(err) => {
                // Always save audio on failure so the user never loses speech and can Retry later.
                let saved_audio = rel_audio_path
                    .or_else(|| self.save_audio_file(&transcript_id, &wav_bytes).ok());

                let status = if matches!(err, VoisprError::NetworkOffline(_)) {
                    "offline_queued"
                } else {
                    "failed"
                };

                let failed_record = TranscriptRecord {
                    id: transcript_id.clone(),
                    created_at: Utc::now().timestamp_millis(),
                    status: status.to_string(),
                    raw_text: None,
                    cleaned_text: None,
                    language_mode: settings.language_mode.as_str().to_string(),
                    style_mode: settings.style_mode.as_str().to_string(),
                    target_app: Some(session.active_app.app_name),
                    stt_provider: format!("{:?}", settings.stt_provider).to_lowercase(),
                    llm_provider: Some(format!("{:?}", settings.llm_provider).to_lowercase()),
                    audio_path: saved_audio.clone(),
                    audio_duration_ms: captured.duration_ms as i64,
                    latency_ms: latency_ms as i64,
                    word_count: 0,
                    error_message: Some(err.to_string()),
                };

                let _ = self.db.upsert_transcript(&failed_record);
                let _ = app.emit("voispr://history-updated", &failed_record);

                self.set_and_emit_state(
                    app,
                    DictationStatePayload::Error {
                        code: err.code().to_string(),
                        message: err.to_string(),
                        can_retry: saved_audio.is_some(),
                        transcript_id: Some(transcript_id),
                    },
                );
                Err(err)
            }
        }
    }

    pub async fn retry_transcript(
        &self,
        app: &AppHandle,
        transcript_id: &str,
    ) -> Result<TranscriptRecord, VoisprError> {
        let existing = self
            .db
            .get_transcript(transcript_id)?
            .ok_or_else(|| VoisprError::DatabaseError("Transcript not found".into()))?;

        let rel_path = existing.audio_path.clone().ok_or_else(|| {
            VoisprError::MicUnavailable("No saved audio available for retry".into())
        })?;
        let full_path = self.app_data_dir.join(&rel_path);
        let wav_bytes = std::fs::read(&full_path)
            .map_err(|e| VoisprError::MicUnavailable(format!("Could not read saved audio: {e}")))?;

        let pcm_16k = {
            let mut reader = hound::WavReader::new(std::io::Cursor::new(&wav_bytes))
                .map_err(|e| VoisprError::MicUnavailable(format!("Invalid saved WAV: {e}")))?;
            reader
                .samples::<i16>()
                .filter_map(Result::ok)
                .collect::<Vec<_>>()
        };

        let target_app_name = existing
            .target_app
            .clone()
            .unwrap_or_else(|| "Unknown".to_string());
        let mut effective_settings = self.get_settings();
        effective_settings.style_mode =
            self.db
                .resolve_style_for_app(&target_app_name, "", effective_settings.style_mode);
        let settings = effective_settings;
        self.set_and_emit_state(
            app,
            DictationStatePayload::Processing {
                language_mode: settings.language_mode.as_str().to_string(),
            },
        );

        let started = Instant::now();
        let dictionary = self.db.list_dictionary().unwrap_or_default();
        let snippets = self.db.list_snippets().unwrap_or_default();
        let active_app = ActiveAppContext {
            app_name: existing
                .target_app
                .clone()
                .unwrap_or_else(|| "Unknown".to_string()),
            window_title: String::new(),
            category: "general",
        };

        let output = run_dictation_pipeline(
            &self.http_client,
            PipelineInput {
                settings: &settings,
                active_app: &active_app,
                dictionary: &dictionary,
                snippets: &snippets,
                wav_bytes,
                pcm_16k: &pcm_16k,
                pre_streamed_stt: None,
            },
        )
        .await?;

        let latency_ms = started.elapsed().as_millis() as i64;
        let word_count = output.cleaned_text.split_whitespace().count() as i64;
        let updated = TranscriptRecord {
            status: "completed".to_string(),
            raw_text: output.raw_text,
            cleaned_text: Some(output.cleaned_text.clone()),
            stt_provider: output.stt_provider_label,
            llm_provider: output.llm_provider_label,
            latency_ms,
            word_count,
            error_message: None,
            ..existing
        };

        self.db.upsert_transcript(&updated)?;
        if let Ok(mut last) = self.last_transcript.lock() {
            *last = Some(output.cleaned_text.clone());
        }
        let _ = app.emit("voispr://history-updated", &updated);
        self.set_and_emit_state(app, DictationStatePayload::Idle);
        Ok(updated)
    }

    pub fn paste_last_transcript(&self) -> Result<String, VoisprError> {
        let text = self
            .get_last_transcript()
            .or_else(|| {
                self.db
                    .list_transcripts(None, 5)
                    .ok()
                    .and_then(|list| list.into_iter().find_map(|t| t.cleaned_text))
            })
            .ok_or_else(|| VoisprError::ClipboardError("No recent transcript available".into()))?;

        let restore = self.get_settings().restore_clipboard;
        clipboard_safe_paste(&text, restore)?;
        Ok(text)
    }

    fn save_audio_file(&self, id: &str, wav_bytes: &[u8]) -> Result<String, VoisprError> {
        let audio_dir = self.app_data_dir.join("audio");
        std::fs::create_dir_all(&audio_dir)
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        let rel = format!("audio/{id}.wav");
        let full = self.app_data_dir.join(&rel);
        std::fs::write(&full, wav_bytes).map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        Ok(rel)
    }
}
