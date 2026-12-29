use crate::db::LanguageMode;
use crate::error::VoisprError;
use reqwest::{multipart, Client, StatusCode};
use serde::{Deserialize, Serialize};
use std::time::Instant;

const GROQ_BASE_URL: &str = "https://api.groq.com/openai/v1";

#[derive(Deserialize)]
struct TranscriptionResponse {
    text: String,
}

#[derive(Serialize)]
struct ChatRequest<'a> {
    model: &'a str,
    temperature: f32,
    messages: Vec<ChatMessage<'a>>,
}

#[derive(Serialize)]
struct ChatMessage<'a> {
    role: &'a str,
    content: &'a str,
}

#[derive(Deserialize)]
struct ChatResponse {
    choices: Vec<ChatChoice>,
}

#[derive(Deserialize)]
struct ChatChoice {
    message: ChatChoiceMessage,
}

#[derive(Deserialize)]
struct ChatChoiceMessage {
    content: String,
}

fn map_reqwest_err(err: reqwest::Error) -> VoisprError {
    if err.is_connect() || err.is_timeout() {
        VoisprError::NetworkOffline(err.to_string())
    } else {
        VoisprError::ProviderError(format!("Groq request error: {err}"))
    }
}

fn map_status(status: StatusCode, body: &str) -> VoisprError {
    match status {
        StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN => {
            VoisprError::InvalidApiKey("Groq".to_string())
        }
        StatusCode::TOO_MANY_REQUESTS => VoisprError::RateLimited("Groq".to_string()),
        _ => VoisprError::ProviderError(format!("Groq HTTP {}: {}", status.as_u16(), body)),
    }
}

pub async fn transcribe_groq(
    client: &Client,
    api_key: &str,
    model: &str,
    wav_bytes: Vec<u8>,
    prompt_hint: &str,
    language_mode: LanguageMode,
) -> Result<String, VoisprError> {
    let file_part = multipart::Part::bytes(wav_bytes)
        .file_name("dictation.wav")
        .mime_str("audio/wav")
        .map_err(|e| VoisprError::ProviderError(e.to_string()))?;

    let mut form = multipart::Form::new()
        .part("file", file_part)
        .text("model", model.to_string())
        .text("temperature", "0")
        .text("response_format", "json");

    if !prompt_hint.trim().is_empty() {
        form = form.text("prompt", prompt_hint.to_string());
    }

    match language_mode {
        LanguageMode::EnglishOnly => {
            form = form.text("language", "en");
        }
        LanguageMode::PureBangla => {
            form = form.text("language", "bn");
        }
        LanguageMode::BanglishBnEn | LanguageMode::Auto => {}
    }

    let resp = client
        .post(format!("{GROQ_BASE_URL}/audio/transcriptions"))
        .bearer_auth(api_key)
        .multipart(form)
        .send()
        .await
        .map_err(map_reqwest_err)?;

    let status = resp.status();
    if !status.is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(map_status(status, &body));
    }

    let parsed: TranscriptionResponse = resp
        .json()
        .await
        .map_err(|e| VoisprError::ProviderError(format!("Groq JSON parse error: {e}")))?;

    Ok(parsed.text.trim().to_string())
}

pub async fn cleanup_groq(
    client: &Client,
    api_key: &str,
    model: &str,
    system_prompt: &str,
    raw_text: &str,
) -> Result<String, VoisprError> {
    let payload = ChatRequest {
        model,
        temperature: 0.0,
        messages: vec![
            ChatMessage {
                role: "system",
                content: system_prompt,
            },
            ChatMessage {
                role: "user",
                content: raw_text,
            },
        ],
    };

    let resp = client
        .post(format!("{GROQ_BASE_URL}/chat/completions"))
        .bearer_auth(api_key)
        .json(&payload)
        .send()
        .await
        .map_err(map_reqwest_err)?;

    let status = resp.status();
    if !status.is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(map_status(status, &body));
    }

    let parsed: ChatResponse = resp
        .json()
        .await
        .map_err(|e| VoisprError::ProviderError(format!("Groq cleanup JSON error: {e}")))?;

    let text = parsed
        .choices
        .into_iter()
        .next()
        .map(|c| c.message.content.trim().to_string())
        .unwrap_or_default();

    Ok(text)
}

pub async fn test_groq_connection(client: &Client, api_key: &str) -> Result<u64, VoisprError> {
    let started = Instant::now();
    let resp = client
        .get(format!("{GROQ_BASE_URL}/models"))
        .bearer_auth(api_key)
        .send()
        .await
        .map_err(map_reqwest_err)?;

    let status = resp.status();
    if !status.is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(map_status(status, &body));
    }
    Ok(started.elapsed().as_millis() as u64)
}
