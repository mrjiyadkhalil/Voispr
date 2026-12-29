use crate::error::VoisprError;
use keyring::{Entry, Error as KeyringErr};
use serde::{Deserialize, Serialize};

pub const KEYRING_SERVICE: &str = "app.voispr.desktop";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum AiProvider {
    Groq,
    Gemini,
    Soniox,
}

impl AiProvider {
    pub fn as_key_account(self) -> &'static str {
        match self {
            Self::Groq => "api_key_groq",
            Self::Gemini => "api_key_gemini",
            Self::Soniox => "api_key_soniox",
        }
    }

    pub fn display_name(self) -> &'static str {
        match self {
            Self::Groq => "Groq",
            Self::Gemini => "Google Gemini",
            Self::Soniox => "Soniox",
        }
    }

    pub fn all() -> [Self; 3] {
        [Self::Groq, Self::Gemini, Self::Soniox]
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderKeyStatus {
    pub provider: AiProvider,
    pub configured: bool,
    pub masked_hint: Option<String>,
}

fn entry_for(provider: AiProvider) -> Result<Entry, VoisprError> {
    Entry::new(KEYRING_SERVICE, provider.as_key_account())
        .map_err(|e| VoisprError::KeyringError(e.to_string()))
}

pub fn mask_key(raw: &str) -> String {
    let trimmed = raw.trim();
    let chars: Vec<char> = trimmed.chars().collect();
    if chars.len() <= 4 {
        "••••".to_string()
    } else {
        let tail: String = chars[chars.len() - 4..].iter().collect();
        format!("••••{tail}")
    }
}

pub fn set_api_key(provider: AiProvider, key: &str) -> Result<ProviderKeyStatus, VoisprError> {
    let trimmed = key.trim();
    if trimmed.is_empty() {
        return Err(VoisprError::InvalidApiKey(
            provider.display_name().to_string(),
        ));
    }
    let entry = entry_for(provider)?;
    entry
        .set_password(trimmed)
        .map_err(|e| VoisprError::KeyringError(e.to_string()))?;

    Ok(ProviderKeyStatus {
        provider,
        configured: true,
        masked_hint: Some(mask_key(trimmed)),
    })
}

pub fn get_api_key(provider: AiProvider) -> Result<String, VoisprError> {
    let entry = entry_for(provider)?;
    match entry.get_password() {
        Ok(secret) if !secret.trim().is_empty() => Ok(secret),
        Ok(_) | Err(KeyringErr::NoEntry) => Err(VoisprError::MissingApiKey(
            provider.display_name().to_string(),
        )),
        Err(e) => Err(VoisprError::KeyringError(e.to_string())),
    }
}

pub fn delete_api_key(provider: AiProvider) -> Result<ProviderKeyStatus, VoisprError> {
    let entry = entry_for(provider)?;
    match entry.delete_credential() {
        Ok(()) | Err(KeyringErr::NoEntry) => Ok(ProviderKeyStatus {
            provider,
            configured: false,
            masked_hint: None,
        }),
        Err(e) => Err(VoisprError::KeyringError(e.to_string())),
    }
}

pub fn get_key_status(provider: AiProvider) -> ProviderKeyStatus {
    match get_api_key(provider) {
        Ok(secret) => ProviderKeyStatus {
            provider,
            configured: true,
            masked_hint: Some(mask_key(&secret)),
        },
        Err(_) => ProviderKeyStatus {
            provider,
            configured: false,
            masked_hint: None,
        },
    }
}

pub fn get_all_key_statuses() -> Vec<ProviderKeyStatus> {
    AiProvider::all().into_iter().map(get_key_status).collect()
}
