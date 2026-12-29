pub mod active_app;

use crate::error::VoisprError;
use arboard::{Clipboard, ImageData};
use enigo::{
    Direction::{Click, Press, Release},
    Enigo, Key, Keyboard, Settings,
};
use std::borrow::Cow;
use std::thread;
use std::time::Duration;

enum ClipboardSnapshot {
    Text(String),
    Image {
        width: usize,
        height: usize,
        bytes: Vec<u8>,
    },
    Empty,
}

fn snapshot_clipboard(clipboard: &mut Clipboard) -> ClipboardSnapshot {
    if let Ok(text) = clipboard.get_text() {
        return ClipboardSnapshot::Text(text);
    }
    if let Ok(img) = clipboard.get_image() {
        return ClipboardSnapshot::Image {
            width: img.width,
            height: img.height,
            bytes: img.bytes.into_owned(),
        };
    }
    ClipboardSnapshot::Empty
}

fn restore_snapshot(clipboard: &mut Clipboard, snapshot: ClipboardSnapshot) {
    match snapshot {
        ClipboardSnapshot::Text(text) => {
            let _ = clipboard.set_text(text);
        }
        ClipboardSnapshot::Image {
            width,
            height,
            bytes,
        } => {
            let _ = clipboard.set_image(ImageData {
                width,
                height,
                bytes: Cow::Owned(bytes),
            });
        }
        ClipboardSnapshot::Empty => {
            let _ = clipboard.clear();
        }
    }
}

/// Write `text` to the OS clipboard, simulate Ctrl+V / Cmd+V with a modifier-release guard,
/// wait for target apps (including Electron apps) to consume the paste, and restore the
/// user's prior clipboard text or image buffer.
pub fn clipboard_safe_paste(text: &str, restore_clipboard: bool) -> Result<(), VoisprError> {
    let mut clipboard = Clipboard::new().map_err(|e| VoisprError::ClipboardError(e.to_string()))?;

    let previous = if restore_clipboard {
        Some(snapshot_clipboard(&mut clipboard))
    } else {
        None
    };

    clipboard
        .set_text(text.to_string())
        .map_err(|e| VoisprError::ClipboardError(e.to_string()))?;

    // Allow OS clipboard ownership to settle.
    thread::sleep(Duration::from_millis(40));

    let mut enigo =
        Enigo::new(&Settings::default()).map_err(|e| VoisprError::PasteError(e.to_string()))?;

    // Release stray modifier keys from push-to-talk chords so Windows never triggers Win+V.
    let _ = enigo.key(Key::Meta, Release);
    let _ = enigo.key(Key::Alt, Release);
    let _ = enigo.key(Key::Shift, Release);
    thread::sleep(Duration::from_millis(10));

    #[cfg(target_os = "macos")]
    let modifier = Key::Meta;
    #[cfg(not(target_os = "macos"))]
    let modifier = Key::Control;

    enigo
        .key(modifier, Press)
        .map_err(|e| VoisprError::PasteError(e.to_string()))?;
    enigo
        .key(Key::Unicode('v'), Click)
        .map_err(|e| VoisprError::PasteError(e.to_string()))?;
    enigo
        .key(modifier, Release)
        .map_err(|e| VoisprError::PasteError(e.to_string()))?;

    // Electron apps (VS Code, Slack, Notion) consume WM_PASTE asynchronously (~120–150 ms).
    thread::sleep(Duration::from_millis(150));

    if let Some(prev) = previous {
        restore_snapshot(&mut clipboard, prev);
    }

    Ok(())
}

pub fn copy_to_clipboard_only(text: &str) -> Result<(), VoisprError> {
    let mut clipboard = Clipboard::new().map_err(|e| VoisprError::ClipboardError(e.to_string()))?;
    clipboard
        .set_text(text.to_string())
        .map_err(|e| VoisprError::ClipboardError(e.to_string()))?;
    Ok(())
}
