# Voispr — Agent & Contributor Engineering Guide

> **Document Role:** Engineering Contract, Guardrails & Phased Implementation Roadmap  
> **Companion Docs:** Read [`DESIGN.md`](./DESIGN.md) for visual/UX specs and [`ARCHITECTURE.md`](./ARCHITECTURE.md) for Tauri v2, AI pipeline, and CI/CD specs before writing code.

---

## 1. Project Identity & Locked Decisions

- **Name:** **Voispr**
- **License:** MIT License (public open-source GitHub repository)
- **Mission:** Fast, lightweight, privacy-respecting AI desktop voice dictation inspired by Wispr Flow, featuring **BYOK (Bring Your Own API Key)** support (Groq, Google Gemini, Soniox) and **first-class Bengali + English code-switching (Banglish)**.
- **Locked Framework:** **Tauri v2** (React + TypeScript + Tailwind CSS + Rust). **Strictly no Electron**, no bundled Node/Chromium, no paid cloud relay backend.
- **Locked Release Strategy:** Zero local installer builds. All production installers (Windows `.exe`/`.msi`, macOS `.dmg`, Linux `.AppImage`/`.deb`) are compiled in the cloud via **GitHub Actions** (`tauri-apps/tauri-action`) and attached to **GitHub Releases** from `v*` version tags.

---

## 2. Canonical Repository Structure

Every agent and contributor MUST organize files according to this layout:

```text
Voispr/
├── .github/
│   └── workflows/
│       ├── ci.yml                  # PR checks: tsc, lint, cargo fmt/clippy/test
│       └── release.yml             # Tag v* → tauri-apps/tauri-action → GitHub Releases
├── public/
│   ├── fonts/                      # Bundled Inter, Instrument Serif, Noto Sans Bengali, JetBrains Mono
│   └── sounds/                     # Subtle <60ms start/stop/cancel audio cues
├── src/                            # React + TypeScript + Tailwind frontend
│   ├── pill/                       # Lightweight 'pill' window bundle
│   │   ├── main.tsx                # Entrypoint for pill.html
│   │   ├── PillApp.tsx             # Floating pill state machine UI
│   │   └── Waveform.tsx            # 9-bar 60fps canvas/CSS audio visualizer
│   ├── dashboard/                  # Full 'main' dashboard window bundle
│   │   ├── main.tsx                # Entrypoint for index.html
│   │   ├── App.tsx                 # Shell + Sidebar + Router
│   │   ├── pages/
│   │   │   ├── HomePage.tsx        # Stats cards, streak, pipeline status, recent activity
│   │   │   ├── HistoryPage.tsx     # Searchable feed, raw/cleaned diff, audio play, retry
│   │   │   ├── DictionaryPage.tsx  # Custom terms & Banglish phonetic overrides
│   │   │   ├── SnippetsPage.tsx    # Voice triggers & text expansions
│   │   │   ├── StylePage.tsx       # Tone modes & per-app override rules
│   │   │   └── SettingsPage.tsx    # General, Audio, BYOK Providers, Language, Privacy
│   │   └── components/             # Shared UI primitives (Card, Modal, HotkeyRecorder, Badge)
│   ├── lib/
│   │   ├── tauri.ts                # Strictly typed wrappers around invoke() & listen()
│   │   └── types.ts                # Shared TS interfaces mirroring Rust serde structs
│   └── styles/
│       └── globals.css             # CSS custom properties from DESIGN.md + Tailwind directives
├── src-tauri/                      # Rust backend (Tauri v2)
│   ├── Cargo.toml
│   ├── tauri.conf.json             # Dual-window config (main + pill), bundle targets
│   ├── capabilities/
│   │   ├── main.json               # Dashboard window permissions
│   │   └── pill.json               # Minimal overlay window permissions
│   ├── icons/                      # App & dynamic tray icons (idle, listening, error)
│   └── src/
│       ├── main.rs                 # Minimal binary entrypoint calling lib::run()
│       ├── lib.rs                  # Tauri Builder, tray setup, window lifecycle, IPC registration
│       ├── state.rs                # AppState (dictation FSM, cancel tokens, last_transcript)
│       ├── commands/               # Tauri IPC handlers grouped by domain
│       │   ├── mod.rs
│       │   ├── dictation.rs
│       │   ├── history.rs
│       │   ├── dictionary.rs
│       │   ├── snippets.rs
│       │   ├── settings.rs
│       │   └── providers.rs        # Keyring save/status/test_connection (never returns raw key)
│       ├── audio/
│       │   ├── mod.rs
│       │   ├── capture.rs          # cpal stream, 16kHz resample, 33ms RMS emission
│       │   └── wav.rs              # Edge silence trimmer + in-memory WAV encoder
│       ├── hotkey/
│       │   ├── mod.rs              # Dual-layer rdev + global-shortcut engine + 350ms tap guard
│       ├── paste/
│       │   ├── mod.rs              # arboard text/image backup + enigo Ctrl/Cmd+V + restore
│       │   └── active_app.rs       # Foreground app context resolution
│       ├── ai/
│       │   ├── mod.rs              # Pipeline orchestrator (2-step vs 1-step)
│       │   ├── prompt.rs           # Banglish + cleanup + dictionary + snippets prompt builder
│       │   ├── groq.rs             # Groq Whisper STT + Groq Llama cleanup
│       │   ├── soniox.rs           # Soniox real-time WebSocket BN+EN STT
│       │   └── gemini.rs           # Gemini 2.5 Flash (text cleanup & direct audio mode)
│       ├── db/
│       │   ├── mod.rs              # rusqlite connection pool, migrations, FTS5 queries
│       │   └── retention.rs        # 14-day audio file cleanup sweeper
│       └── secrets.rs              # OS keyring wrapper (Win Cred / Keychain / Secret Service)
├── index.html                      # Vite entrypoint for Dashboard ('main')
├── pill.html                       # Vite entrypoint for Floating Pill ('pill')
├── package.json
├── vite.config.ts                  # Multi-page Rollup inputs (index.html + pill.html)
├── DESIGN.md
├── ARCHITECTURE.md
├── AGENT.md
├── LICENSE                         # MIT License
├── README.md                       # Open-source overview, BYOK setup, GitHub Releases links
└── .gitignore
```

---

## 3. Coding Conventions

### 3.1 Frontend (TypeScript + React + Tailwind)
- **Strict TypeScript:** `strict: true`, no `any`, no unverified type casts. Every Tauri IPC call goes through `src/lib/tauri.ts` with explicit request/response types matching Rust `serde` structs (`camelCase` via `#[serde(rename_all = "camelCase")]`).
- **Design Tokens Only:** Never hardcode random hex colors in components. Reference semantic CSS variables (`var(--bg-canvas)`, `var(--accent-primary)`, etc.) defined in `src/styles/globals.css` per `DESIGN.md`.
- **Bundle Discipline:** Keep `src/pill/` completely independent of heavy Dashboard pages/charts so the overlay stays tiny and fast.
- **Unicode / Banglish Safety:** Normalize dictionary terms and snippet triggers with `.normalize("NFC").trim()` so Bengali Unicode combining characters compare reliably.

### 3.2 Backend (Rust / Tauri v2)
- **Zero Blocking on UI Thread:** Audio capture (`cpal`), HTTP/WebSocket AI calls (`tokio`), SQLite queries (`spawn_blocking`), and clipboard/keystroke paste delays (`spawn_blocking`) MUST NEVER block the Tauri main event loop.
- **Structured Errors:** Return typed, user-actionable `VoisprError` variants (e.g., `MissingApiKey`, `InvalidApiKey`, `NetworkOffline`, `RateLimited`, `MicUnavailable`, `Cancelled`) so the Floating Pill can render precise messages and inline actions (`[Retry]` vs `[Setup]`).
- **Formatting & Linting:** Every PR must pass `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, and `cargo test`.
- **Cross-Platform Gates:** Isolate OS-specific APIs cleanly behind `#[cfg(target_os = "windows")]`, `#[cfg(target_os = "macos")]`, and `#[cfg(target_os = "linux")]` so all four GitHub Actions runners compile without warnings.

---

## 4. Open-Source Hygiene & Security Rules

1. **Zero Committed Secrets:** Never commit API keys, `.env` files, test credentials, signing certificates, local SQLite databases (`*.db`, `*.db-wal`, `*.db-shm`), or recorded audio files (`*.wav`, `*.pcm`).
2. **Mandatory `.gitignore` Entries:** Must exclude `node_modules/`, `dist/`, `src-tauri/target/`, `.env*`, `*.db`, `*.wav`, `.DS_Store`, `Thumbs.db`.
3. **Keychain-Only Storage:** BYOK API keys (`groq`, `gemini`, `soniox`) MUST live exclusively in OS secure storage via `keyring` (`service = "app.voispr.desktop"`). Never persist keys in SQLite, JSON config, or browser `localStorage`. Never send raw keys back to the webview.
4. **Zero Telemetry:** Voispr sends **zero** analytics, crash telemetry, or user text to any developer-owned server. The ONLY outbound network traffic is directly between the user's machine and their chosen BYOK AI provider(s) (plus optional user-initiated GitHub Releases update checks).
5. **Privacy-Safe Logging:** In release builds, NEVER log API keys, raw audio bytes, or private user transcripts to console or log files.
6. **MIT License & Attribution:** Maintain an accurate `LICENSE` (MIT) and a clear `README.md` documenting BYOK setup, Banglish mode, keyboard permissions (macOS Accessibility/Microphone), and unsigned installer instructions.

---

## 5. Strict Engineering Guardrails (Non-Negotiable)

An AI agent or developer MUST reject or fix any change that violates these six invariants:

| # | Guardrail | Verification Requirement |
| :--- | :--- | :--- |
| **G1** | **Never Steal Focus on Floating Pill** | `pill` window MUST have `focusable(false)` & `focused(false)`. Never call `.set_focus()` on `pill`. Clicking Cancel/Stop/Language on the pill must keep keyboard focus inside the user's target editor (VS Code, Chrome, Slack, Word). |
| **G2** | **Preserve User Clipboard** | Auto-paste MUST snapshot existing clipboard text *or* image before writing the transcript, wait for the target app to process paste (`~150 ms`), and restore the original clipboard afterward. Never drop the user's copied content. |
| **G3** | **Prevent Modifier Key Collisions** | Before simulating `Ctrl+V` / `Cmd+V`, ensure stray PTT modifier keys (`Win`/`Meta`, `Alt`, `Shift`) are released so Windows never pops open `Win+V` Clipboard History instead of pasting. |
| **G4** | **Graceful Offline & Error Recovery** | If the network drops, API returns 401/429/5xx, or timeout occurs: save the recorded WAV locally, create a `failed`/`offline_queued` History item, surface a clear Pill alert with `[Retry]` or `[Setup]`, and never crash or hang in `Processing` state. |
| **G5** | **Keep Memory & CPU Low** | Target `< 75 MB` idle RAM. Close `cpal` mic streams immediately when returning to `Idle` (never leave the mic open in Idle). Stop `requestAnimationFrame` waveform loops when the pill is not `Listening`. |
| **G6** | **Green Cloud CI & Tag Parity** | Never instruct the user to locally compile/export release installers. Keep `.github/workflows/ci.yml` and `.github/workflows/release.yml` green across Windows, macOS, and Linux, and keep SemVer identical across `package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json`. |

---

## 6. Phased Implementation Roadmap

Build Voispr incrementally. Do not skip ahead until the current phase's exit criteria are verified.

### Phase 1: Tauri v2 Scaffold, Cloud CI & Core Dictation Pipeline
**Goal:** Working end-to-end headless dictation loop + green GitHub Actions pipeline.
- [ ] Initialize Tauri v2 project (`React + TypeScript + Tailwind CSS + Rust`) with dual Vite entrypoints (`index.html`, `pill.html`).
- [ ] Add `LICENSE` (MIT), `.gitignore`, `.github/workflows/ci.yml`, and `.github/workflows/release.yml` (`tauri-apps/tauri-action@v0`). Verify CI runs cleanly on push.
- [ ] Implement Rust `secrets.rs` (`keyring`) and `db/` (`rusqlite` + FTS5 schema & migrations).
- [ ] Implement `hotkey/` (Push-to-Talk press/release + Hands-Free toggle + `< 350 ms` short-tap guard + `Esc` cancel).
- [ ] Implement `audio/` (`cpal` 16 kHz mono capture, edge silence trimming, WAV encoder, 33 ms RMS event emitter).
- [ ] Implement `ai/` providers:
  - Groq `whisper-large-v3-turbo` STT + Groq Llama cleanup.
  - Google Gemini `gemini-2.5-flash` (both 2-step cleanup with `thinkingBudget: 0` and 1-step direct audio mode).
  - Soniox WebSocket real-time `stt-rt-v5` (`bn` + `en` streaming).
  - Master Banglish prompt builder (`ai/prompt.rs`) + deterministic Snippet fast-path.
- [ ] Implement `paste/` (`arboard` text/image snapshot & restore + `enigo` modifier-safe `Ctrl+V`/`Cmd+V` + `active_app.rs`).
- **Exit Criteria:** Holding the global hotkey in Notepad/VS Code records audio, transcribes mixed Banglish accurately in `< 2s`, auto-pastes without losing prior clipboard contents, and `ci.yml` is green.

### Phase 2: Floating Dictation Pill UI, Live Waveform & System Tray
**Goal:** Wispr-Flow-grade ambient desktop presence with zero focus stealing.
- [ ] Configure `pill` window (`transparent`, `always_on_top`, `skip_taskbar`, `focusable(false)`, bottom-center DPI-aware anchoring, dynamic click-through bounds).
- [ ] Build `src/pill/PillApp.tsx` implementing all 7 visual states from `DESIGN.md` (*Idle, Hover, Listening PTT, Listening Hands-Free, Processing, Pasted, Error/Offline*) with spring morph transitions.
- [ ] Build `src/pill/Waveform.tsx` (9-bar organic 60fps audio visualizer driven by 33 ms Rust RMS events; stops RAF loop when idle).
- [ ] Add pill controls: Cancel (`✕`), Stop & Paste (`■`), Language mode quick-cycle (`BN+EN` / `EN` / `BN`), Retry/Setup error actions, and subtle toggleable sound cues.
- [ ] Implement native System Tray (`TrayIconBuilder`) with dynamic state icons, `Paste Last`, quick mode switcher, pill visibility toggles, and hide-to-tray behavior on main window close.
- **Exit Criteria:** Dictating into VS Code, Slack, and Chrome never steals window focus; waveform responds smoothly at 60fps; tray menu controls every core action; idle RAM stays `< 75 MB`.

### Phase 3: Full Desktop Dashboard (Home, History, Dictionary, Snippets, Style, Settings)
**Goal:** Complete editorial Light/Dark/System dashboard for personalization and BYOK management.
- [ ] Implement Light/Dark/System theme engine & bundled font stack (including `Noto Sans Bengali`) matching `DESIGN.md`.
- [ ] Build **Home** page: First-run BYOK onboarding checklist, Weekly Words / Avg WPM / Time Saved / Streak cards, active pipeline latency summary, recent dictations list.
- [ ] Build **History** page: FTS5 Bangla+English search, app/mode filters, expandable raw vs cleaned view, inline WAV audio playback, Copy, Retry (including offline recovery), Delete, and 14-day audio retention sweeper.
- [ ] Build **Dictionary** page: Add standalone terms & Banglish phonetic overrides (`"ভয়েসপার" → "Voispr"`), starter pack loader, search/sort.
- [ ] Build **Snippets** page: Trigger phrase (≤ 60 chars) → multi-line expansion (≤ 4,000 chars), standalone vs inline mode.
- [ ] Build **Style & Modes** page: Default style cards + per-app override rules (`VS Code` → `Technical`, `Slack` → `Casual`, `Gmail` → `Formal`) + formatting toggles.
- [ ] Build **Settings** page: Sub-tabs for General (interactive Hotkey Recorder, autostart, pill placement), Audio (device selector + live mic gain meter), AI Providers (BYOK Keychain inputs + live `Test Connection` latency check), Language (Banglish script rules), and Privacy (retention, JSON export excluding keys, clear data).
- **Exit Criteria:** Every Dashboard tab is functional, persisted in SQLite, themed in Light & Dark modes, and zero raw API keys touch disk or frontend state.

### Phase 4: Polish, Banglish Prompt Evaluation & First Cloud Release (`v0.1.0`)
**Goal:** Production-ready open-source release published automatically via GitHub Actions.
- [ ] Run Banglish + English benchmark suite across Groq, Soniox, and Gemini 2.5 Flash (verifying filler removal, self-corrections, technical English preservation, dictionary overrides, and sub-2s latency).
- [ ] Verify edge cases: multi-monitor DPI scaling, locked screen/sleep wake recovery, disconnected microphone hot-swap, invalid/expired API key recovery, clipboard image preservation.
- [ ] Polish `README.md` (screenshots/GIFs, BYOK provider setup guide, Banglish showcase, download links to GitHub Releases, unsigned SmartScreen/Gatekeeper notes, contributing guide).
- [ ] Sync version `0.1.0` across `package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json`, tag `v0.1.0`, push tag, and verify `.github/workflows/release.yml` builds and attaches Windows (`.exe`/`.msi`), macOS (`aarch64`/`x64` `.dmg`), and Linux (`.AppImage`/`.deb`) installers cleanly to the GitHub Release draft.
- **Exit Criteria:** Public `v0.1.0` GitHub Release live with downloadable cloud-built installers for all platforms and passing CI.
