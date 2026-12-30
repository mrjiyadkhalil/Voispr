use crate::db::LanguageMode;
use crate::pill_window;
use crate::state::{AppState, DictationStatePayload};
use std::sync::Arc;
use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, SubmenuBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_opener::OpenerExt;

pub const TRAY_ID: &str = "voispr-tray";

fn show_dashboard(app: &AppHandle, navigate_to: Option<&str>) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
    if let Some(section) = navigate_to {
        let _ = app.emit("voispr://navigate", section);
    }
}

/// Generate a crisp 32x32 RGBA status-badged tray icon in memory so tray state
/// visually reflects Idle / Listening / Processing / Error across Windows, macOS, and Linux.
fn make_status_tray_icon(badge_rgba: Option<[u8; 4]>) -> Image<'static> {
    let size = 32usize;
    let mut rgba = vec![0u8; size * size * 4];

    // Draw rounded forest-teal background (#0F5C52) with 5 white waveform bars
    let bg = [15u8, 92, 82, 255];
    let fg = [250u8, 249, 245, 255];

    for y in 2..30 {
        for x in 2..30 {
            let dx = if x < 8 {
                8 - x
            } else if x > 23 {
                x - 23
            } else {
                0
            };
            let dy = if y < 8 {
                8 - y
            } else if y > 23 {
                y - 23
            } else {
                0
            };
            if dx * dx + dy * dy <= 36 {
                let idx = (y * size + x) * 4;
                rgba[idx..idx + 4].copy_from_slice(&bg);
            }
        }
    }

    // 5 vertical bars
    let bars: [(usize, usize, usize); 5] = [
        (7, 13, 19),
        (11, 10, 22),
        (15, 7, 25),
        (19, 10, 22),
        (23, 13, 19),
    ];
    for (bx, y0, y1) in bars {
        for y in y0..=y1 {
            for x in bx..=(bx + 1) {
                let idx = (y * size + x) * 4;
                rgba[idx..idx + 4].copy_from_slice(&fg);
            }
        }
    }

    // Optional bottom-right status dot
    if let Some(dot) = badge_rgba {
        let cx = 25i32;
        let cy = 25i32;
        for y in 19..32 {
            for x in 19..32 {
                let dx = x as i32 - cx;
                let dy = y as i32 - cy;
                let d2 = dx * dx + dy * dy;
                let idx = (y * size + x) * 4;
                if d2 <= 20 {
                    rgba[idx..idx + 4].copy_from_slice(&dot);
                } else if d2 <= 30 {
                    // Thin dark halo for contrast
                    rgba[idx..idx + 4].copy_from_slice(&[18, 18, 21, 255]);
                }
            }
        }
    }

    Image::new_owned(rgba, size as u32, size as u32)
}

pub fn update_tray_state(app: &AppHandle, payload: &DictationStatePayload) {
    let Some(tray) = app.tray_by_id(TRAY_ID) else {
        return;
    };

    let (tooltip, badge) = match payload {
        DictationStatePayload::Idle => ("Voispr — Ready", None),
        DictationStatePayload::Listening { .. } => {
            ("Voispr — Listening…", Some([239u8, 68, 68, 255]))
        }
        DictationStatePayload::Processing { .. } => {
            ("Voispr — Polishing…", Some([167u8, 139, 250, 255]))
        }
        DictationStatePayload::Pasted { .. } => ("Voispr — Pasted", Some([16u8, 185, 129, 255])),
        DictationStatePayload::Error { .. } => {
            ("Voispr — Attention needed", Some([245u8, 158, 11, 255]))
        }
    };

    let _ = tray.set_tooltip(Some(tooltip));
    let _ = tray.set_icon(Some(make_status_tray_icon(badge)));
}

pub fn setup_tray(app: &AppHandle, state: Arc<AppState>) -> tauri::Result<()> {
    let hf_item = MenuItem::with_id(
        app,
        "toggle_hands_free",
        "Start Hands-Free Dictation",
        true,
        None::<&str>,
    )?;
    let open_item = MenuItem::with_id(app, "open_dashboard", "Open Voispr", true, None::<&str>)?;

    let sep1 = PredefinedMenuItem::separator(app)?;
    let updates_item = MenuItem::with_id(
        app,
        "check_updates",
        "Check for updates...",
        true,
        None::<&str>,
    )?;

    let sep2 = PredefinedMenuItem::separator(app)?;
    let paste_item = MenuItem::with_id(
        app,
        "paste_last",
        "Paste last transcript",
        true,
        Some("Alt+Shift+V"),
    )?;

    let sep3 = PredefinedMenuItem::separator(app)?;
    let shortcuts_item = MenuItem::with_id(app, "open_shortcuts", "Shortcuts", true, None::<&str>)?;

    let pill_submenu = SubmenuBuilder::new(app, "Flow Bar")
        .text("pill_always", "Show Resting Pill")
        .text("pill_active_only", "Show Only When Active")
        .text("pill_hide_1h", "Hide for 1 Hour")
        .separator()
        .text("dock_bottom_center", "Dock Bottom-Center")
        .text("dock_top_center", "Dock Top-Center")
        .text("dock_bottom_right", "Dock Bottom-Right")
        .text("dock_bottom_left", "Dock Bottom-Left")
        .build()?;

    let lang_submenu = SubmenuBuilder::new(app, "Languages")
        .text("mode_banglish", "Banglish (BN + EN)")
        .text("mode_english", "English Only")
        .text("mode_bangla", "Pure Bangla (বাংলা)")
        .text("mode_auto", "Auto-Detect")
        .build()?;

    let sep4 = PredefinedMenuItem::separator(app)?;
    let history_item = MenuItem::with_id(app, "open_history", "Past dictations", true, None::<&str>)?;
    let settings_item = MenuItem::with_id(app, "open_settings", "Settings", true, None::<&str>)?;
    let feedback_item = MenuItem::with_id(
        app,
        "share_feedback",
        "Share feedback",
        true,
        None::<&str>,
    )?;

    let sep5 = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Exit", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &hf_item,
            &open_item,
            &sep1,
            &updates_item,
            &sep2,
            &paste_item,
            &sep3,
            &shortcuts_item,
            &pill_submenu,
            &lang_submenu,
            &sep4,
            &history_item,
            &settings_item,
            &feedback_item,
            &sep5,
            &quit_item,
        ],
    )?;

    let _ = TrayIconBuilder::with_id(TRAY_ID)
        .icon(make_status_tray_icon(None))
        .menu(&menu)
        .tooltip("Voispr — Ready")
        .show_menu_on_left_click(false)
        .on_menu_event(move |app_handle, event| match event.id.as_ref() {
            "open_dashboard" => show_dashboard(app_handle, Some("home")),
            "open_history" => show_dashboard(app_handle, Some("history")),
            "open_settings" => show_dashboard(app_handle, Some("settings")),
            "open_shortcuts" => show_dashboard(app_handle, Some("shortcuts")),
            "toggle_hands_free" => {
                let _ = state.toggle_hands_free(app_handle);
            }
            "paste_last" => {
                let st = Arc::clone(&state);
                tauri::async_runtime::spawn_blocking(move || {
                    let _ = st.paste_last_transcript();
                });
            }
            "mode_banglish" => apply_language_mode(app_handle, &state, LanguageMode::BanglishBnEn),
            "mode_english" => apply_language_mode(app_handle, &state, LanguageMode::EnglishOnly),
            "mode_bangla" => apply_language_mode(app_handle, &state, LanguageMode::PureBangla),
            "mode_auto" => apply_language_mode(app_handle, &state, LanguageMode::Auto),
            "pill_always" => apply_pill_visibility(app_handle, &state, "always"),
            "pill_active_only" => apply_pill_visibility(app_handle, &state, "active_only"),
            "pill_hide_1h" => {
                state.hide_pill_for_duration(app_handle, std::time::Duration::from_secs(3600));
            }
            "dock_bottom_center" => apply_pill_dock(app_handle, &state, "bottom_center"),
            "dock_top_center" => apply_pill_dock(app_handle, &state, "top_center"),
            "dock_bottom_right" => apply_pill_dock(app_handle, &state, "bottom_right"),
            "dock_bottom_left" => apply_pill_dock(app_handle, &state, "bottom_left"),
            "check_updates" => {
                let _ = app_handle.opener().open_url(
                    "https://github.com/mrjiyadkhalil/Voispr/releases",
                    None::<&str>,
                );
            }
            "share_feedback" => {
                let _ = app_handle.opener().open_url(
                    "https://github.com/mrjiyadkhalil/Voispr/issues",
                    None::<&str>,
                );
            }
            "quit" => {
                app_handle.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_dashboard(tray.app_handle(), None);
            }
        })
        .build(app)?;

    Ok(())
}

fn apply_language_mode(app: &AppHandle, state: &Arc<AppState>, mode: LanguageMode) {
    let mut settings = state.get_settings();
    settings.language_mode = mode;
    if let Ok(saved) = state.update_settings(settings) {
        let _ = app.emit("voispr://settings-updated", &saved);
    }
}

fn apply_pill_visibility(app: &AppHandle, state: &Arc<AppState>, vis: &str) {
    state.clear_temporary_pill_hide();
    let mut settings = state.get_settings();
    settings.pill_visibility = vis.to_string();
    if let Ok(saved) = state.update_settings(settings) {
        let cur = state.current_state();
        pill_window::sync_pill_for_state(app, &cur, &saved, false);
        let _ = app.emit("voispr://settings-updated", &saved);
    }
}

fn apply_pill_dock(app: &AppHandle, state: &Arc<AppState>, dock: &str) {
    let mut settings = state.get_settings();
    settings.pill_position = dock.to_string();
    if let Ok(saved) = state.update_settings(settings) {
        let cur = state.current_state();
        pill_window::sync_pill_for_state(app, &cur, &saved, state.is_pill_temporarily_hidden());
        let _ = app.emit("voispr://settings-updated", &saved);
    }
}
