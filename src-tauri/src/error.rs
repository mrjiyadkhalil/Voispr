use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum VoisprError {
    #[error("API key is not configured for {0}")]
    MissingApiKey(String),

    #[error("Invalid or unauthorized API key for {0}")]
    InvalidApiKey(String),

    #[error("Network unavailable or request timed out: {0}")]
    NetworkOffline(String),

    #[error("Provider rate limit exceeded for {0}")]
    RateLimited(String),

    #[error("AI provider error: {0}")]
    ProviderError(String),

    #[error("Microphone unavailable: {0}")]
    MicUnavailable(String),

    #[error("Recording was too short or silent")]
    AudioTooShort,

    #[error("Clipboard error: {0}")]
    ClipboardError(String),

    #[error("Auto-paste simulation error: {0}")]
    PasteError(String),

    #[error("Local database error: {0}")]
    DatabaseError(String),

    #[error("OS credential store error: {0}")]
    KeyringError(String),

    #[error("Global hotkey error: {0}")]
    HotkeyError(String),

    #[error("Dictation cancelled")]
    Cancelled,
}

impl VoisprError {
    pub fn code(&self) -> &'static str {
        match self {
            Self::MissingApiKey(_) => "MISSING_API_KEY",
            Self::InvalidApiKey(_) => "INVALID_API_KEY",
            Self::NetworkOffline(_) => "NETWORK_OFFLINE",
            Self::RateLimited(_) => "RATE_LIMITED",
            Self::ProviderError(_) => "PROVIDER_ERROR",
            Self::MicUnavailable(_) => "MIC_UNAVAILABLE",
            Self::AudioTooShort => "AUDIO_TOO_SHORT",
            Self::ClipboardError(_) => "CLIPBOARD_ERROR",
            Self::PasteError(_) => "PASTE_ERROR",
            Self::DatabaseError(_) => "DATABASE_ERROR",
            Self::KeyringError(_) => "KEYRING_ERROR",
            Self::HotkeyError(_) => "HOTKEY_ERROR",
            Self::Cancelled => "CANCELLED",
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct SerializedError {
    code: &'static str,
    message: String,
}

impl Serialize for VoisprError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        SerializedError {
            code: self.code(),
            message: self.to_string(),
        }
        .serialize(serializer)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_error_with_code_and_message() {
        let err = VoisprError::InvalidApiKey("groq".to_string());
        let val = serde_json::to_value(&err).expect("serialize VoisprError");
        assert_eq!(val["code"], "INVALID_API_KEY");
        assert!(val["message"].as_str().unwrap_or_default().contains("groq"));
    }
}
