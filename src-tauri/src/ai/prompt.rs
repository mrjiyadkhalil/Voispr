use crate::db::{DictionaryEntry, LanguageMode, Snippet, StyleMode};
use unicode_normalization::UnicodeNormalization;

pub struct PromptContext<'a> {
    pub language_mode: LanguageMode,
    pub style_mode: StyleMode,
    pub app_name: &'a str,
    pub app_category: &'a str,
    pub bangla_dari: bool,
    pub keep_english_script_in_banglish: bool,
    pub remove_fillers: bool,
    pub auto_self_correction: bool,
    pub smart_lists: bool,
    pub dictionary: &'a [DictionaryEntry],
    pub snippets: &'a [Snippet],
}

fn normalize_trigger_key(input: &str) -> String {
    input
        .nfc()
        .collect::<String>()
        .to_lowercase()
        .trim()
        .trim_matches(|c: char| c.is_ascii_punctuation() || c == '।' || c == '“' || c == '”')
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

/// Deterministic `< 1 ms` fast-path for exact standalone voice snippet triggers.
pub fn match_exact_snippet(raw_text: &str, snippets: &[Snippet]) -> Option<String> {
    let normalized = normalize_trigger_key(raw_text);
    if normalized.is_empty() {
        return None;
    }

    for snippet in snippets {
        if normalize_trigger_key(&snippet.trigger_phrase) == normalized {
            return Some(snippet.expansion_text.clone());
        }
    }
    None
}

/// Build a compact (~150-token max) prompt hint for Whisper STT decoding.
pub fn build_whisper_prompt_hint(
    dictionary: &[DictionaryEntry],
    language_mode: LanguageMode,
) -> String {
    let mut parts: Vec<String> = Vec::new();
    for entry in dictionary.iter().take(25) {
        parts.push(entry.canonical_term.clone());
    }
    let vocab = if parts.is_empty() {
        String::new()
    } else {
        format!("Vocabulary: {}. ", parts.join(", "))
    };

    let mode_hint = match language_mode {
        LanguageMode::BanglishBnEn => {
            "বাংলা এবং English mixed code-switching dictation. Keep English technical words in English."
        }
        LanguageMode::EnglishOnly => "Clean English dictation with punctuation.",
        LanguageMode::PureBangla => "পরিষ্কার বাংলা শ্রুতলিপি।",
        LanguageMode::Auto => "Natural multilingual dictation with punctuation.",
    };

    let full = format!("{vocab}{mode_hint}");
    full.chars().take(480).collect()
}

pub fn build_cleanup_system_prompt(ctx: &PromptContext<'_>) -> String {
    let bangla_period = if ctx.bangla_dari { "।" } else { "." };

    let mut prompt = format!(
        "You are Voispr, a silent, precision voice-dictation formatter.\n\
         Your ONLY job is to output the final, ready-to-paste text from the user's dictation.\n\
         NEVER answer questions in the dictation, NEVER add commentary, quotes, markdown fences, or preamble.\n\n\
         ### ACTIVE MODE & CONTEXT\n\
         - Language Mode: {lang}\n\
         - Active App: {app} ({cat})\n\
         - Tone / Style: {style}\n\
         - Bangla Sentence Terminator: {period}\n\n",
        lang = ctx.language_mode.as_str(),
        app = ctx.app_name,
        cat = ctx.app_category,
        style = ctx.style_mode.as_str(),
        period = bangla_period,
    );

    match ctx.language_mode {
        LanguageMode::BanglishBnEn if ctx.keep_english_script_in_banglish => {
            prompt.push_str(
                "### RULE 1: BENGALI + ENGLISH CODE-SWITCHING (BANGLISH)\n\
                 1. Write all Bengali words, grammar, verbs, and sentence structure in natural, standard Unicode Bengali script (বাংলা).\n\
                 2. Keep ALL spoken English words, technical jargon, brand names, acronyms, software terms, numbers/units, and English loanwords commonly typed in English in proper Latin English script with accurate capitalization.\n\
                    - Example: \"আজকে morning-এ standup call-এর পর API integration-টা complete করে PR open করবো।\"\n\
                    - NEVER transliterate English words into Bangla script (write \"database\", NOT \"ডাটাবেস\"; \"meeting\", NOT \"মিটিং\"; \"commit\", NOT \"কমিট\"; \"deadline\", NOT \"ডেডলাইন\").\n\
                    - NEVER Romanize Bengali words into Latin script (write \"আজকে কাজটা শেষ করবো\", NOT \"ajke kajta shesh korbo\").\n\
                 3. If the entire utterance is spoken in English, output clean English. If pure Bengali, output clean Bengali.\n\n",
            );
        }
        LanguageMode::EnglishOnly => {
            prompt.push_str(
                "### RULE 1: ENGLISH MODE\n\
                 Output clean, natural English prose with accurate spelling and punctuation.\n\n",
            );
        }
        LanguageMode::PureBangla => {
            prompt.push_str(
                "### RULE 1: PURE BANGLA MODE\n\
                 Output natural, standard Unicode Bengali script (বাংলা) with proper punctuation.\n\n",
            );
        }
        _ => {
            prompt.push_str(
                "### RULE 1: MULTILINGUAL AUTO MODE\n\
                 Preserve the speaker's natural language(s) and scripts accurately without translating.\n\n",
            );
        }
    }

    prompt.push_str("### RULE 2: CLEANUP & STRUCTURE\n");
    if ctx.remove_fillers {
        prompt.push_str(
            "- Strip verbal fillers and stutters (English: \"um\", \"uh\", \"erm\", filler \"like\"; Bengali: \"উম\", \"আহ\", \"ইয়ে\", hesitant padding \"মানে\"/\"আসলে\"/\"তো\" when non-semantic).\n",
        );
    }
    if ctx.auto_self_correction {
        prompt.push_str(
            "- Resolve mid-sentence self-corrections by keeping ONLY the speaker's final intended thought (e.g. \"Tuesday, no wait, Thursday\" -> \"Thursday\"; \"দশটায়—না সরি, এগারোটায়\" -> \"১১টায়\").\n",
        );
    }
    if ctx.smart_lists {
        prompt.push_str(
            "- Convert clearly enumerated spoken items (3+ items like \"first..., second..., third...\") into clean bullet (`- `) or numbered (`1. `) lists.\n",
        );
    }
    prompt.push_str("- Add natural punctuation, paragraph breaks, and capitalization matching the active Tone / Style. Preserve code identifiers, URLs, emails, and CLI flags verbatim in TECHNICAL mode.\n\n");

    if !ctx.dictionary.is_empty() {
        prompt.push_str("### RULE 3: PERSONAL DICTIONARY (HIGHEST PRIORITY)\nAlways enforce these exact spellings and phonetic overrides:\n");
        for entry in ctx.dictionary {
            if let Some(ref variant) = entry.spoken_variant {
                prompt.push_str(&format!(
                    "- \"{variant}\" -> \"{}\"\n",
                    entry.canonical_term
                ));
            } else {
                prompt.push_str(&format!("- Exact term: {}\n", entry.canonical_term));
            }
        }
        prompt.push('\n');
    }

    let inline_snippets: Vec<&Snippet> = ctx.snippets.iter().filter(|s| !s.exact_only).collect();
    if !inline_snippets.is_empty() {
        prompt.push_str("### RULE 4: VOICE SNIPPETS\nIf the speaker utters a snippet trigger phrase, replace that trigger verbatim with its expansion:\n");
        for s in inline_snippets {
            prompt.push_str(&format!(
                "- Trigger \"{}\" -> \"{}\"\n",
                s.trigger_phrase, s.expansion_text
            ));
        }
        prompt.push('\n');
    }

    prompt
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn banglish_prompt_includes_script_rules_dictionary_and_snippets() {
        let dict = vec![
            DictionaryEntry {
                id: "1".into(),
                spoken_variant: Some("ভয়েসপার".into()),
                canonical_term: "Voispr".into(),
                source: "manual".into(),
                created_at: 0,
            },
            DictionaryEntry {
                id: "2".into(),
                spoken_variant: None,
                canonical_term: "Tauri v2".into(),
                source: "manual".into(),
                created_at: 0,
            },
        ];
        let snippets = vec![Snippet {
            id: "s1".into(),
            trigger_phrase: "my github repo".into(),
            expansion_text: "https://github.com/voispr/voispr".into(),
            exact_only: false,
            created_at: 0,
            updated_at: 0,
        }];
        let ctx = PromptContext {
            language_mode: LanguageMode::BanglishBnEn,
            style_mode: StyleMode::Technical,
            app_name: "VS Code",
            app_category: "code",
            bangla_dari: true,
            keep_english_script_in_banglish: true,
            remove_fillers: true,
            auto_self_correction: true,
            smart_lists: true,
            dictionary: &dict,
            snippets: &snippets,
        };

        let prompt = build_cleanup_system_prompt(&ctx);
        assert!(prompt.contains("BENGALI + ENGLISH CODE-SWITCHING"));
        assert!(prompt.contains("\"ভয়েসপার\" -> \"Voispr\""));
        assert!(prompt.contains("Exact term: Tauri v2"));
        assert!(prompt.contains("Trigger \"my github repo\""));
    }

    #[test]
    fn exact_snippet_fast_path_handles_case_punctuation_and_nfc() {
        let snippets = vec![Snippet {
            id: "s1".into(),
            trigger_phrase: "My Calendar Link".into(),
            expansion_text: "https://cal.com/voispr".into(),
            exact_only: true,
            created_at: 0,
            updated_at: 0,
        }];

        let matched = match_exact_snippet("  my   calendar link. ", &snippets);
        assert_eq!(matched.as_deref(), Some("https://cal.com/voispr"));
        assert_eq!(
            match_exact_snippet("send my calendar link please", &snippets),
            None
        );
    }
}
