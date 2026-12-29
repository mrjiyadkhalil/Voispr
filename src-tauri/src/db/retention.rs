use crate::db::Database;
use chrono::Utc;
use std::path::Path;

pub fn sweep_expired_audio(db: &Database, app_data_dir: &Path, retention_days: u32) {
    let cutoff_ms = if retention_days == 0 {
        Utc::now().timestamp_millis() + 1
    } else {
        Utc::now().timestamp_millis() - (retention_days as i64 * 86_400_000)
    };

    let Ok(expired) = db.list_expired_audio_paths(cutoff_ms) else {
        return;
    };

    for (id, rel_path) in expired {
        let full_path = app_data_dir.join(&rel_path);
        let _ = std::fs::remove_file(full_path);
        let _ = db.clear_audio_path(&id);
    }
}
