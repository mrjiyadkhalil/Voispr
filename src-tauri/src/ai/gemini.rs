use crate::error::VoisprError;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use reqwest::{Client, StatusCode};
use serde::Deserialize;
use serde_json::json;
use std::time::Instant;

const GEMINI_BASE_URL: &str = "https://generativelanguage.googleapis.com/v1beta/models";

#[derive(Deserialize)]
struct GeminiResponse {
    candidates: Option<Vec<GeminiCandidate>>,
}

#[derive(Deserialize)]
struct GeminiCandidate {
    content: Option<GeminiContent>,
}

#[derive(Deserialize)]
struct GeminiContent {
    parts: Option<Vec<GeminiPart>>,
}

#[derive(Deserialize)]
struct GeminiPart {
    text: Option<String>,
}

fn map_reqwest_err(err: reqwest::Error) -> VoisprError {
    if err.is_connect() || err.is_timeout() {
        VoisprError::NetworkOffline(err.to_string())
    } else {
        VoisprError::ProviderError(format!("Gemini request error: {err}"))
    }
}

fn map_status(status: StatusCode, body: &str) -> VoisprError {
    match status {
        StatusCode::UNAUTHORIZED | StatusCode::FORBIDDEN => {
            VoisprError::InvalidApiKey("Google Gemini".to_string())
        }
        StatusCode::BAD_REQUEST if body.contains("API_KEY_INVALID") => {
            VoisprError::InvalidApiKey("Google Gemini".to_string())
        }
        StatusCode::TOO_MANY_REQUESTS => VoisprError::RateLimited("Google Gemini".to_string()),
        _ => VoisprError::ProviderError(format!("Gemini HTTP {}: {}", status.as_u16(), body)),
    }
}

fn extract_text(parsed: GeminiResponse) -> String {
    parsed
        .candidates
        .unwrap_or_default()
        .into_iter()
        .next()
        .and_then(|c| c.content)
        .and_then(|c| c.parts)
        .unwrap_or_default()
        .into_iter()
        .filter_map(|p| p.text)
        .collect::<Vec<_>>()
        .join("")
        .trim()
        .to_string()
}

pub async fn cleanup_gemini(
    client: &Client,
    api_key: &str,
    model: &str,
    system_prompt: &str,
    raw_text: &str,
) -> Result<String, VoisprError> {
    let url = format!("{GEMINI_BASE_URL}/{model}:generateContent");
    let body = json!({
        "systemInstruction": {
            "parts": [{ "text": system_prompt }]
        },
        "contents": [{
            "role": "user",
            "parts": [{ "text": raw_text }]
        }],
        "generationConfig": {
            "temperature": 0.0,
            "thinkingConfig": {
                "thinkingBudget": 0
            }
        }
    });

    let resp = client
        .post(&url)
        .header("x-goog-api-key", api_key)
        .json(&body)
        .send()
        .await
        .map_err(map_reqwest_err)?;

    let status = resp.status();
    if !status.is_success() {
        let text = resp.text().await.unwrap_or_default();
        return Err(map_status(status, &text));
    }

    let parsed: GeminiResponse = resp
        .json()
        .await
        .map_err(|e| VoisprError::ProviderError(format!("Gemini JSON parse error: {e}")))?;

    Ok(extract_text(parsed))
}

pub async fn transcribe_and_clean_gemini_audio(
    client: &Client,
    api_key: &str,
    model: &str,
    system_prompt: &str,
    wav_bytes: &[u8],
) -> Result<String, VoisprError> {
    let url = format!("{GEMINI_BASE_URL}/{model}:generateContent");
    let audio_b64 = BASE64.encode(wav_bytes);

    let body = json!({
        "systemInstruction": {
            "parts": [{ "text": system_prompt }]
        },
        "contents": [{
            "role": "user",
            "parts": [
                {
                    "inlineData": {
                        "mimeType": "audio/wav",
                        "data": audio_b64
                    }
                },
                {
                    "text": "Transcribe and format this voice dictation following all system instructions. Output ONLY the final text."
                }
            ]
        }],
        "generationConfig": {
            "temperature": 0.0,
            "thinkingConfig": {
                "thinkingBudget": 0
            }
        }
    });

    let resp = client
        .post(&url)
        .header("x-goog-api-key", api_key)
        .json(&body)
        .send()
        .await
        .map_err(map_reqwest_err)?;

    let status = resp.status();
    if !status.is_success() {
        let text = resp.text().await.unwrap_or_default();
        return Err(map_status(status, &text));
    }

    let parsed: GeminiResponse = resp
        .json()
        .await
        .map_err(|e| VoisprError::ProviderError(format!("Gemini audio JSON parse error: {e}")))?;

    Ok(extract_text(parsed))
}

pub async fn test_gemini_connection(
    client: &Client,
    api_key: &str,
    model: &str,
) -> Result<u64, VoisprError> {
    let started = Instant::now();
    let url = format!("{GEMINI_BASE_URL}/{model}");
    let resp = client
        .get(&url)
        .header("x-goog-api-key", api_key)
        .send()
        .await
        .map_err(map_reqwest_err)?;

    let status = resp.status();
    if !status.is_success() {
        let text = resp.text().await.unwrap_or_default();
        return Err(map_status(status, &text));
    }

    Ok(started.elapsed().as_millis() as u64)
}
