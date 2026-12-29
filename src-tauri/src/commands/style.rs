use crate::db::StyleRule;
use crate::error::VoisprError;
use crate::state::AppState;
use std::sync::Arc;
use tauri::State;

#[tauri::command]
pub fn list_style_rules(state: State<'_, Arc<AppState>>) -> Result<Vec<StyleRule>, VoisprError> {
    state.db.list_style_rules()
}

#[tauri::command]
pub fn upsert_style_rule(
    state: State<'_, Arc<AppState>>,
    id: Option<String>,
    app_match: String,
    display_name: String,
    style_mode: String,
    language_override: Option<String>,
) -> Result<StyleRule, VoisprError> {
    state
        .db
        .upsert_style_rule(id, app_match, display_name, style_mode, language_override)
}

#[tauri::command]
pub fn delete_style_rule(state: State<'_, Arc<AppState>>, id: String) -> Result<(), VoisprError> {
    state.db.delete_style_rule(&id)
}
