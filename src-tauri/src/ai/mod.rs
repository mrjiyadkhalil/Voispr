pub mod gemini;
pub mod groq;
pub mod prompt;
pub mod soniox;

use crate::ai::prompt::{
    build_cleanup_system_prompt, build_whisper_prompt_hint, match_exact_snippet, PromptContext,
};
use crate::audio::wav::pcm_i16_to_le_bytes;
use crate::db::{AppSettings, DictionaryEntry, LlmProvider, PipelineMode, Snippet, SttProvider};
use crate::error::VoisprError;
use crate::paste::active_app::ActiveAppContext;
use crate::secrets::{get_api_key, AiProvider};
use reqwest::Client;

#[derive(Debug, Clone)]
pub struct PipelineOutput {
    pub raw_text: Option<String>,
    pub cleaned_text: String,
    pub stt_provider_label: String,
    pub llm_provider_label: Option<String>,
}

pub struct PipelineInput<'a> {
    pub settings: &'a AppSettings,
    pub active_app: &'a ActiveAppContext,
    pub dictionary: &'a [DictionaryEntry],
    pub snippets: &'a [Snippet],
    pub wav_bytes: Vec<u8>,
    pub pcm_16k: &'a [i16],
    pub pre_streamed_stt: Option<String>,
}

pub async fn run_dictation_pipeline(
    client: &Client,
    input: PipelineInput<'_>,
) -> Result<PipelineOutput, VoisprError> {
    let settings = input.settings;
    let prompt_ctx = PromptContext {
        language_mode: settings.language_mode,
        style_mode: settings.style_mode,
        app_name: &input.active_app.app_name,
        app_category: input.active_app.category,
        bangla_dari: settings.bangla_dari,
        keep_english_script_in_banglish: settings.keep_english_script_in_banglish,
        remove_fillers: settings.remove_fillers,
        auto_self_correction: settings.auto_self_correction,
        smart_lists: settings.smart_lists,
        dictionary: input.dictionary,
        snippets: input.snippets,
    };
    let system_prompt = build_cleanup_system_prompt(&prompt_ctx);

    match settings.pipeline_mode {
        PipelineMode::GeminiDirectAudio => {
            let api_key = get_api_key(AiProvider::Gemini)?;
            let cleaned = gemini::transcribe_and_clean_gemini_audio(
                client,
                &api_key,
                &settings.gemini_audio_model,
                &system_prompt,
                &input.wav_bytes,
            )
            .await?;

            if cleaned.is_empty() {
                return Err(VoisprError::AudioTooShort);
            }

            // Also honor exact snippet match in direct audio mode.
            let final_text = match_exact_snippet(&cleaned, input.snippets).unwrap_or(cleaned);

            Ok(PipelineOutput {
                raw_text: None,
                cleaned_text: final_text,
                stt_provider_label: "gemini_direct".to_string(),
                llm_provider_label: Some("gemini".to_string()),
            })
        }
        PipelineMode::TwoStep => {
            let (raw_text, stt_label) = match input.pre_streamed_stt {
                Some(streamed) if !streamed.trim().is_empty() => {
                    (streamed.trim().to_string(), "soniox".to_string())
                }
                _ => match settings.stt_provider {
                    SttProvider::Groq => {
                        let api_key = get_api_key(AiProvider::Groq)?;
                        let hint =
                            build_whisper_prompt_hint(input.dictionary, settings.language_mode);
                        let raw = groq::transcribe_groq(
                            client,
                            &api_key,
                            &settings.stt_model,
                            input.wav_bytes,
                            &hint,
                            settings.language_mode,
                        )
                        .await?;
                        (raw, "groq".to_string())
                    }
                    SttProvider::Soniox => {
                        let api_key = get_api_key(AiProvider::Soniox)?;
                        let pcm_bytes = pcm_i16_to_le_bytes(input.pcm_16k);
                        let model = if settings.stt_model.starts_with("stt-") {
                            settings.stt_model.as_str()
                        } else {
                            "stt-rt-v5"
                        };
                        let raw = soniox::transcribe_soniox_pcm(
                            &api_key,
                            model,
                            &pcm_bytes,
                            settings.language_mode,
                            input.dictionary,
                        )
                        .await?;
                        (raw, "soniox".to_string())
                    }
                },
            };

            if raw_text.trim().is_empty() {
                return Err(VoisprError::AudioTooShort);
            }

            // Deterministic < 1ms snippet fast-path before invoking cleanup LLM.
            if let Some(expanded) = match_exact_snippet(&raw_text, input.snippets) {
                return Ok(PipelineOutput {
                    raw_text: Some(raw_text),
                    cleaned_text: expanded,
                    stt_provider_label: stt_label,
                    llm_provider_label: Some("snippet_fast_path".to_string()),
                });
            }

            let (cleaned_text, llm_label) = match settings.llm_provider {
                LlmProvider::None => (raw_text.clone(), None),
                LlmProvider::Gemini => {
                    let api_key = get_api_key(AiProvider::Gemini)?;
                    let cleaned = gemini::cleanup_gemini(
                        client,
                        &api_key,
                        &settings.llm_model,
                        &system_prompt,
                        &raw_text,
                    )
                    .await?;
                    (
                        if cleaned.is_empty() {
                            raw_text.clone()
                        } else {
                            cleaned
                        },
                        Some("gemini".to_string()),
                    )
                }
                LlmProvider::Groq => {
                    let api_key = get_api_key(AiProvider::Groq)?;
                    let cleaned = groq::cleanup_groq(
                        client,
                        &api_key,
                        &settings.llm_model,
                        &system_prompt,
                        &raw_text,
                    )
                    .await?;
                    (
                        if cleaned.is_empty() {
                            raw_text.clone()
                        } else {
                            cleaned
                        },
                        Some("groq".to_string()),
                    )
                }
            };

            Ok(PipelineOutput {
                raw_text: Some(raw_text),
                cleaned_text,
                stt_provider_label: stt_label,
                llm_provider_label: llm_label,
            })
        }
    }
}
