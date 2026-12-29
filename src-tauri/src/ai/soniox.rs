use crate::db::{DictionaryEntry, LanguageMode};
use crate::error::VoisprError;
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use serde_json::json;
use std::time::Instant;
use tokio::sync::mpsc::UnboundedReceiver;
use tokio_tungstenite::{connect_async, tungstenite::Message};

const SONIOX_WS_URL: &str = "wss://stt-rt.soniox.com/transcribe-websocket";

#[derive(Deserialize)]
struct SonioxServerMessage {
    tokens: Option<Vec<SonioxToken>>,
    finished: Option<bool>,
    error_code: Option<serde_json::Value>,
    error_message: Option<String>,
}

#[derive(Deserialize)]
struct SonioxToken {
    text: String,
    is_final: Option<bool>,
}

fn build_config_payload(
    api_key: &str,
    model: &str,
    language_mode: LanguageMode,
    dictionary: &[DictionaryEntry],
) -> String {
    let hints: Vec<&str> = match language_mode {
        LanguageMode::BanglishBnEn => vec!["bn", "en"],
        LanguageMode::EnglishOnly => vec!["en"],
        LanguageMode::PureBangla => vec!["bn"],
        LanguageMode::Auto => vec!["bn", "en"],
    };

    let terms: Vec<&str> = dictionary
        .iter()
        .take(40)
        .map(|d| d.canonical_term.as_str())
        .collect();

    let mut cfg = json!({
        "api_key": api_key,
        "model": model,
        "audio_format": "pcm_s16le",
        "sample_rate": 16000,
        "num_channels": 1,
        "language_hints": hints,
        "enable_language_identification": true
    });

    if !terms.is_empty() {
        cfg["context"] = json!(terms.join(", "));
    }

    cfg.to_string()
}

/// Stream live PCM chunks over Soniox WebSocket while the user speaks, returning the final transcript.
pub async fn stream_soniox_ws(
    api_key: String,
    model: String,
    language_mode: LanguageMode,
    dictionary: Vec<DictionaryEntry>,
    mut pcm_rx: UnboundedReceiver<Vec<u8>>,
) -> Result<String, VoisprError> {
    let (ws_stream, _) = connect_async(SONIOX_WS_URL)
        .await
        .map_err(|e| VoisprError::NetworkOffline(format!("Soniox WebSocket connect error: {e}")))?;

    let (mut write, mut read) = ws_stream.split();
    let cfg = build_config_payload(&api_key, &model, language_mode, &dictionary);
    write
        .send(Message::Text(cfg.into()))
        .await
        .map_err(|e| VoisprError::NetworkOffline(format!("Soniox config send error: {e}")))?;

    let send_task = tokio::spawn(async move {
        while let Some(chunk) = pcm_rx.recv().await {
            if !chunk.is_empty() && write.send(Message::Binary(chunk.into())).await.is_err() {
                break;
            }
        }
        // Empty binary message signals end-of-audio to Soniox real-time WS.
        let _ = write.send(Message::Binary(Vec::new().into())).await;
    });

    let mut final_text = String::new();
    while let Some(msg_res) = read.next().await {
        let msg = msg_res
            .map_err(|e| VoisprError::ProviderError(format!("Soniox WebSocket read error: {e}")))?;

        if let Message::Text(txt) = msg {
            let parsed: SonioxServerMessage = serde_json::from_str(&txt)
                .map_err(|e| VoisprError::ProviderError(format!("Soniox JSON parse error: {e}")))?;

            if let Some(err_msg) = parsed.error_message {
                let code_str = parsed.error_code.map(|v| v.to_string()).unwrap_or_default();
                if code_str.contains("401") || err_msg.to_lowercase().contains("api key") {
                    return Err(VoisprError::InvalidApiKey("Soniox".to_string()));
                }
                return Err(VoisprError::ProviderError(format!(
                    "Soniox error ({code_str}): {err_msg}"
                )));
            }

            if let Some(tokens) = parsed.tokens {
                for token in tokens {
                    if token.is_final.unwrap_or(false) {
                        final_text.push_str(&token.text);
                    }
                }
            }

            if parsed.finished.unwrap_or(false) {
                break;
            }
        }
    }

    let _ = send_task.await;
    Ok(final_text.trim().to_string())
}

/// Batch-send already recorded 16 kHz PCM bytes over Soniox WebSocket (used for Retry from History).
pub async fn transcribe_soniox_pcm(
    api_key: &str,
    model: &str,
    pcm_16k_le_bytes: &[u8],
    language_mode: LanguageMode,
    dictionary: &[DictionaryEntry],
) -> Result<String, VoisprError> {
    let (tx, rx) = tokio::sync::mpsc::unbounded_channel();
    for chunk in pcm_16k_le_bytes.chunks(3200) {
        let _ = tx.send(chunk.to_vec());
    }
    drop(tx);
    stream_soniox_ws(
        api_key.to_string(),
        model.to_string(),
        language_mode,
        dictionary.to_vec(),
        rx,
    )
    .await
}

pub async fn test_soniox_connection(api_key: &str, model: &str) -> Result<u64, VoisprError> {
    let started = Instant::now();
    let (mut ws_stream, _) = connect_async(SONIOX_WS_URL)
        .await
        .map_err(|e| VoisprError::NetworkOffline(format!("Soniox connect error: {e}")))?;

    let cfg = build_config_payload(api_key, model, LanguageMode::BanglishBnEn, &[]);
    ws_stream
        .send(Message::Text(cfg.into()))
        .await
        .map_err(|e| VoisprError::NetworkOffline(e.to_string()))?;
    ws_stream
        .send(Message::Binary(Vec::new().into()))
        .await
        .map_err(|e| VoisprError::NetworkOffline(e.to_string()))?;

    while let Some(msg_res) = ws_stream.next().await {
        let msg = msg_res.map_err(|e| VoisprError::ProviderError(e.to_string()))?;
        if let Message::Text(txt) = msg {
            if let Ok(parsed) = serde_json::from_str::<SonioxServerMessage>(&txt) {
                if let Some(err_msg) = parsed.error_message {
                    if err_msg.to_lowercase().contains("api key")
                        || err_msg.to_lowercase().contains("unauthorized")
                    {
                        return Err(VoisprError::InvalidApiKey("Soniox".to_string()));
                    }
                    return Err(VoisprError::ProviderError(err_msg));
                }
                if parsed.finished.unwrap_or(false) {
                    break;
                }
            }
        }
    }

    let _ = ws_stream.close(None).await;
    Ok(started.elapsed().as_millis() as u64)
}
