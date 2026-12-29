use crate::error::VoisprError;
use hound::{SampleFormat, WavSpec, WavWriter};
use std::io::Cursor;

pub const TARGET_SAMPLE_RATE: u32 = 16_000;

/// Mix interleaved multi-channel f32 audio down to mono and resample to 16 kHz signed 16-bit PCM.
pub fn resample_to_16khz_mono(samples: &[f32], channels: usize, src_rate: u32) -> Vec<i16> {
    if samples.is_empty() || channels == 0 || src_rate == 0 {
        return Vec::new();
    }

    let frame_count = samples.len() / channels;
    if frame_count == 0 {
        return Vec::new();
    }

    let mut mono = Vec::with_capacity(frame_count);
    for frame in samples.chunks_exact(channels) {
        let sum: f32 = frame.iter().copied().sum();
        mono.push((sum / channels as f32).clamp(-1.0, 1.0));
    }

    if src_rate == TARGET_SAMPLE_RATE {
        return mono
            .into_iter()
            .map(|s| (s * i16::MAX as f32).round() as i16)
            .collect();
    }

    let ratio = src_rate as f64 / TARGET_SAMPLE_RATE as f64;
    let out_len = ((mono.len() as f64) / ratio).floor() as usize;
    let mut out = Vec::with_capacity(out_len);

    for i in 0..out_len {
        let src_pos = i as f64 * ratio;
        let idx = src_pos.floor() as usize;
        let frac = (src_pos - idx as f64) as f32;
        let s0 = mono[idx];
        let s1 = mono.get(idx + 1).copied().unwrap_or(s0);
        let interp = (s0 + (s1 - s0) * frac).clamp(-1.0, 1.0);
        out.push((interp * i16::MAX as f32).round() as i16);
    }

    out
}

/// Strip leading and trailing silence while preserving `pad_ms` of natural breath room on each edge.
pub fn trim_edge_silence(
    samples: &[i16],
    sample_rate: u32,
    threshold: i16,
    pad_ms: u32,
) -> Vec<i16> {
    if samples.is_empty() {
        return Vec::new();
    }
    let thresh = threshold.unsigned_abs();
    let first = samples.iter().position(|s| s.unsigned_abs() >= thresh);
    let last = samples.iter().rposition(|s| s.unsigned_abs() >= thresh);

    match (first, last) {
        (Some(start), Some(end)) if start <= end => {
            let pad = ((sample_rate as u64 * pad_ms as u64) / 1000) as usize;
            let s = start.saturating_sub(pad);
            let e = (end + pad + 1).min(samples.len());
            samples[s..e].to_vec()
        }
        _ => Vec::new(),
    }
}

/// Encode 16 kHz mono 16-bit PCM into an in-memory WAV byte buffer.
pub fn encode_wav_16khz_mono(samples: &[i16]) -> Result<Vec<u8>, VoisprError> {
    let spec = WavSpec {
        channels: 1,
        sample_rate: TARGET_SAMPLE_RATE,
        bits_per_sample: 16,
        sample_format: SampleFormat::Int,
    };

    let mut cursor = Cursor::new(Vec::with_capacity(samples.len() * 2 + 44));
    {
        let mut writer = WavWriter::new(&mut cursor, spec)
            .map_err(|e| VoisprError::MicUnavailable(format!("WAV header error: {e}")))?;
        for &sample in samples {
            writer
                .write_sample(sample)
                .map_err(|e| VoisprError::MicUnavailable(format!("WAV write error: {e}")))?;
        }
        writer
            .finalize()
            .map_err(|e| VoisprError::MicUnavailable(format!("WAV finalize error: {e}")))?;
    }

    Ok(cursor.into_inner())
}

pub fn pcm_i16_to_le_bytes(samples: &[i16]) -> Vec<u8> {
    let mut bytes = Vec::with_capacity(samples.len() * 2);
    for &s in samples {
        bytes.extend_from_slice(&s.to_le_bytes());
    }
    bytes
}

/// Compute perceptual normalized RMS in `0.0..=1.0` for waveform bar animation.
pub fn compute_rms_normalized(samples: &[f32]) -> f32 {
    if samples.is_empty() {
        return 0.0;
    }
    let sum_sq: f32 = samples.iter().map(|s| s * s).sum();
    let rms = (sum_sq / samples.len() as f32).sqrt();
    // Apply gentle speech gain curve so normal voice fills 0.25..0.95 smoothly.
    (rms * 4.5).clamp(0.0, 1.0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use hound::WavReader;

    #[test]
    fn resamples_48khz_stereo_to_16khz_mono_wav() {
        // 0.1s of 48kHz stereo = 4800 frames = 9600 samples -> 1600 mono 16kHz samples
        let mut stereo = Vec::with_capacity(9600);
        for i in 0..4800 {
            let v = ((i as f32) * 0.05).sin() * 0.5;
            stereo.push(v);
            stereo.push(v);
        }

        let pcm = resample_to_16khz_mono(&stereo, 2, 48_000);
        assert_eq!(pcm.len(), 1600);

        let wav = encode_wav_16khz_mono(&pcm).expect("encode wav");
        let reader = WavReader::new(Cursor::new(wav)).expect("read wav");
        let spec = reader.spec();
        assert_eq!(spec.sample_rate, 16_000);
        assert_eq!(spec.channels, 1);
        assert_eq!(spec.bits_per_sample, 16);
    }

    #[test]
    fn trims_leading_and_trailing_silence_with_padding() {
        let mut samples = vec![0i16; 16_000]; // 1s silence
        samples.extend(vec![2000i16; 1600]); // 100ms speech
        samples.extend(vec![0i16; 16_000]); // 1s silence

        let trimmed = trim_edge_silence(&samples, 16_000, 300, 100);
        // 100ms left pad (1600) + 100ms speech (1600) + 100ms right pad (1600) = 4800
        assert_eq!(trimmed.len(), 4800);
    }
}
