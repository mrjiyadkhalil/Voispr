pub mod ai;
pub mod audio;
pub mod commands;
pub mod db;
pub mod error;
pub mod hotkey;
pub mod paste;
pub mod pill_window;
pub mod secrets;
pub mod state;
pub mod tray;

use crate::db::retention::sweep_expired_audio;
use crate::db::Database;
use crate::hotkey::{register_chord_shortcuts, spawn_modifier_and_escape_hook};
use crate::state::{AppState, DictationStatePayload};
use std::sync::Arc;
use tauri::{Manager, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        builder = builder
            .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.unminimize();
                    let _ = win.set_focus();
                }
            }))
            .plugin(tauri_plugin_autostart::init(
                tauri_plugin_autostart::MacosLauncher::LaunchAgent,
                Some(vec!["--hidden"]),
            ))
            .plugin(tauri_plugin_opener::init())
            .plugin(tauri_plugin_global_shortcut::Builder::new().build());
    }

    builder
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .expect("resolve Tauri app_data_dir");
            let db_path = app_data_dir.join("voispr.db");
            let db = Database::open(&db_path).expect("initialize SQLite database");

            let state = Arc::new(
                AppState::new(db, app_data_dir.clone()).expect("initialize Voispr AppState"),
            );

            // Manage AppState IMMEDIATELY before any webview IPC command can arrive.
            app.manage(Arc::clone(&state));

            // Startup audio retention cleanup.
            let settings = state.get_settings();
            sweep_expired_audio(&state.db, &app_data_dir, settings.audio_retention_days);

            // Register global chord shortcuts + optional modifier/Escape hook.
            if let Err(e) = register_chord_shortcuts(app.handle(), &state) {
                eprintln!("Warning: could not register default shortcuts: {e}");
            }
            spawn_modifier_and_escape_hook(app.handle().clone());

            // Configure non-focus-stealing bottom-center pill & full System Tray menu.
            pill_window::sync_pill_for_state(
                app.handle(),
                &DictationStatePayload::Idle,
                &settings,
                false,
            );
            let _ = tray::setup_tray(app.handle(), Arc::clone(&state));

            // Reveal main window only after state, hotkeys, pill, and tray are ready.
            if let Some(main_win) = app.get_webview_window("main") {
                let _ = main_win.show();
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::dictation::get_dictation_state,
            commands::dictation::start_hands_free,
            commands::dictation::stop_dictation,
            commands::dictation::cancel_dictation,
            commands::dictation::paste_last_transcript,
            commands::dictation::retry_transcript,
            commands::dictation::cycle_language_mode,
            commands::dictation::list_audio_devices,
            commands::dictation::set_pill_expanded,
            commands::dictation::hide_pill_temporarily,
            commands::dictation::open_dashboard_section,
            commands::providers::save_api_key,
            commands::providers::delete_api_key,
            commands::providers::get_all_key_statuses,
            commands::providers::test_provider_connection,
            commands::settings::get_settings,
            commands::settings::update_settings,
            commands::settings::get_data_dir_path,
            commands::settings::open_data_dir,
            commands::settings::export_user_data,
            commands::history::list_transcripts,
            commands::history::delete_transcript,
            commands::history::list_daily_stats,
            commands::history::read_transcript_audio_b64,
            commands::history::clear_all_history,
            commands::dictionary::list_dictionary,
            commands::dictionary::add_dictionary_entry,
            commands::dictionary::delete_dictionary_entry,
            commands::snippets::list_snippets,
            commands::snippets::upsert_snippet,
            commands::snippets::delete_snippet,
            commands::style::list_style_rules,
            commands::style::upsert_style_rule,
            commands::style::delete_style_rule,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Voispr");
}
