use crate::db::AppSettings;
use crate::state::DictationStatePayload;
use tauri::{AppHandle, LogicalSize, Manager, PhysicalPosition, Size};

pub const PILL_RESTING_W: f64 = 96.0;
pub const PILL_RESTING_H: f64 = 28.0;
pub const PILL_EXPANDED_W: f64 = 320.0;
pub const PILL_EXPANDED_H: f64 = 64.0;

/// Position and size the non-focus-stealing `pill` window on the primary monitor's work area.
/// Strictly NEVER calls `.set_focus()` on the pill window (Guardrail G1).
pub fn position_pill(app: &AppHandle, dock: &str, expanded: bool) {
    let Some(pill) = app.get_webview_window("pill") else {
        return;
    };

    let _ = pill.set_focusable(false);

    let (w, h) = if expanded {
        (PILL_EXPANDED_W, PILL_EXPANDED_H)
    } else {
        (PILL_RESTING_W, PILL_RESTING_H)
    };
    let _ = pill.set_size(Size::Logical(LogicalSize::new(w, h)));

    if let Ok(Some(monitor)) = pill.primary_monitor() {
        let work = monitor.work_area();
        let scale = monitor.scale_factor();
        let phys_w = (w * scale) as i32;
        let phys_h = (h * scale) as i32;
        let margin = (18.0 * scale) as i32;

        let (x, y) = match dock {
            "top_center" => (
                work.position.x + ((work.size.width as i32) - phys_w) / 2,
                work.position.y + margin,
            ),
            "bottom_left" => (
                work.position.x + margin,
                work.position.y + (work.size.height as i32) - phys_h - margin,
            ),
            "bottom_right" => (
                work.position.x + (work.size.width as i32) - phys_w - margin,
                work.position.y + (work.size.height as i32) - phys_h - margin,
            ),
            _ => (
                // default: bottom_center
                work.position.x + ((work.size.width as i32) - phys_w) / 2,
                work.position.y + (work.size.height as i32) - phys_h - margin,
            ),
        };

        let _ = pill.set_position(PhysicalPosition::new(x, y));
    }
}

/// Synchronize pill visibility, size, and cursor-event capture for the current dictation state.
pub fn sync_pill_for_state(
    app: &AppHandle,
    payload: &DictationStatePayload,
    settings: &AppSettings,
    temporarily_hidden: bool,
) {
    let Some(pill) = app.get_webview_window("pill") else {
        return;
    };

    let _ = pill.set_focusable(false);
    let is_idle = matches!(payload, DictationStatePayload::Idle);

    if is_idle {
        if temporarily_hidden
            || settings.pill_visibility == "hidden"
            || settings.pill_visibility == "active_only"
        {
            let _ = pill.set_ignore_cursor_events(true);
            let _ = pill.hide();
        } else {
            position_pill(app, &settings.pill_position, false);
            let _ = pill.set_ignore_cursor_events(false);
            let _ = pill.show();
        }
    } else {
        // Active states (Listening, Processing, Pasted, Error) always show expanded pill
        // unless the user explicitly disabled the pill completely ("hidden").
        if settings.pill_visibility == "hidden" {
            let _ = pill.set_ignore_cursor_events(true);
            let _ = pill.hide();
        } else {
            position_pill(app, &settings.pill_position, true);
            let _ = pill.set_ignore_cursor_events(false);
            let _ = pill.show();
        }
    }
}
