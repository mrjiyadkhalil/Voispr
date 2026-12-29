use crate::db::DictionaryEntry;
use crate::error::VoisprError;
use crate::state::AppState;
use std::sync::Arc;
use tauri::State;

#[tauri::command]
pub fn list_dictionary(
    state: State<'_, Arc<AppState>>,
) -> Result<Vec<DictionaryEntry>, VoisprError> {
    state.db.list_dictionary()
}

#[tauri::command]
pub fn add_dictionary_entry(
    state: State<'_, Arc<AppState>>,
    spoken_variant: Option<String>,
    canonical_term: String,
) -> Result<DictionaryEntry, VoisprError> {
    state
        .db
        .add_dictionary_entry(spoken_variant, canonical_term, "manual")
}

#[tauri::command]
pub fn delete_dictionary_entry(
    state: State<'_, Arc<AppState>>,
    id: String,
) -> Result<(), VoisprError> {
    state.db.delete_dictionary_entry(&id)
}
