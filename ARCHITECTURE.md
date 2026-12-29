# Voispr — System Architecture & Engineering Specification

> **Document Role:** Foundational Systems, AI Pipeline & Release Architecture  
> **Framework:** **Tauri v2** (Rust backend + React 19 / TypeScript / Tailwind CSS frontend) — strictly no Electron  
> **Distribution:** Open-Source (MIT License), BYOK (Groq, Google Gemini, Soniox), Cloud-Built via GitHub Actions → GitHub Releases

---

## 1. Architectural Goals & Performance Budgets

Voispr solves the two largest weaknesses of cloud dictation apps like Wispr Flow on desktop: high memory overhead (~800 MB idle RAM on Electron/Windows) and subscription lock-in without Banglish (Bengali + English) fluency.

| Metric | Target Budget | Rationale |
| :--- | :--- | :--- |
| **Idle RAM Footprint** | `< 75 MB` (Dashboard hidden to tray; Pill loaded) | Native OS WebView2 / WKWebView + Rust binary |
| **Installer Size (Windows NSIS/MSI)** | `~10 – 18 MB` | No bundled Chromium or Node.js runtime |
| **Hotkey-to-Mic-Start Latency** | `< 35 ms` | Pre-warmed audio device metadata + instant `cpal` stream open |
| **End-to-End Perceived Latency** | `700 ms – 1,800 ms` (Sub-2s target) | Parallel streaming (Soniox) or Groq LPU STT + Flash LLM |
| **Focus Steal Incidents** | `0` | OS-level non-activating overlay (`WS_EX_NOACTIVATE` / `NSPanel`) |
| **Local Release Build Dependency** | `0%` (100% Cloud CI) | All installers built & published via GitHub Actions `tauri-action` |

---

## 2. High-Level System Architecture

```mermaid
flowchart TB
    subgraph OS["Operating System Layer (Windows / macOS / Linux)"]
        HK["Global Hotkey Listener\n(rdev / OS Hook + tauri-plugin-global-shortcut)"]
        MIC["Microphone Input\n(cpal Real-Time Audio Thread)"]
        FG["Active Window Inspector\n(active-win-pos-rs / Win32)"]
        CLIP["OS Clipboard & Key Injection\n(arboard + enigo)"]
        KEY["OS Credential Store\n(keyring: Win Cred / Keychain / Secret Service)"]
        TRAY["System Tray / Menu Bar\n(Tauri v2 TrayIconBuilder)"]
    end

    subgraph RUST["Tauri v2 Rust Core (src-tauri)"]
        SM["Dictation State Machine\n(Idle | Listening | Processing | Error)"]
        AUD["Audio Buffer & VAD\n(16kHz Mono PCM → WAV + 33ms RMS)"]
        PIPE["AI Pipeline Orchestrator\n(2-Step STT+LLM | 1-Step Multimodal)"]
        DB["Local SQLite + FTS5\n(rusqlite bundled + 14d WAV store)"]
        PASTE["Clipboard-Safe Auto-Paste Engine"]
    end

    subgraph CLOUD["BYOK Cloud Providers (User API Keys)"]
        GROQ["Groq API\nwhisper-large-v3-turbo & Llama 3.3/3.1"]
        SONIOX["Soniox API\nReal-Time WebSocket stt-rt-v5 (BN+EN)"]
        GEMINI["Google Gemini API\ngemini-2.5-flash (Text or Direct Audio)"]
    end

    subgraph UI["Tauri v2 Multi-Window Frontend (React + TS + Tailwind)"]
        PILL["Window: 'pill'\nAlways-on-top, Transparent, Non-Focusable\n320×64 Overlay + 60fps Waveform"]
        MAIN["Window: 'main'\nDashboard (Home, History, Dictionary,\nSnippets, Style, Settings)"]
    end

    HK --> SM
    MIC --> AUD
    AUD -- "33ms RMS event" --> PILL
    SM -- "State events" --> PILL
    SM -- "State & stats" --> MAIN
    SM --> FG
    SM --> PIPE
    KEY --> PIPE
    PIPE <--> GROQ
    PIPE <--> SONIOX
    PIPE <--> GEMINI
    PIPE --> DB
    PIPE --> PASTE
    PASTE --> CLIP
    TRAY --> SM
    TRAY --> MAIN
```

---

## 3. Tauri v2 Multi-Window & Rust Backend Stack

### 3.1 Dual-Window Architecture

Voispr isolates the lightweight ambient overlay from the full dashboard using two separate Vite HTML entrypoints (`pill.html` and `index.html`) so the floating pill loads in `< 30 ms` with minimal DOM weight:

| Window Label | Entrypoint | OS Flags & Behavior |
| :--- | :--- | :--- |
| **`pill`** | `pill.html` | `decorations(false)`, `transparent(true)`, `always_on_top(true)`, `skip_taskbar(true)`, `focused(false)`, `focusable(false)`, `resizable(false)`, fixed `320×64` logical canvas anchored bottom-center above taskbar/dock. |
| **`main`** | `index.html` | `1040×700` (min `860×580`), hidden to system tray on close (`CloseRequested` → `prevent_close()` + `hide()`), opened via Tray click or first launch. |

#### Non-Focus-Stealing Overlay Guarantees
- **Windows:** `.focusable(false)` sets `WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW` on the Win32 HWND. Additionally, Voispr toggles `set_ignore_cursor_events(true/false)` via a lightweight Rust cursor-hit check or frontend hover bounds so transparent padding around the pill never blocks clicks on underlying apps (like a browser scrollbar or IDE status bar).
- **macOS:** Set `"macOSPrivateApi": true` in `tauri.conf.json` for transparent compositing, and configure the `pill` window as a non-activating floating panel (`NSWindowCollectionBehaviorCanJoinAllSpaces | NSWindowCollectionBehaviorFullScreenAuxiliary`) so it appears cleanly even over fullscreen spaces without stealing keyboard focus.
- **Linux (X11/Wayland):** `always_on_top(true)` + `skip_taskbar(true)` + `focusable(false)` with graceful fallback notes for Wayland compositors that restrict global window positioning.

---

### 3.2 Rust Crates & Tauri v2 Plugins (`src-tauri/Cargo.toml`)

| Subsystem | Crate / Plugin | Role & Architectural Justification |
| :--- | :--- | :--- |
| **Core Runtime** | `tauri = "2"` (with `tray-icon`, `macos-private-api`) | Multi-window webview host, IPC commands/events, native system tray |
| **Single Instance** | `tauri-plugin-single-instance = "2"` | Prevents duplicate tray daemons; focuses `main` window if launched twice |
| **Autostart** | `tauri-plugin-autostart = "2"` | Cross-platform "Launch Voispr at login" toggle |
| **Updater (Optional)** | `tauri-plugin-updater = "2"` / `tauri-plugin-opener = "2"` | Check GitHub Releases for newer tags and open release page / update |
| **Hotkey Engine** | `rdev = "0.5"` + `tauri-plugin-global-shortcut = "2"` | **Dual-layer:** `rdev` (low-level OS hook) enables modifier-only / single-key Push-to-Talk (`Ctrl+Win`, `Right Option`, `CapsLock`) with exact key-down/key-up timing; `tauri-plugin-global-shortcut` handles standard chords (`Ctrl+Shift+Space`, `Alt+Shift+V`) & Wayland fallback |
| **Audio Capture** | `cpal = "0.15"` + `hound = "3.5"` + `rubato = "0.16"` | Cross-platform low-latency mic stream, high-quality resampling to `16 kHz / 16-bit / Mono`, fast in-memory WAV encoding |
| **Auto-Paste** | `arboard = "3.4"` + `enigo = "0.3"` | Read/backup/restore clipboard (text + image buffers) and synthesize `Ctrl+V` / `Cmd+V` |
| **Active App Context** | `active-win-pos-rs = "0.9"` | Reads active foreground process name & window title (`Code.exe`, `Slack`, `chrome.exe`) for Style Mode routing & History tags |
| **Local Database** | `rusqlite = { version = "0.32", features = ["bundled", "fts5"] }` | Zero-dependency embedded SQLite with FTS5 full-text search for History, Dictionary, Snippets, Style Rules, and Daily Stats |
| **Secure Key Storage** | `keyring = "3"` | Stores BYOK API keys natively in Windows Credential Manager, macOS Keychain, or Linux Secret Service — never in plaintext files |
| **HTTP & WebSocket** | `reqwest = { version = "0.12", features = ["json", "multipart", "rustls-tls"] }` + `tokio-tungstenite = { version = "0.26", features = ["rustls-tls-webpki-roots"] }` | Pure-Rust TLS (`rustls`) avoids OpenSSL cross-compile headaches in GitHub Actions; powers Groq/Gemini REST and Soniox real-time WebSocket streaming |
| **Async & Serialization** | `tokio = "1"`, `serde = "1"`, `serde_json = "1"`, `base64 = "0.22"`, `uuid = "1"`, `chrono = "0.4"` | Non-blocking pipeline orchestration, structured JSON IPC, timestamps |

---

### 3.3 Tauri v2 Security & Capabilities

Permissions are strictly scoped per window:
- **`src-tauri/capabilities/main.json`** (`windows: ["main"]`): Grants access to Voispr custom IPC commands, `core:window:default`, `autostart:default`, `opener:default`.
- **`src-tauri/capabilities/pill.json`** (`windows: ["pill"]`): Minimal surface — `core:event:default`, `core:window:allow-set-ignore-cursor-events`, `core:window:allow-start-dragging`, plus read-only pill actions (`start_hands_free`, `stop_dictation`, `cancel_dictation`, `cycle_language_mode`, `retry_last_dictation`).
- **API Key Isolation:** No Tauri command EVER returns a raw API key to JavaScript. Commands only accept `save_api_key(provider, key)` and return `ProviderKeyStatus { configured: bool, masked_hint: Option<String> }` (e.g., `"••••x9Kq"`). All outbound AI HTTP/WS calls execute exclusively inside Rust.

---

## 4. End-to-End Voice Dictation Pipeline

### 4.1 Dictation State Machine

```text
                       ┌──────────────────────────┐
                       │          IDLE            │◄───────────────────────────┐
                       └──────┬────────────┬──────┘                            │
                              │            │                                   │
             PTT KeyDown      │            │  Hands-Free Hotkey / Pill Click   │
                              ▼            ▼                                   │
                    ┌──────────────────────────────┐                           │
                    │          LISTENING           │                           │
                    │  (PTT or Hands-Free Locked)  │                           │
                    └────┬──────────┬──────────┬───┘                           │
                         │          │          │                               │
         Tap < 350ms or  │          │ Esc / ✕  │ KeyUp (PTT) or Stop (HF)      │
         silent audio    │          ▼          ▼                               │
                         │     [CANCELLED]   ┌─────────────────────────┐       │
                         │          │        │       PROCESSING        │       │
                         └──────────┴───────►│ (STT → Cleanup → Paste) │       │
                                    (to IDLE)└────┬───────────────┬────┘       │
                                                  │               │            │
                                          Success │               │ Error /    │
                                                  ▼               │ Offline    │
                                          ┌──────────────┐        ▼            │
                                          │    PASTED    │   ┌─────────┐       │
                                          │  (550ms UI)  │   │  ERROR  │       │
                                          └──────┬───────┘   │ (4s UI) │       │
                                                 │           └────┬────┘       │
                                                 └────────────────┴────────────┘
```

### 4.2 Stage-by-Stage Execution Flow & Latency Budget

#### Stage 1: Trigger & Context Snapshot (`0 – 15 ms`)
1. Hotkey engine fires `TriggerStart { mode: PushToTalk | HandsFree }`.
2. In parallel:
   - Capture active foreground app metadata via `active-win-pos-rs` (`app_name`, `window_title`) to resolve the matching **Style Rule** (e.g., `Code.exe` → `Technical`).
   - Emit `pill://state` (`Listening`) to the `pill` window.
   - Start `cpal` input stream on a dedicated OS audio thread (lock-free ring buffer / `crossbeam-channel`).
   - If **Soniox WebSocket STT** is active, immediately open the `wss://stt-rt.soniox.com/transcribe-websocket` stream and begin shipping `100 ms` PCM chunks live while the user speaks!

#### Stage 2: Audio Capture, Waveform & Pre-Processing (During Speech + `~15 ms` on Stop)
1. `cpal` captures native mic sample rate (typically 44.1 kHz or 48 kHz f32) and downsamples to **16 kHz, 16-bit signed PCM, mono**.
2. Every `33 ms`, Rust calculates normalized RMS amplitude (`0.0..=1.0`) and emits `pill://audio-level` to animate the 9-bar waveform.
3. On release (`PushToTalk`) or stop (`HandsFree`):
   - **Short-Tap Guard:** If elapsed duration `< 350 ms` (or peak RMS never exceeded noise floor), abort silently and return to `Idle`.
   - **Edge Silence Trim:** Strip leading/trailing silence (keeping `120 ms` padding) so STT models don't waste time or hallucinate `"Thank you."` / `"সাবস্ক্রাইব করুন"` on dead air.
   - Encode to in-memory WAV (`~32 KB/sec` → a 10-second dictation is just `~320 KB`).
   - Spawn async task to persist WAV to `app_data_dir/audio/<uuid>.wav` (if retention > 0) so failed/offline dictations can always be retried from History.

#### Stage 3: AI Inference Pipeline (Configurable BYOK Modes)

Voispr supports **two pipelines** selectable in Settings so users can optimize for raw speed, cost, or maximum Banglish accuracy:

##### Mode A — 2-Step Fast Pipeline (Default · Target `700 – 1,400 ms`)
1. **Step A1 — Fast Speech-to-Text (STT):**
   - **Option 1: Groq `whisper-large-v3-turbo`** (`POST https://api.groq.com/openai/v1/audio/transcriptions`)
     - Multipart upload of trimmed 16 kHz WAV, `temperature=0`, `response_format=json`.
     - `prompt` field seeded with up to 150 tokens of top Personal Dictionary terms + a bilingual hint (e.g., `"Voispr, Tauri, GitHub, API, deploy. বাংলা এবং English mixed dictation."`) to bias Whisper's token decoder.
     - Typical round-trip: **`250 – 450 ms`**.
   - **Option 2: Soniox Real-Time WebSocket (`stt-rt-v5` / configurable model)**
     - Config frame sent on connect:
       ```json
       {
         "api_key": "<from_keyring>",
         "model": "stt-rt-v5",
         "audio_format": "pcm_s16le",
         "sample_rate": 16000,
         "num_channels": 1,
         "language_hints": ["bn", "en"],
         "enable_language_identification": true,
         "context": "<dictionary_terms_csv>"
       }
       ```
     - Because audio streams live while speaking, finalizing on key-up takes only **`150 – 300 ms`** and yields token-level `bn`/`en` code-switched text natively!
2. **Step A2 — Fast LLM Cleanup & Banglish Normalization:**
   - **Deterministic Snippet Fast-Path (`< 1 ms`):** Before calling the LLM, normalize the raw STT text (lowercase, strip punctuation) and check if it is an exact match for a user **Snippet** trigger. If matched, skip the LLM entirely and insert the expanded snippet in **~0 ms**!
   - **LLM Call (`300 – 750 ms`):**
     - **Google Gemini `gemini-2.5-flash`** (Recommended for Banglish accuracy — set `thinkingConfig: { thinkingBudget: 0 }` so it answers immediately without reasoning token latency!).
     - **OR Groq `llama-3.3-70b-versatile` / `llama-3.1-8b-instant`** (Ultra-fast `~200 – 350 ms` on LPU, ideal for pure English or rapid prose).
   - **Fallback Toggle:** If the user selects `"Cleanup LLM: None (Raw STT)"`, Voispr applies local dictionary regex replacements and pastes raw STT directly (`~350 ms` total).

##### Mode B — 1-Step Direct Audio Multimodal Pipeline (Best Banglish Fidelity · Target `1,100 – 1,900 ms`)
- Sends the trimmed 16 kHz WAV directly (inline base64 `audio/wav`) to **Google Gemini `gemini-2.5-flash`** (`thinkingBudget: 0`) with the full Voispr system prompt (Banglish script rules + Dictionary + Snippets + Style Mode).
- **Why this mode matters for Banglish:** Whisper occasionally forces spoken English technical terms into phonetic Bangla script (e.g., turning `"async await"` into `"অ্যাসিঙ্ক অ্যাওয়েট"`). Sending raw audio directly to Gemini 2.5 Flash lets a single multimodal model hear pronunciation, intonation, pauses, and self-corrections simultaneously and emit clean mixed Bangla + English text in one HTTP round-trip!

#### Stage 4: Clipboard-Safe Auto-Paste (`~180 ms`)
Executed in Rust on a dedicated blocking task so UI remains silky smooth:
1. **Snapshot Clipboard:** Capture current clipboard state via `arboard`:
   - Try `clipboard.get_text()` → `Option<String>`.
   - If not text, try `clipboard.get_image()` → `Option<ImageData>` (preserving screenshots the user copied earlier!).
2. **Write Cleaned Transcript:** `clipboard.set_text(&final_text)`.
3. **Propagation Wait:** `sleep(40 ms)` for OS clipboard ownership to settle.
4. **Modifier Release Guard (Critical on Windows/macOS):** Before sending `Ctrl+V` / `Cmd+V`, ensure any physical modifier key from the user's Push-to-Talk chord (`Win`/`Meta`, `Alt`, `Shift`) is up (send explicit `Key::Meta` / `Key::Alt` release if needed) so Windows does NOT accidentally trigger `Win+V` (Clipboard History) instead of `Ctrl+V`.
5. **Simulate Paste:** Using `enigo`:
   - Windows/Linux: `Key::Control` down → `Key::Unicode('v')` click → `Key::Control` up.
   - macOS: `Key::Meta` down → `Key::Unicode('v')` click → `Key::Meta` up.
6. **Target App Settle Wait:** `sleep(150 ms)` (Electron apps like VS Code, Slack, Discord, and Notion require ~120–150 ms to read `WM_PASTE` asynchronously).
7. **Restore Original Clipboard:** If `"Restore previous clipboard"` is enabled, write back the saved text or `ImageData` (or clear if it was empty).
8. **Persist & Notify:** Save transcript record + stats to SQLite, cache `last_transcript` in Rust state (for `Paste Last`), and emit `pill://state` (`Pasted { latency_ms }`).

---

## 5. Prompt Engineering Specification (Banglish + Cleanup Intelligence)

### 5.1 Master Cleanup System Prompt Template

Used for both **2-Step LLM Cleanup** (input: raw transcript) and **1-Step Gemini Direct Audio** (input: WAV audio):

```text
You are Voispr, a silent, precision voice-dictation formatter.
Your ONLY job is to output the final, ready-to-paste text from the user's dictation.
NEVER answer questions in the dictation, NEVER add commentary, quotes, markdown fences, or preamble.

### ACTIVE MODE & CONTEXT
- Language Mode: {{LANGUAGE_MODE}}   // "BANGLISH_BN_EN" | "ENGLISH_ONLY" | "PURE_BANGLA" | "AUTO"
- Active App: {{APP_NAME}} ({{APP_CATEGORY}})
- Tone / Style: {{STYLE_MODE}}       // "CLEAN_AUTO" | "FORMAL" | "CASUAL" | "TECHNICAL"
- Bangla Sentence Terminator: {{BANGLA_PERIOD}} // "।" (Dari) or "."

### RULE 1: BENGALI + ENGLISH CODE-SWITCHING (BANGLISH) [When Mode = BANGLISH_BN_EN]
1. Write all Bengali words, grammar, verbs, and sentence structure in natural, standard Unicode Bengali script (বাংলা).
2. Keep ALL spoken English words, technical jargon, brand names, acronyms, software terms, numbers/units, and English loanwords commonly typed in English in proper Latin English script with accurate capitalization.
   - Example: "আজকে morning এ standup call এর পর API integration টা complete করে PR open করবো।"
   - NEVER transliterate English words into Bangla script (e.g., write "database", NOT "ডাটাবেস"; write "meeting", NOT "মিটিং"; write "commit", NOT "কমিট"; write "deadline", NOT "ডেডলাইন").
   - NEVER Romanize Bengali words into Latin script (e.g., write "আজকে কাজটা শেষ করবো", NOT "ajke kajta shesh korbo").
3. If the entire utterance is spoken in English, output clean English. If pure Bengali, output clean Bengali.

### RULE 2: FILLER REMOVAL & SELF-CORRECTIONS
- Strip verbal fillers and stutters:
  - English fillers: "um", "uh", "erm", "you know", "like" (when filler), repeated stutters.
  - Bengali fillers: "উম", "আহ", "ইয়ে", "মানে" / "আসলে" / "তো" (ONLY when used as hesitant verbal padding, never when semantically meaningful).
- Resolve mid-sentence self-corrections by keeping ONLY the speaker's final intended thought:
  - Input: "Let's meet on Tuesday, no wait, actually make it Thursday at 3 PM"
  - Output: "Let's meet on Thursday at 3 PM."
  - Input: "কালকে সকাল দশটায়—না সরি, এগারোটায় call দিও"
  - Output: "কালকে সকাল ১১টায় call দিও।"

### RULE 3: SMART PUNCTUATION & STRUCTURE
- Add natural punctuation, paragraph breaks, and capitalization matching {{STYLE_MODE}}.
- Convert clearly enumerated spoken items ("first..., second..., third..." or "এক..., দুই..., তিন...") into clean bullet (`- `) or numbered (`1. `) lists when 3+ distinct items are dictated.
- Preserve spoken code identifiers, URLs, emails, and CLI flags verbatim in `TECHNICAL` mode.

### RULE 4: PERSONAL DICTIONARY (HIGHEST PRIORITY)
Always enforce these exact spellings and phonetic overrides:
{{DICTIONARY_BLOCK}}
// Example injected lines:
// - "ভয়েসপার" / "whisper" -> "Voispr"
// - "টরি" -> "Tauri"
// - Exact terms: Tanvir Rahman, PostgreSQL, Soniox, Next.js

### RULE 5: VOICE SNIPPETS
If the speaker utters a snippet trigger phrase, replace that trigger verbatim with its expansion:
{{SNIPPETS_BLOCK}}
// Example injected lines:
// - Trigger "my github repo" -> "https://github.com/voispr/voispr"
```

### 5.2 Concrete Banglish & Intelligence Test Cases

| Raw Spoken Input (Intent) | Expected Voispr Output | Intelligence Applied |
| :--- | :--- | :--- |
| *"উম আজকে ওই রিয়্যাক্ট প্রজেক্টের ডেপ্লয়মেন্টটা ভার্সেলে পুশ করবো—না ওয়েট, গিটহাব অ্যাকশনসে পুশ করবো"* | `আজকে ওই React project-এর deployment-টা GitHub Actions-এ push করবো।` | Filler removal, self-correction, Banglish script split |
| *"Tell him we need three things: first, update the API key in Keychain; second, fix the pill focus bug; third, tag v0.1.0."* | `Tell him we need three things:`<br>`1. Update the API key in Keychain`<br>`2. Fix the pill focus bug`<br>`3. Tag v0.1.0` | Smart numbered list + dictionary casing |
| *"ভাই একটু meeting link টা পাঠাও তো"* (with snippet `"meeting link"`) | `ভাই একটু https://meet.google.com/abc-defg-hij পাঠাও তো।` | Inline snippet expansion inside Banglish sentence |
| *"ভয়েসপার এর নতুন টরি ভার্সন টু বিল্ড খুব ফাস্ট"* | `Voispr-এর নতুন Tauri v2 build খুব fast।` | Dictionary phonetic overrides + Banglish script |

---

## 6. Local Persistence & Data Schema (SQLite)

Database file: `<app_data_dir>/voispr.db` (Windows: `%APPDATA%\app.voispr.desktop\voispr.db`, macOS: `~/Library/Application Support/app.voispr.desktop/voispr.db`, Linux: `~/.local/share/app.voispr.desktop/voispr.db`).

```sql
-- 1. Dictation History
CREATE TABLE transcripts (
    id              TEXT PRIMARY KEY,          -- UUID v4
    created_at      INTEGER NOT NULL,          -- Unix ms
    status          TEXT NOT NULL,             -- 'completed' | 'failed' | 'offline_queued'
    raw_text        TEXT,                      -- Raw STT output (NULL in 1-step Gemini audio mode)
    cleaned_text    TEXT,                      -- Final pasted text
    language_mode   TEXT NOT NULL,             -- 'BANGLISH_BN_EN' | 'ENGLISH_ONLY' | 'PURE_BANGLA' | 'AUTO'
    style_mode      TEXT NOT NULL,             -- 'CLEAN_AUTO' | 'FORMAL' | 'CASUAL' | 'TECHNICAL'
    target_app      TEXT,                      -- e.g. 'VS Code', 'Slack', 'Chrome'
    stt_provider    TEXT NOT NULL,             -- 'groq' | 'soniox' | 'gemini_direct'
    llm_provider    TEXT,                      -- 'gemini' | 'groq' | NULL
    audio_path      TEXT,                      -- Relative path in app_data_dir/audio/<id>.wav
    audio_duration_ms INTEGER NOT NULL DEFAULT 0,
    latency_ms      INTEGER NOT NULL DEFAULT 0,
    word_count      INTEGER NOT NULL DEFAULT 0,
    error_message   TEXT
);

CREATE VIRTUAL TABLE transcripts_fts USING fts5(
    cleaned_text, raw_text, target_app,
    content='transcripts', content_rowid='rowid'
);

-- 2. Personal Dictionary & Phonetic Overrides
CREATE TABLE dictionary_entries (
    id              TEXT PRIMARY KEY,
    spoken_variant  TEXT,                      -- Optional misheard/Bangla variant (e.g. "ভয়েসপার")
    canonical_term  TEXT NOT NULL,             -- Exact output spelling (e.g. "Voispr")
    source          TEXT NOT NULL DEFAULT 'manual', -- 'manual' | 'learned' | 'starter_pack'
    created_at      INTEGER NOT NULL
);

-- 3. Voice Snippets
CREATE TABLE snippets (
    id              TEXT PRIMARY KEY,
    trigger_phrase  TEXT NOT NULL UNIQUE,      -- Max 60 chars, normalized lowercase for fast match
    expansion_text  TEXT NOT NULL,             -- Max 4,000 chars
    exact_only      INTEGER NOT NULL DEFAULT 0,-- 1 = standalone only, 0 = inline + standalone
    created_at      INTEGER NOT NULL,
    updated_at      INTEGER NOT NULL
);

-- 4. App-Specific Style Rules
CREATE TABLE style_rules (
    id              TEXT PRIMARY KEY,
    app_match       TEXT NOT NULL UNIQUE,      -- Process or app name pattern (e.g. 'code', 'slack')
    display_name    TEXT NOT NULL,
    style_mode      TEXT NOT NULL,
    language_override TEXT                     -- Optional language lock per app
);

-- 5. Daily Analytics Rollup (for Home stats & streak heatmap)
CREATE TABLE daily_stats (
    date_iso        TEXT PRIMARY KEY,          -- 'YYYY-MM-DD'
    word_count      INTEGER NOT NULL DEFAULT 0,
    dictation_count INTEGER NOT NULL DEFAULT 0,
    speaking_ms     INTEGER NOT NULL DEFAULT 0
);

-- 6. Non-Sensitive Preferences (NEVER stores API keys)
CREATE TABLE settings (
    key             TEXT PRIMARY KEY,
    value_json      TEXT NOT NULL
);
```

- **Audio Retention Sweeper:** Runs once at startup and every 6 hours, deleting `audio/*.wav` files older than `audio_retention_days` (default `14`) and setting `audio_path = NULL` while preserving the text transcript in History.

---

## 7. Cloud CI/CD Build & Release Pipeline (GitHub Actions)

Voispr strictly enforces **zero local installer exports**. All production builds for Windows (`.msi` + NSIS `.exe`), macOS (Apple Silicon & Intel `.dmg`), and Linux (`.AppImage` + `.deb`) are compiled in clean GitHub-hosted runners and published directly to **GitHub Releases**.

### 7.1 Continuous Integration Workflow (`.github/workflows/ci.yml`)

Runs on every Pull Request and push to `main` to guarantee the release pipeline never breaks:
1. Frontend checks: `npm ci`, `npm run typecheck` (`tsc --noEmit`), `npm run lint`, `npm run build`.
2. Rust checks (Windows & Ubuntu matrix): `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test` (unit tests for Banglish prompt builder, snippet fast-path matcher, silence trimmer, and SQLite migrations).

### 7.2 Automated Release Workflow (`.github/workflows/release.yml`)

Triggered automatically on semantic version tags (`git tag v0.1.0 && git push origin v0.1.0`) or manually via `workflow_dispatch`:

```yaml
name: Release Voispr

on:
  push:
    tags:
      - 'v*'
  workflow_dispatch:

jobs:
  publish-tauri:
    permissions:
      contents: write
    strategy:
      fail-fast: false
      matrix:
        include:
          - platform: windows-latest
            args: ''
          - platform: macos-latest
            args: '--target aarch64-apple-darwin'
          - platform: macos-latest
            args: '--target x86_64-apple-darwin'
          - platform: ubuntu-22.04
            args: ''

    runs-on: ${{ matrix.platform }}

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: 'npm'

      - name: Install Rust stable
        uses: dtolnay/rust-toolchain@stable
        with:
          targets: ${{ matrix.platform == 'macos-latest' && 'aarch64-apple-darwin,x86_64-apple-darwin' || '' }}

      - name: Cache Rust dependencies
        uses: Swatinem/rust-cache@v2
        with:
          workspaces: './src-tauri -> target'

      - name: Install Linux system dependencies
        if: matrix.platform == 'ubuntu-22.04'
        run: |
          sudo apt-get update
          sudo apt-get install -y \
            libwebkit2gtk-4.1-dev \
            libappindicator3-dev \
            librsvg2-dev \
            patchelf \
            libasound2-dev \
            libxdo-dev \
            libxtst-dev \
            libsecret-1-dev

      - name: Install frontend dependencies
        run: npm ci

      - name: Build and publish to GitHub Releases
        uses: tauri-apps/tauri-action@v0
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        with:
          tagName: ${{ github.ref_name }}
          releaseName: 'Voispr v__VERSION__'
          releaseBody: |
            ## Voispr v__VERSION__
            Open-source AI voice dictation with first-class Bengali + English (Banglish) code-switching.

            ### Downloads
            - **Windows:** `.exe` (NSIS installer, recommended) or `.msi`
            - **macOS:** `aarch64.dmg` (Apple Silicon M1–M4) or `x64.dmg` (Intel)
            - **Linux:** `.AppImage` or `.deb`

            > **Note (Unsigned Open-Source Build):** On Windows SmartScreen, click *More info → Run anyway*. On macOS, run `xattr -cr /Applications/Voispr.app` or allow in *Privacy & Security*.
          releaseDraft: true
          prerelease: false
          args: ${{ matrix.args }}
```

### 7.3 Linux Native Dependency Notes (Critical for Green CI)
Notice the extra Ubuntu packages in `release.yml` beyond standard Tauri v2 defaults:
- `libasound2-dev` — required by `cpal` (ALSA audio headers).
- `libxdo-dev` & `libxtst-dev` — required by `enigo` & `rdev` (X11 keyboard event simulation & hooking).
- `libsecret-1-dev` — required by `keyring` (Linux Secret Service backend).

### 7.4 Release Lifecycle & Artifact Matrix

| Target OS | Runner | Output Artifacts Attached to GitHub Release |
| :--- | :--- | :--- |
| **Windows (x64)** | `windows-latest` | `Voispr_<ver>_x64-setup.exe` (NSIS) & `Voispr_<ver>_x64_en-US.msi` |
| **macOS (Apple Silicon)** | `macos-latest` | `Voispr_<ver>_aarch64.dmg` |
| **macOS (Intel)** | `macos-latest` | `Voispr_<ver>_x64.dmg` |
| **Linux (x64)** | `ubuntu-22.04` | `Voispr_<ver>_amd64.AppImage` & `Voispr_<ver>_amd64.deb` |

- `releaseDraft: true` lets the maintainer review all 4 matrix artifacts and release notes before clicking **Publish release** on GitHub.
- Version consistency: `package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json` MUST always share the exact same SemVer (`0.1.0` matching tag `v0.1.0`). A lightweight release-check step in CI validates version parity on tag pushes.
