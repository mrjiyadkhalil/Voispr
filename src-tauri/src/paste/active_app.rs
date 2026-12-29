use active_win_pos_rs::get_active_window;

#[derive(Debug, Clone)]
pub struct ActiveAppContext {
    pub app_name: String,
    pub window_title: String,
    pub category: &'static str,
}

impl Default for ActiveAppContext {
    fn default() -> Self {
        Self {
            app_name: "Unknown".to_string(),
            window_title: String::new(),
            category: "general",
        }
    }
}

pub fn capture_active_app() -> ActiveAppContext {
    match get_active_window() {
        Ok(win) => {
            let app_name = if win.app_name.trim().is_empty() {
                "Unknown".to_string()
            } else {
                win.app_name
            };
            let category = classify_app(&app_name, &win.title);
            ActiveAppContext {
                app_name,
                window_title: win.title,
                category,
            }
        }
        Err(()) => ActiveAppContext::default(),
    }
}

pub fn classify_app(app_name: &str, window_title: &str) -> &'static str {
    let lower_app = app_name.to_lowercase();
    let lower_title = window_title.to_lowercase();

    if lower_app.contains("code")
        || lower_app.contains("cursor")
        || lower_app.contains("terminal")
        || lower_app.contains("powershell")
        || lower_app.contains("iterm")
        || lower_app.contains("warp")
        || lower_app.contains("idea")
        || lower_app.contains("zed")
    {
        return "code";
    }

    if lower_app.contains("slack")
        || lower_app.contains("discord")
        || lower_app.contains("whatsapp")
        || lower_app.contains("telegram")
        || lower_app.contains("messenger")
        || lower_app.contains("teams")
        || lower_title.contains("whatsapp")
        || lower_title.contains("slack")
    {
        return "chat";
    }

    if lower_app.contains("outlook")
        || lower_app.contains("mail")
        || lower_app.contains("thunderbird")
        || lower_title.contains("gmail")
        || lower_title.contains("mail")
    {
        return "email";
    }

    if lower_app.contains("chrome")
        || lower_app.contains("edge")
        || lower_app.contains("firefox")
        || lower_app.contains("safari")
        || lower_app.contains("brave")
        || lower_app.contains("arc")
    {
        return "browser";
    }

    "general"
}
