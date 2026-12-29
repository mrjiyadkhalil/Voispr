pub mod retention;

use crate::error::VoisprError;
use chrono::{Local, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::path::Path;
use std::sync::{Arc, Mutex};
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum LanguageMode {
    BanglishBnEn,
    EnglishOnly,
    PureBangla,
    Auto,
}

impl LanguageMode {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::BanglishBnEn => "BANGLISH_BN_EN",
            Self::EnglishOnly => "ENGLISH_ONLY",
            Self::PureBangla => "PURE_BANGLA",
            Self::Auto => "AUTO",
        }
    }

    pub fn next_cycle(self) -> Self {
        match self {
            Self::BanglishBnEn => Self::EnglishOnly,
            Self::EnglishOnly => Self::PureBangla,
            Self::PureBangla => Self::BanglishBnEn,
            Self::Auto => Self::BanglishBnEn,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum StyleMode {
    CleanAuto,
    Formal,
    Casual,
    Technical,
}

impl StyleMode {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::CleanAuto => "CLEAN_AUTO",
            Self::Formal => "FORMAL",
            Self::Casual => "CASUAL",
            Self::Technical => "TECHNICAL",
        }
    }

    pub fn from_str_opt(s: &str) -> Option<Self> {
        match s {
            "CLEAN_AUTO" => Some(Self::CleanAuto),
            "FORMAL" => Some(Self::Formal),
            "CASUAL" => Some(Self::Casual),
            "TECHNICAL" => Some(Self::Technical),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PipelineMode {
    TwoStep,
    GeminiDirectAudio,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SttProvider {
    Groq,
    Soniox,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LlmProvider {
    Gemini,
    Groq,
    None,
}

fn default_pill_visibility() -> String {
    "always".to_string()
}

fn default_pill_position() -> String {
    "bottom_center".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub pipeline_mode: PipelineMode,
    pub stt_provider: SttProvider,
    pub stt_model: String,
    pub llm_provider: LlmProvider,
    pub llm_model: String,
    pub gemini_audio_model: String,
    pub language_mode: LanguageMode,
    pub style_mode: StyleMode,
    pub bangla_dari: bool,
    pub keep_english_script_in_banglish: bool,
    pub remove_fillers: bool,
    pub auto_self_correction: bool,
    pub smart_lists: bool,
    pub auto_paste: bool,
    pub restore_clipboard: bool,
    pub trim_silence: bool,
    pub sound_cues: bool,
    pub audio_device_name: Option<String>,
    pub audio_retention_days: u32,
    pub ptt_shortcut: String,
    pub hands_free_shortcut: String,
    pub paste_last_shortcut: String,
    pub enable_modifier_ptt_hook: bool,
    pub theme: String,
    #[serde(default = "default_pill_visibility")]
    pub pill_visibility: String,
    #[serde(default = "default_pill_position")]
    pub pill_position: String,
}

impl Default for AppSettings {
    fn default() -> Self {
        #[cfg(target_os = "macos")]
        let (ptt, hf, paste_last) = (
            "Alt+Space".to_string(),
            "Alt+Super+Space".to_string(),
            "Control+Super+V".to_string(),
        );
        #[cfg(not(target_os = "macos"))]
        let (ptt, hf, paste_last) = (
            "Control+Shift+Space".to_string(),
            "Control+Alt+Space".to_string(),
            "Alt+Shift+V".to_string(),
        );

        Self {
            pipeline_mode: PipelineMode::TwoStep,
            stt_provider: SttProvider::Groq,
            stt_model: "whisper-large-v3-turbo".to_string(),
            llm_provider: LlmProvider::Gemini,
            llm_model: "gemini-2.5-flash".to_string(),
            gemini_audio_model: "gemini-2.5-flash".to_string(),
            language_mode: LanguageMode::BanglishBnEn,
            style_mode: StyleMode::CleanAuto,
            bangla_dari: true,
            keep_english_script_in_banglish: true,
            remove_fillers: true,
            auto_self_correction: true,
            smart_lists: true,
            auto_paste: true,
            restore_clipboard: true,
            trim_silence: true,
            sound_cues: true,
            audio_device_name: None,
            audio_retention_days: 14,
            ptt_shortcut: ptt,
            hands_free_shortcut: hf,
            paste_last_shortcut: paste_last,
            enable_modifier_ptt_hook: true,
            theme: "system".to_string(),
            pill_visibility: default_pill_visibility(),
            pill_position: default_pill_position(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TranscriptRecord {
    pub id: String,
    pub created_at: i64,
    pub status: String,
    pub raw_text: Option<String>,
    pub cleaned_text: Option<String>,
    pub language_mode: String,
    pub style_mode: String,
    pub target_app: Option<String>,
    pub stt_provider: String,
    pub llm_provider: Option<String>,
    pub audio_path: Option<String>,
    pub audio_duration_ms: i64,
    pub latency_ms: i64,
    pub word_count: i64,
    pub error_message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DictionaryEntry {
    pub id: String,
    pub spoken_variant: Option<String>,
    pub canonical_term: String,
    pub source: String,
    pub created_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Snippet {
    pub id: String,
    pub trigger_phrase: String,
    pub expansion_text: String,
    pub exact_only: bool,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StyleRule {
    pub id: String,
    pub app_match: String,
    pub display_name: String,
    pub style_mode: String,
    pub language_override: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyStat {
    pub date_iso: String,
    pub word_count: i64,
    pub dictation_count: i64,
    pub speaking_ms: i64,
}

#[derive(Clone)]
pub struct Database {
    conn: Arc<Mutex<Connection>>,
}

impl Database {
    pub fn open(path: &Path) -> Result<Self, VoisprError> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        }
        let conn = Connection::open(path).map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        let db = Self {
            conn: Arc::new(Mutex::new(conn)),
        };
        db.migrate()?;
        Ok(db)
    }

    #[cfg(test)]
    pub fn open_in_memory() -> Result<Self, VoisprError> {
        let conn =
            Connection::open_in_memory().map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        let db = Self {
            conn: Arc::new(Mutex::new(conn)),
        };
        db.migrate()?;
        Ok(db)
    }

    fn lock_conn(&self) -> Result<std::sync::MutexGuard<'_, Connection>, VoisprError> {
        self.conn
            .lock()
            .map_err(|e| VoisprError::DatabaseError(format!("DB mutex poisoned: {e}")))
    }

    fn migrate(&self) -> Result<(), VoisprError> {
        let conn = self.lock_conn()?;
        conn.execute_batch(
            "
            PRAGMA journal_mode = WAL;
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS transcripts (
                id                TEXT PRIMARY KEY,
                created_at        INTEGER NOT NULL,
                status            TEXT NOT NULL,
                raw_text          TEXT,
                cleaned_text      TEXT,
                language_mode     TEXT NOT NULL,
                style_mode        TEXT NOT NULL,
                target_app        TEXT,
                stt_provider      TEXT NOT NULL,
                llm_provider      TEXT,
                audio_path        TEXT,
                audio_duration_ms INTEGER NOT NULL DEFAULT 0,
                latency_ms        INTEGER NOT NULL DEFAULT 0,
                word_count        INTEGER NOT NULL DEFAULT 0,
                error_message     TEXT
            );

            CREATE VIRTUAL TABLE IF NOT EXISTS transcripts_fts USING fts5(
                cleaned_text,
                raw_text,
                target_app,
                content='transcripts',
                content_rowid='rowid'
            );

            CREATE TRIGGER IF NOT EXISTS transcripts_ai AFTER INSERT ON transcripts BEGIN
                INSERT INTO transcripts_fts(rowid, cleaned_text, raw_text, target_app)
                VALUES (new.rowid, new.cleaned_text, new.raw_text, new.target_app);
            END;

            CREATE TRIGGER IF NOT EXISTS transcripts_ad AFTER DELETE ON transcripts BEGIN
                INSERT INTO transcripts_fts(transcripts_fts, rowid, cleaned_text, raw_text, target_app)
                VALUES ('delete', old.rowid, old.cleaned_text, old.raw_text, old.target_app);
            END;

            CREATE TRIGGER IF NOT EXISTS transcripts_au AFTER UPDATE ON transcripts BEGIN
                INSERT INTO transcripts_fts(transcripts_fts, rowid, cleaned_text, raw_text, target_app)
                VALUES ('delete', old.rowid, old.cleaned_text, old.raw_text, old.target_app);
                INSERT INTO transcripts_fts(rowid, cleaned_text, raw_text, target_app)
                VALUES (new.rowid, new.cleaned_text, new.raw_text, new.target_app);
            END;

            CREATE TABLE IF NOT EXISTS dictionary_entries (
                id             TEXT PRIMARY KEY,
                spoken_variant TEXT,
                canonical_term TEXT NOT NULL,
                source         TEXT NOT NULL DEFAULT 'manual',
                created_at     INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS snippets (
                id             TEXT PRIMARY KEY,
                trigger_phrase TEXT NOT NULL UNIQUE,
                expansion_text TEXT NOT NULL,
                exact_only     INTEGER NOT NULL DEFAULT 0,
                created_at     INTEGER NOT NULL,
                updated_at     INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS style_rules (
                id                TEXT PRIMARY KEY,
                app_match         TEXT NOT NULL UNIQUE,
                display_name      TEXT NOT NULL,
                style_mode        TEXT NOT NULL,
                language_override TEXT
            );

            CREATE TABLE IF NOT EXISTS daily_stats (
                date_iso        TEXT PRIMARY KEY,
                word_count      INTEGER NOT NULL DEFAULT 0,
                dictation_count INTEGER NOT NULL DEFAULT 0,
                speaking_ms     INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS settings (
                key        TEXT PRIMARY KEY,
                value_json TEXT NOT NULL
            );
            ",
        )
        .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        Ok(())
    }

    pub fn load_settings(&self) -> Result<AppSettings, VoisprError> {
        let conn = self.lock_conn()?;
        let raw: Option<String> = conn
            .query_row(
                "SELECT value_json FROM settings WHERE key = 'app_settings'",
                [],
                |row| row.get(0),
            )
            .optional()
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;

        match raw {
            Some(json) => Ok(serde_json::from_str(&json).unwrap_or_default()),
            None => Ok(AppSettings::default()),
        }
    }

    pub fn save_settings(&self, settings: &AppSettings) -> Result<(), VoisprError> {
        let conn = self.lock_conn()?;
        let json = serde_json::to_string(settings)
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        conn.execute(
            "INSERT INTO settings (key, value_json) VALUES ('app_settings', ?1)
             ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json",
            params![json],
        )
        .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        Ok(())
    }

    pub fn upsert_transcript(&self, record: &TranscriptRecord) -> Result<(), VoisprError> {
        let conn = self.lock_conn()?;
        conn.execute(
            "INSERT INTO transcripts (
                id, created_at, status, raw_text, cleaned_text,
                language_mode, style_mode, target_app, stt_provider, llm_provider,
                audio_path, audio_duration_ms, latency_ms, word_count, error_message
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)
            ON CONFLICT(id) DO UPDATE SET
                status = excluded.status,
                raw_text = excluded.raw_text,
                cleaned_text = excluded.cleaned_text,
                language_mode = excluded.language_mode,
                style_mode = excluded.style_mode,
                stt_provider = excluded.stt_provider,
                llm_provider = excluded.llm_provider,
                audio_path = excluded.audio_path,
                latency_ms = excluded.latency_ms,
                word_count = excluded.word_count,
                error_message = excluded.error_message",
            params![
                record.id,
                record.created_at,
                record.status,
                record.raw_text,
                record.cleaned_text,
                record.language_mode,
                record.style_mode,
                record.target_app,
                record.stt_provider,
                record.llm_provider,
                record.audio_path,
                record.audio_duration_ms,
                record.latency_ms,
                record.word_count,
                record.error_message,
            ],
        )
        .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        Ok(())
    }

    pub fn get_transcript(&self, id: &str) -> Result<Option<TranscriptRecord>, VoisprError> {
        let conn = self.lock_conn()?;
        conn.query_row(
            "SELECT id, created_at, status, raw_text, cleaned_text,
                    language_mode, style_mode, target_app, stt_provider, llm_provider,
                    audio_path, audio_duration_ms, latency_ms, word_count, error_message
             FROM transcripts WHERE id = ?1",
            params![id],
            Self::map_transcript_row,
        )
        .optional()
        .map_err(|e| VoisprError::DatabaseError(e.to_string()))
    }

    pub fn list_transcripts(
        &self,
        query: Option<&str>,
        limit: u32,
    ) -> Result<Vec<TranscriptRecord>, VoisprError> {
        let conn = self.lock_conn()?;
        let limit = limit.clamp(1, 500) as i64;
        let trimmed = query.map(str::trim).filter(|s| !s.is_empty());

        if let Some(q) = trimmed {
            let escaped = format!("\"{}\"", q.replace('"', "\"\""));
            let mut stmt = conn
                .prepare(
                    "SELECT t.id, t.created_at, t.status, t.raw_text, t.cleaned_text,
                            t.language_mode, t.style_mode, t.target_app, t.stt_provider,
                            t.llm_provider, t.audio_path, t.audio_duration_ms,
                            t.latency_ms, t.word_count, t.error_message
                     FROM transcripts t
                     JOIN transcripts_fts f ON t.rowid = f.rowid
                     WHERE transcripts_fts MATCH ?1
                     ORDER BY t.created_at DESC
                     LIMIT ?2",
                )
                .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
            let rows = stmt
                .query_map(params![escaped, limit], Self::map_transcript_row)
                .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|e| VoisprError::DatabaseError(e.to_string()))
        } else {
            let mut stmt = conn
                .prepare(
                    "SELECT id, created_at, status, raw_text, cleaned_text,
                            language_mode, style_mode, target_app, stt_provider, llm_provider,
                            audio_path, audio_duration_ms, latency_ms, word_count, error_message
                     FROM transcripts
                     ORDER BY created_at DESC
                     LIMIT ?1",
                )
                .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
            let rows = stmt
                .query_map(params![limit], Self::map_transcript_row)
                .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
            rows.collect::<Result<Vec<_>, _>>()
                .map_err(|e| VoisprError::DatabaseError(e.to_string()))
        }
    }

    pub fn delete_transcript(&self, id: &str) -> Result<Option<String>, VoisprError> {
        let conn = self.lock_conn()?;
        let audio_path: Option<String> = conn
            .query_row(
                "SELECT audio_path FROM transcripts WHERE id = ?1",
                params![id],
                |r| r.get(0),
            )
            .optional()
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?
            .flatten();

        conn.execute("DELETE FROM transcripts WHERE id = ?1", params![id])
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        Ok(audio_path)
    }

    pub fn record_daily_stat(&self, words: i64, speaking_ms: i64) -> Result<(), VoisprError> {
        let date_iso = Local::now().format("%Y-%m-%d").to_string();
        let conn = self.lock_conn()?;
        conn.execute(
            "INSERT INTO daily_stats (date_iso, word_count, dictation_count, speaking_ms)
             VALUES (?1, ?2, 1, ?3)
             ON CONFLICT(date_iso) DO UPDATE SET
                 word_count = daily_stats.word_count + excluded.word_count,
                 dictation_count = daily_stats.dictation_count + 1,
                 speaking_ms = daily_stats.speaking_ms + excluded.speaking_ms",
            params![date_iso, words, speaking_ms],
        )
        .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        Ok(())
    }

    pub fn list_daily_stats(&self, days: u32) -> Result<Vec<DailyStat>, VoisprError> {
        let conn = self.lock_conn()?;
        let mut stmt = conn
            .prepare(
                "SELECT date_iso, word_count, dictation_count, speaking_ms
                 FROM daily_stats
                 ORDER BY date_iso DESC
                 LIMIT ?1",
            )
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        let rows = stmt
            .query_map(params![days as i64], |r| {
                Ok(DailyStat {
                    date_iso: r.get(0)?,
                    word_count: r.get(1)?,
                    dictation_count: r.get(2)?,
                    speaking_ms: r.get(3)?,
                })
            })
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))
    }

    pub fn list_dictionary(&self) -> Result<Vec<DictionaryEntry>, VoisprError> {
        let conn = self.lock_conn()?;
        let mut stmt = conn
            .prepare(
                "SELECT id, spoken_variant, canonical_term, source, created_at
                 FROM dictionary_entries
                 ORDER BY created_at DESC",
            )
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        let rows = stmt
            .query_map([], |r| {
                Ok(DictionaryEntry {
                    id: r.get(0)?,
                    spoken_variant: r.get(1)?,
                    canonical_term: r.get(2)?,
                    source: r.get(3)?,
                    created_at: r.get(4)?,
                })
            })
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))
    }

    pub fn add_dictionary_entry(
        &self,
        spoken_variant: Option<String>,
        canonical_term: String,
        source: &str,
    ) -> Result<DictionaryEntry, VoisprError> {
        let entry = DictionaryEntry {
            id: Uuid::new_v4().to_string(),
            spoken_variant: spoken_variant
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty()),
            canonical_term: canonical_term.trim().to_string(),
            source: source.to_string(),
            created_at: Utc::now().timestamp_millis(),
        };
        let conn = self.lock_conn()?;
        conn.execute(
            "INSERT INTO dictionary_entries (id, spoken_variant, canonical_term, source, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![
                entry.id,
                entry.spoken_variant,
                entry.canonical_term,
                entry.source,
                entry.created_at
            ],
        )
        .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        Ok(entry)
    }

    pub fn delete_dictionary_entry(&self, id: &str) -> Result<(), VoisprError> {
        let conn = self.lock_conn()?;
        conn.execute("DELETE FROM dictionary_entries WHERE id = ?1", params![id])
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        Ok(())
    }

    pub fn list_snippets(&self) -> Result<Vec<Snippet>, VoisprError> {
        let conn = self.lock_conn()?;
        let mut stmt = conn
            .prepare(
                "SELECT id, trigger_phrase, expansion_text, exact_only, created_at, updated_at
                 FROM snippets
                 ORDER BY updated_at DESC",
            )
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        let rows = stmt
            .query_map([], |r| {
                let exact: i64 = r.get(3)?;
                Ok(Snippet {
                    id: r.get(0)?,
                    trigger_phrase: r.get(1)?,
                    expansion_text: r.get(2)?,
                    exact_only: exact != 0,
                    created_at: r.get(4)?,
                    updated_at: r.get(5)?,
                })
            })
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))
    }

    pub fn upsert_snippet(
        &self,
        id: Option<String>,
        trigger_phrase: String,
        expansion_text: String,
        exact_only: bool,
    ) -> Result<Snippet, VoisprError> {
        let now = Utc::now().timestamp_millis();
        let snippet = Snippet {
            id: id.unwrap_or_else(|| Uuid::new_v4().to_string()),
            trigger_phrase: trigger_phrase.trim().to_string(),
            expansion_text,
            exact_only,
            created_at: now,
            updated_at: now,
        };
        let conn = self.lock_conn()?;
        conn.execute(
            "INSERT INTO snippets (id, trigger_phrase, expansion_text, exact_only, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(id) DO UPDATE SET
                 trigger_phrase = excluded.trigger_phrase,
                 expansion_text = excluded.expansion_text,
                 exact_only = excluded.exact_only,
                 updated_at = excluded.updated_at",
            params![
                snippet.id,
                snippet.trigger_phrase,
                snippet.expansion_text,
                if snippet.exact_only { 1 } else { 0 },
                snippet.created_at,
                snippet.updated_at
            ],
        )
        .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        Ok(snippet)
    }

    pub fn delete_snippet(&self, id: &str) -> Result<(), VoisprError> {
        let conn = self.lock_conn()?;
        conn.execute("DELETE FROM snippets WHERE id = ?1", params![id])
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        Ok(())
    }

    pub fn list_style_rules(&self) -> Result<Vec<StyleRule>, VoisprError> {
        let conn = self.lock_conn()?;
        let mut stmt = conn
            .prepare(
                "SELECT id, app_match, display_name, style_mode, language_override
                 FROM style_rules ORDER BY display_name ASC",
            )
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        let rows = stmt
            .query_map([], |r| {
                Ok(StyleRule {
                    id: r.get(0)?,
                    app_match: r.get(1)?,
                    display_name: r.get(2)?,
                    style_mode: r.get(3)?,
                    language_override: r.get(4)?,
                })
            })
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))
    }

    pub fn upsert_style_rule(
        &self,
        id: Option<String>,
        app_match: String,
        display_name: String,
        style_mode: String,
        language_override: Option<String>,
    ) -> Result<StyleRule, VoisprError> {
        let rule = StyleRule {
            id: id.unwrap_or_else(|| Uuid::new_v4().to_string()),
            app_match: app_match.trim().to_lowercase(),
            display_name: display_name.trim().to_string(),
            style_mode,
            language_override: language_override.filter(|s| !s.trim().is_empty()),
        };
        let conn = self.lock_conn()?;
        conn.execute(
            "INSERT INTO style_rules (id, app_match, display_name, style_mode, language_override)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(id) DO UPDATE SET
                 app_match = excluded.app_match,
                 display_name = excluded.display_name,
                 style_mode = excluded.style_mode,
                 language_override = excluded.language_override",
            params![
                rule.id,
                rule.app_match,
                rule.display_name,
                rule.style_mode,
                rule.language_override
            ],
        )
        .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        Ok(rule)
    }

    pub fn delete_style_rule(&self, id: &str) -> Result<(), VoisprError> {
        let conn = self.lock_conn()?;
        conn.execute("DELETE FROM style_rules WHERE id = ?1", params![id])
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        Ok(())
    }

    pub fn clear_all_history(&self) -> Result<(), VoisprError> {
        let conn = self.lock_conn()?;
        conn.execute_batch("DELETE FROM transcripts; DELETE FROM daily_stats;")
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        Ok(())
    }

    /// Resolve an app-specific `StyleMode` override matching either the process/app name or window title.
    pub fn resolve_style_for_app(
        &self,
        app_name: &str,
        window_title: &str,
        fallback: StyleMode,
    ) -> StyleMode {
        let Ok(rules) = self.list_style_rules() else {
            return fallback;
        };
        let app_l = app_name.to_lowercase();
        let title_l = window_title.to_lowercase();

        for rule in rules {
            let needle = rule.app_match.trim().to_lowercase();
            if !needle.is_empty() && (app_l.contains(&needle) || title_l.contains(&needle)) {
                if let Some(parsed) = StyleMode::from_str_opt(&rule.style_mode) {
                    return parsed;
                }
            }
        }
        fallback
    }

    pub fn list_expired_audio_paths(
        &self,
        cutoff_unix_ms: i64,
    ) -> Result<Vec<(String, String)>, VoisprError> {
        let conn = self.lock_conn()?;
        let mut stmt = conn
            .prepare(
                "SELECT id, audio_path FROM transcripts
                 WHERE audio_path IS NOT NULL AND created_at < ?1",
            )
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        let rows = stmt
            .query_map(params![cutoff_unix_ms], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
            })
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        rows.collect::<Result<Vec<_>, _>>()
            .map_err(|e| VoisprError::DatabaseError(e.to_string()))
    }

    pub fn clear_audio_path(&self, id: &str) -> Result<(), VoisprError> {
        let conn = self.lock_conn()?;
        conn.execute(
            "UPDATE transcripts SET audio_path = NULL WHERE id = ?1",
            params![id],
        )
        .map_err(|e| VoisprError::DatabaseError(e.to_string()))?;
        Ok(())
    }

    fn map_transcript_row(r: &rusqlite::Row<'_>) -> rusqlite::Result<TranscriptRecord> {
        Ok(TranscriptRecord {
            id: r.get(0)?,
            created_at: r.get(1)?,
            status: r.get(2)?,
            raw_text: r.get(3)?,
            cleaned_text: r.get(4)?,
            language_mode: r.get(5)?,
            style_mode: r.get(6)?,
            target_app: r.get(7)?,
            stt_provider: r.get(8)?,
            llm_provider: r.get(9)?,
            audio_path: r.get(10)?,
            audio_duration_ms: r.get(11)?,
            latency_ms: r.get(12)?,
            word_count: r.get(13)?,
            error_message: r.get(14)?,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrates_and_searches_banglish_transcripts_via_fts5() {
        let db = Database::open_in_memory().expect("open in-memory db");
        let rec = TranscriptRecord {
            id: "t-1".to_string(),
            created_at: 1_700_000_000_000,
            status: "completed".to_string(),
            raw_text: Some("আজকে রিলিজ বিল্ড পুশ করেছি".to_string()),
            cleaned_text: Some("আজকে release build টা GitHub Actions-এ push করেছি।".to_string()),
            language_mode: "BANGLISH_BN_EN".to_string(),
            style_mode: "CLEAN_AUTO".to_string(),
            target_app: Some("Slack".to_string()),
            stt_provider: "groq".to_string(),
            llm_provider: Some("gemini".to_string()),
            audio_path: None,
            audio_duration_ms: 4200,
            latency_ms: 980,
            word_count: 8,
            error_message: None,
        };
        db.upsert_transcript(&rec).expect("insert transcript");

        let by_english = db
            .list_transcripts(Some("GitHub"), 10)
            .expect("fts search english");
        assert_eq!(by_english.len(), 1);
        assert_eq!(by_english[0].id, "t-1");

        let by_bangla = db
            .list_transcripts(Some("আজকে"), 10)
            .expect("fts search bangla");
        assert_eq!(by_bangla.len(), 1);

        db.record_daily_stat(8, 4200).expect("record daily stat");
        let stats = db.list_daily_stats(7).expect("list stats");
        assert_eq!(stats.len(), 1);
        assert_eq!(stats[0].word_count, 8);

        db.upsert_style_rule(
            None,
            "code".to_string(),
            "VS Code".to_string(),
            "TECHNICAL".to_string(),
            None,
        )
        .expect("insert style rule");
        let resolved =
            db.resolve_style_for_app("Code.exe", "Voispr - VS Code", StyleMode::CleanAuto);
        assert_eq!(resolved, StyleMode::Technical);
    }
}
