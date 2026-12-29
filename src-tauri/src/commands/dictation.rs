use crate::audio::capture::{list_input_devices, AudioDeviceInfo};
use crate::db::TranscriptRecord;
use crate::error::VoisprError;
use crate::pill_window;
use crate::state::{AppState, DictationMode, DictationStatePayload};
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};

#[tauri::command]
pub fn get_dictation_state(state: State<'_, Arc<AppState>>) -> DictationStatePayload {
    state.current_state()
}

#[tauri::command]
pub fn start_hands_free(
    app: AppHandle,
    state: State<'_, Arc<AppState>>,
) -> Result<(), VoisprError> {
    state.start_dictation(&app, DictationMode::HandsFree)
}

#[tauri::command]
pub async fn stop_dictation(
    app: AppHandle,
    state: State<'_, Arc<AppState>>,
) -> Result<Option<TranscriptRecord>, VoisprError> {
    state.stop_and_process(&app).await
}

#[tauri::command]
pub fn cancel_dictation(app: AppHandle, state: State<'_, Arc<AppState>>) {
    state.cancel_dictation(&app);
}

#[tauri::command]
pub async fn paste_last_transcript(state: State<'_, Arc<AppState>>) -> Result<String, VoisprError> {
    let st = Arc::clone(state.inner());
    tokio::task::spawn_blocking(move || st.paste_last_transcript())
        .await
        .map_err(|e| VoisprError::PasteError(e.to_string()))?
}

#[tauri::command]
pub async fn retry_transcript(
    app: AppHandle,
    state: State<'_, Arc<AppState>>,
    transcript_id: String,
) -> Result<TranscriptRecord, VoisprError> {
    state.retry_transcript(&app, &transcript_id).await
}

#[tauri::command]
pub fn cycle_language_mode(
    app: AppHandle,
    state: State<'_, Arc<AppState>>,
) -> Result<String, VoisprError> {
    let mut settings = state.get_settings();
    settings.language_mode = settings.language_mode.next_cycle();
    let mode_str = settings.language_mode.as_str().to_string();
    let saved = state.update_settings(settings)?;
    let _ = app.emit("voispr://settings-updated", &saved);
    Ok(mode_str)
}

#[tauri::command]
pub fn list_audio_devices() -> Result<Vec<AudioDeviceInfo>, VoisprError> {
    list_input_devices()
}

#[tauri::command]
pub fn set_pill_expanded(app: AppHandle, state: State<'_, Arc<AppState>>, expanded: bool) {
    let settings = state.get_settings();
    pill_window::position_pill(&app, &settings.pill_position, expanded);
}

#[tauri::command]
pub fn hide_pill_temporarily(app: AppHandle, state: State<'_, Arc<AppState>>, minutes: u64) {
    state.hide_pill_for_duration(&app, Duration::from_secs(minutes.saturating_mul(60)));
}

#[tauri::command]
pub fn open_dashboard_section(app: AppHandle, section: String) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
    let _ = app.emit("voispr://navigate", section);
}
