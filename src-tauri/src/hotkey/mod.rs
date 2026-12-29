use crate::error::VoisprError;
use crate::state::{AppState, DictationMode};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use tauri::{AppHandle, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

/// Register configured global chord shortcuts (Push-to-Talk, Hands-Free, Paste Last)
/// via `tauri-plugin-global-shortcut`.
pub fn register_chord_shortcuts(app: &AppHandle, state: &Arc<AppState>) -> Result<(), VoisprError> {
    let settings = state.get_settings();
    let gs = app.global_shortcut();

    let _ = gs.unregister_all();

    // 1. Push-to-Talk chord (Pressed -> Start, Released -> Stop & Process)
    if !settings.ptt_shortcut.trim().is_empty() {
        let ptt_state = Arc::clone(state);
        gs.on_shortcut(
            settings.ptt_shortcut.as_str(),
            move |app_handle, _sc, event| match event.state {
                ShortcutState::Pressed => {
                    let _ = ptt_state.start_dictation(app_handle, DictationMode::PushToTalk);
                }
                ShortcutState::Released => {
                    if ptt_state.is_listening() {
                        ptt_state.spawn_stop_and_process(app_handle.clone());
                    }
                }
            },
        )
        .map_err(|e| VoisprError::HotkeyError(format!("PTT shortcut failed: {e}")))?;
    }

    // 2. Hands-Free Toggle chord
    if !settings.hands_free_shortcut.trim().is_empty() {
        let hf_state = Arc::clone(state);
        gs.on_shortcut(
            settings.hands_free_shortcut.as_str(),
            move |app_handle, _sc, event| {
                if event.state == ShortcutState::Pressed {
                    let _ = hf_state.toggle_hands_free(app_handle);
                }
            },
        )
        .map_err(|e| VoisprError::HotkeyError(format!("Hands-Free shortcut failed: {e}")))?;
    }

    // 3. Paste Last Transcript chord
    if !settings.paste_last_shortcut.trim().is_empty() {
        let paste_state = Arc::clone(state);
        gs.on_shortcut(
            settings.paste_last_shortcut.as_str(),
            move |_app_handle, _sc, event| {
                if event.state == ShortcutState::Pressed {
                    let st = Arc::clone(&paste_state);
                    tauri::async_runtime::spawn_blocking(move || {
                        let _ = st.paste_last_transcript();
                    });
                }
            },
        )
        .map_err(|e| VoisprError::HotkeyError(format!("Paste Last shortcut failed: {e}")))?;
    }

    Ok(())
}

/// Optional background low-level keyboard listener (`rdev`) for:
/// - Modifier-only Push-to-Talk (`Ctrl+Win` on Windows, `Right Option` on macOS)
/// - `Escape` key to cancel an active dictation immediately
///
/// Runs defensively on a background thread; if OS permissions (e.g. macOS Accessibility or
/// Linux Wayland) deny global listening, it exits silently without crashing Voispr.
pub fn spawn_modifier_and_escape_hook(app: AppHandle) {
    thread::spawn(move || {
        #[cfg(not(target_os = "macos"))]
        let ctrl_down = Arc::new(AtomicBool::new(false));
        #[cfg(not(target_os = "macos"))]
        let meta_down = Arc::new(AtomicBool::new(false));
        let ptt_active = Arc::new(AtomicBool::new(false));

        #[cfg(not(target_os = "macos"))]
        let c_ctrl = Arc::clone(&ctrl_down);
        #[cfg(not(target_os = "macos"))]
        let c_meta = Arc::clone(&meta_down);
        let c_ptt = Arc::clone(&ptt_active);

        let _ = rdev::listen(move |event| {
            let Some(state) = app.try_state::<Arc<AppState>>() else {
                return;
            };

            match event.event_type {
                rdev::EventType::KeyPress(rdev::Key::Escape) => {
                    if state.is_active() {
                        c_ptt.store(false, Ordering::SeqCst);
                        state.cancel_dictation(&app);
                    }
                }
                #[cfg(target_os = "macos")]
                rdev::EventType::KeyPress(rdev::Key::AltGr) => {
                    if state.get_settings().enable_modifier_ptt_hook
                        && !c_ptt.swap(true, Ordering::SeqCst)
                    {
                        let _ = state.start_dictation(&app, DictationMode::PushToTalk);
                    }
                }
                #[cfg(target_os = "macos")]
                rdev::EventType::KeyRelease(rdev::Key::AltGr) => {
                    if c_ptt.swap(false, Ordering::SeqCst) && state.is_listening() {
                        state.spawn_stop_and_process(app.clone());
                    }
                }
                #[cfg(not(target_os = "macos"))]
                rdev::EventType::KeyPress(key) => {
                    match key {
                        rdev::Key::ControlLeft | rdev::Key::ControlRight => {
                            c_ctrl.store(true, Ordering::SeqCst);
                        }
                        rdev::Key::MetaLeft | rdev::Key::MetaRight => {
                            c_meta.store(true, Ordering::SeqCst);
                        }
                        _ => {}
                    }
                    if state.get_settings().enable_modifier_ptt_hook
                        && c_ctrl.load(Ordering::SeqCst)
                        && c_meta.load(Ordering::SeqCst)
                        && !c_ptt.swap(true, Ordering::SeqCst)
                    {
                        let _ = state.start_dictation(&app, DictationMode::PushToTalk);
                    }
                }
                #[cfg(not(target_os = "macos"))]
                rdev::EventType::KeyRelease(key) => {
                    match key {
                        rdev::Key::ControlLeft | rdev::Key::ControlRight => {
                            c_ctrl.store(false, Ordering::SeqCst);
                        }
                        rdev::Key::MetaLeft | rdev::Key::MetaRight => {
                            c_meta.store(false, Ordering::SeqCst);
                        }
                        _ => {}
                    }
                    if c_ptt.load(Ordering::SeqCst)
                        && (!c_ctrl.load(Ordering::SeqCst) || !c_meta.load(Ordering::SeqCst))
                    {
                        c_ptt.store(false, Ordering::SeqCst);
                        if state.is_listening() {
                            state.spawn_stop_and_process(app.clone());
                        }
                    }
                }
                _ => {}
            }
        });
    });
}
