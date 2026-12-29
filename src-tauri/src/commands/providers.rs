use crate::ai::{gemini, groq, soniox};
use crate::error::VoisprError;
use crate::secrets::{self, AiProvider, ProviderKeyStatus};
use crate::state::AppState;
use serde::Serialize;
use std::sync::Arc;
use tauri::State;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionTestResult {
    pub provider: AiProvider,
    pub ok: bool,
    pub latency_ms: u64,
}

#[tauri::command]
pub fn save_api_key(
    provider: AiProvider,
    api_key: String,
) -> Result<ProviderKeyStatus, VoisprError> {
    secrets::set_api_key(provider, &api_key)
}

#[tauri::command]
pub fn delete_api_key(provider: AiProvider) -> Result<ProviderKeyStatus, VoisprError> {
    secrets::delete_api_key(provider)
}

#[tauri::command]
pub fn get_all_key_statuses() -> Vec<ProviderKeyStatus> {
    secrets::get_all_key_statuses()
}

#[tauri::command]
pub async fn test_provider_connection(
    state: State<'_, Arc<AppState>>,
    provider: AiProvider,
) -> Result<ConnectionTestResult, VoisprError> {
    let api_key = secrets::get_api_key(provider)?;
    let settings = state.get_settings();

    let latency_ms = match provider {
        AiProvider::Groq => groq::test_groq_connection(&state.http_client, &api_key).await?,
        AiProvider::Gemini => {
            gemini::test_gemini_connection(&state.http_client, &api_key, &settings.llm_model)
                .await?
        }
        AiProvider::Soniox => {
            let model = if settings.stt_model.starts_with("stt-") {
                settings.stt_model.as_str()
            } else {
                "stt-rt-v5"
            };
            soniox::test_soniox_connection(&api_key, model).await?
        }
    };

    Ok(ConnectionTestResult {
        provider,
        ok: true,
        latency_ms,
    })
}
