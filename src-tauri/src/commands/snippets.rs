use crate::db::Snippet;
use crate::error::VoisprError;
use crate::state::AppState;
use std::sync::Arc;
use tauri::State;

#[tauri::command]
pub fn list_snippets(state: State<'_, Arc<AppState>>) -> Result<Vec<Snippet>, VoisprError> {
    state.db.list_snippets()
}

#[tauri::command]
pub fn upsert_snippet(
    state: State<'_, Arc<AppState>>,
    id: Option<String>,
    trigger_phrase: String,
    expansion_text: String,
    exact_only: bool,
) -> Result<Snippet, VoisprError> {
    state
        .db
        .upsert_snippet(id, trigger_phrase, expansion_text, exact_only)
}

#[tauri::command]
pub fn delete_snippet(state: State<'_, Arc<AppState>>, id: String) -> Result<(), VoisprError> {
    state.db.delete_snippet(&id)
}
