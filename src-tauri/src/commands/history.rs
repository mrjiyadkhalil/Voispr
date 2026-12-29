use crate::db::{DailyStat, TranscriptRecord};
use crate::error::VoisprError;
use crate::state::AppState;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use std::sync::Arc;
use tauri::State;

#[tauri::command]
pub fn list_transcripts(
    state: State<'_, Arc<AppState>>,
    query: Option<String>,
    limit: Option<u32>,
) -> Result<Vec<TranscriptRecord>, VoisprError> {
    state
        .db
        .list_transcripts(query.as_deref(), limit.unwrap_or(50))
}

#[tauri::command]
pub fn delete_transcript(state: State<'_, Arc<AppState>>, id: String) -> Result<(), VoisprError> {
    if let Some(rel_audio) = state.db.delete_transcript(&id)? {
        let _ = std::fs::remove_file(state.app_data_dir.join(rel_audio));
    }
    Ok(())
}

#[tauri::command]
pub fn list_daily_stats(
    state: State<'_, Arc<AppState>>,
    days: Option<u32>,
) -> Result<Vec<DailyStat>, VoisprError> {
    state.db.list_daily_stats(days.unwrap_or(30))
}

#[tauri::command]
pub fn read_transcript_audio_b64(
    state: State<'_, Arc<AppState>>,
    id: String,
) -> Result<String, VoisprError> {
    let rec = state
        .db
        .get_transcript(&id)?
        .ok_or_else(|| VoisprError::DatabaseError("Transcript not found".into()))?;
    let rel = rec.audio_path.ok_or_else(|| {
        VoisprError::MicUnavailable("Audio recording expired or unavailable".into())
    })?;
    let bytes = std::fs::read(state.app_data_dir.join(rel))
        .map_err(|e| VoisprError::MicUnavailable(format!("Could not read audio file: {e}")))?;
    Ok(BASE64.encode(bytes))
}

#[tauri::command]
pub fn clear_all_history(state: State<'_, Arc<AppState>>) -> Result<(), VoisprError> {
    state.db.clear_all_history()?;
    let audio_dir = state.app_data_dir.join("audio");
    if audio_dir.exists() {
        let _ = std::fs::remove_dir_all(&audio_dir);
    }
    Ok(())
}
