use crate::db::AppSettings;
use crate::error::VoisprError;
use crate::hotkey::register_chord_shortcuts;
use crate::pill_window;
use crate::state::AppState;
use serde_json::json;
use std::sync::Arc;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_opener::OpenerExt;

#[tauri::command]
pub fn get_settings(state: State<'_, Arc<AppState>>) -> AppSettings {
    state.get_settings()
}

#[tauri::command]
pub fn update_settings(
    app: AppHandle,
    state: State<'_, Arc<AppState>>,
    settings: AppSettings,
) -> Result<AppSettings, VoisprError> {
    let prev = state.get_settings();
    let saved = state.update_settings(settings)?;

    if prev.ptt_shortcut != saved.ptt_shortcut
        || prev.hands_free_shortcut != saved.hands_free_shortcut
        || prev.paste_last_shortcut != saved.paste_last_shortcut
    {
        let _ = register_chord_shortcuts(&app, &state);
    }

    if prev.pill_visibility != saved.pill_visibility || prev.pill_position != saved.pill_position {
        let cur = state.current_state();
        pill_window::sync_pill_for_state(&app, &cur, &saved, state.is_pill_temporarily_hidden());
    }

    let _ = app.emit("voispr://settings-updated", &saved);
    Ok(saved)
}

#[tauri::command]
pub fn get_data_dir_path(state: State<'_, Arc<AppState>>) -> String {
    state.app_data_dir.to_string_lossy().to_string()
}

#[tauri::command]
pub fn open_data_dir(app: AppHandle, state: State<'_, Arc<AppState>>) -> Result<(), VoisprError> {
    let path_str = state.app_data_dir.to_string_lossy().to_string();
    app.opener()
        .open_path(path_str, None::<&str>)
        .map_err(|e| VoisprError::DatabaseError(format!("Could not open data folder: {e}")))
}

/// Export all local data (History, Dictionary, Snippets, Style Rules, non-sensitive Settings)
/// as JSON. Strictly NEVER includes API keys.
#[tauri::command]
pub fn export_user_data(state: State<'_, Arc<AppState>>) -> Result<String, VoisprError> {
    let payload = json!({
        "exportedAt": chrono::Utc::now().to_rfc3339(),
        "app": "Voispr",
        "version": env!("CARGO_PKG_VERSION"),
        "settings": state.get_settings(),
        "dictionary": state.db.list_dictionary()?,
        "snippets": state.db.list_snippets()?,
        "styleRules": state.db.list_style_rules()?,
        "transcripts": state.db.list_transcripts(None, 500)?,
        "dailyStats": state.db.list_daily_stats(365)?,
    });
    serde_json::to_string_pretty(&payload).map_err(|e| VoisprError::DatabaseError(e.to_string()))
}
