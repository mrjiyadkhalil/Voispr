# Voispr — Desktop Design System & UX Specification

> **Document Role:** Foundational UI/UX & Visual Design Specification  
> **App:** **Voispr** (Open-Source AI Voice Dictation for Windows, macOS & Linux)  
> **Design Inspiration:** Wispr Flow Desktop App (editorial warmth, ambient minimalism, zero-friction universal writing layer)  
> **Target Runtime:** Tauri v2 (React + TypeScript + Tailwind CSS)

---

## 1. Design Philosophy & Core UX Principles

Voispr is not a traditional audio recorder or a cold, developer-only utility. Drawing directly from the desktop craft of **Wispr Flow**, Voispr acts as an **ambient, universal writing-input layer** across every desktop app (VS Code, Slack, Gmail, Notion, WhatsApp, Chrome, Word):

1. **Purposefully Editorial & Warm:** Avoid generic sterile "AI blue/neon purple" dashboards. Use warm parchment neutrals in Light Mode, rich obsidian/carbon tones in Dark Mode, deep forest-teal accents, and crisp typographic hierarchy.
2. **Ambient Presence, Zero Interruption:** The Floating Dictation Pill sits discreetly at the bottom-center of the screen. It **never steals OS window focus**, never obscures the user's cursor, and only expands when spoken to or hovered.
3. **Voice-in-Motion Feedback:** Every phase of the dictation loop—*Resting → Listening → Processing → Pasted*—communicates state organically through spring-physics morphing and live 60fps audio waveform bars, minimizing perceived latency.
4. **First-Class Banglish (Bengali + English) Clarity:** Typography, badges, history transcripts, and dictionary editors must render mixed Unicode Bangla script (`বাংলা`) alongside Latin English text (`React`, `API`, `deadline`) at optically balanced x-heights and line-heights without cramped diacritics (`মাত্রা` / `কার`).
5. **Radical Local-First & BYOK Transparency:** Because users supply their own API keys (Groq, Gemini, Soniox), provider status, active latency, and audio retention controls are always legible and one click away—never hidden behind paywall upsells.

---

## 2. Visual Design System & Tokens

### 2.1 Color System (Light, Dark & Floating Pill Surfaces)

Voispr supports **Light**, **Dark**, and **System** themes for the main Dashboard. The **Floating Pill** defaults to a high-contrast dark obsidian glass surface in both OS themes so it remains effortlessly legible over bright documents *and* dark IDEs (with an optional "Match System Theme" toggle in Settings).

#### Light Mode Tokens (Warm Editorial Canvas)
| Token | CSS Variable | Hex / Value | Usage |
| :--- | :--- | :--- | :--- |
| Canvas Base | `--bg-canvas` | `#F8F7F3` | Main dashboard viewport background (warm off-white parchment) |
| Sidebar Surface | `--bg-sidebar` | `#F1EFE9` | Left navigation sidebar background |
| Elevated Card | `--bg-surface` | `#FFFFFF` | Stat cards, transcript cards, settings panels |
| Surface Hover | `--bg-surface-hover` | `#F4F2EC` | Hover states on list rows & nav items |
| Active Nav Pill | `--bg-nav-active` | `#E7E4DC` | Active sidebar item fill |
| Border Subtle | `--border-subtle` | `#E6E3DA` | Card outlines, dividers, sidebar seam |
| Border Strong | `--border-strong` | `#D1CDC2` | Input borders, focused rings |
| Text Primary | `--text-primary` | `#18181B` | Headings, primary transcript body, key metrics |
| Text Secondary | `--text-secondary` | `#57534E` | Metadata, descriptions, timestamps |
| Text Muted | `--text-muted` | `#8C877E` | Placeholders, disabled labels, hotkey hints |
| Brand Accent | `--accent-primary` | `#0F5C52` | Primary CTAs, active toggles, Brand mark (deep forest teal) |
| Accent Hover | `--accent-hover` | `#0A463E` | Primary button hover |
| Accent Soft | `--accent-soft` | `#E4F1EE` | Selected chips, active badges, subtle highlights |
| Highlight Tint | `--accent-lavender` | `#EFE6FA` | AI-learned / Banglish smart-format badge background |
| Highlight Text | `--accent-lavender-fg` | `#5B21B6` | Text inside AI-learned / Banglish badges |

#### Dark Mode Tokens (Carbon & Obsidian)
| Token | CSS Variable | Hex / Value | Usage |
| :--- | :--- | :--- | :--- |
| Canvas Base | `--bg-canvas` | `#111113` | Main dashboard background |
| Sidebar Surface | `--bg-sidebar` | `#161619` | Left navigation sidebar |
| Elevated Card | `--bg-surface` | `#1C1C20` | Stat cards, transcript cards, settings panels |
| Surface Hover | `--bg-surface-hover` | `#242429` | Row & interactive hover states |
| Active Nav Pill | `--bg-nav-active` | `#28282F` | Active sidebar item fill |
| Border Subtle | `--border-subtle` | `#27272E` | Card outlines & dividers |
| Border Strong | `--border-strong` | `#3B3B45` | Input borders & interactive strokes |
| Text Primary | `--text-primary` | `#F4F4F0` | Warm off-white primary copy |
| Text Secondary | `--text-secondary` | `#A1A1AA` | Metadata & secondary labels |
| Text Muted | `--text-muted` | `#71717A` | Placeholders & subtle hints |
| Brand Accent | `--accent-primary` | `#2DD4BF` | Primary interactive accent (luminous seafoam teal) |
| Accent Hover | `--accent-hover` | `#14B8A6` | Hover state |
| Accent Soft | `--accent-soft` | `rgba(45, 212, 191, 0.14)` | Active badges, soft fills |
| Highlight Tint | `--accent-lavender` | `rgba(196, 181, 253, 0.14)` | AI-learned / Banglish badge fill |
| Highlight Text | `--accent-lavender-fg` | `#DDD6FE` | AI-learned / Banglish badge text |

#### Semantic & Status Tokens
| State | Light Mode | Dark Mode | Usage |
| :--- | :--- | :--- | :--- |
| Listening / Active Mic | `#EF4444` (dot) / `#F4F4F0` (bars) | `#F87171` (dot) / `#FFFFFF` (bars) | Active recording pulse & waveform |
| Hands-Free Lock | `#14B8A6` | `#2DD4BF` | Locked hands-free badge / ring |
| Processing / Polishing | `#A78BFA` | `#C4B5FD` | Shimmering AI cleanup indicator |
| Success / Pasted | `#10B981` | `#34D399` | Pasted confirmation check & glow |
| Warning / Offline | `#D97706` | `#FBBF24` | Offline saved audio, slow latency |
| Error / Destructive | `#DC2626` | `#F87171` | Failed API key, mic denied, delete |

#### Floating Pill Surface Tokens (Glassmorphism)
| Property | Value |
| :--- | :--- |
| Background | `rgba(18, 18, 21, 0.88)` (Dark Obsidian Glass) |
| Backdrop Blur | `backdrop-filter: blur(18px) saturate(160%)` |
| Rim Border | `1px solid rgba(255, 255, 255, 0.13)` |
| Inner Specular Highlight | `inset 0 1px 0 rgba(255, 255, 255, 0.10)` |
| Elevation Shadow | `0 10px 30px -6px rgba(0, 0, 0, 0.45), 0 2px 8px rgba(0, 0, 0, 0.28)` |
| Pill Primary Foreground | `#FAF9F5` |
| Pill Secondary Foreground | `rgba(250, 249, 245, 0.65)` |
| Pill Interactive Button BG | `rgba(255, 255, 255, 0.10)` (`0.18` on hover) |

---

### 2.2 Typography System

Wispr Flow pairs editorial serif headings with a clean geometric sans-serif for UI. Voispr adopts this pairing and adds **Noto Sans Bengali** as a mandatory bundled/fallback font stack so mixed Banglish text renders crisply on Windows, macOS, and Linux.

| Role | Font Family Stack | Weight | Size / Line-Height | Tracking |
| :--- | :--- | :--- | :--- | :--- |
| Editorial Display (Greetings / Hero Metric) | `'Instrument Serif', 'Newsreader', Georgia, serif` | 400 / 500 | `28px / 34px` | `-0.02em` |
| Page Title | `'Plus Jakarta Sans', 'Inter', 'Noto Sans Bengali', system-ui, sans-serif` | 600 | `22px / 28px` | `-0.015em` |
| Section Heading | `'Plus Jakarta Sans', 'Inter', 'Noto Sans Bengali', system-ui, sans-serif` | 600 | `15px / 22px` | `-0.01em` |
| Body / UI Default | `'Inter', 'Noto Sans Bengali', system-ui, sans-serif` | 400 / 500 | `14px / 21px` | `0em` |
| Transcript Content (Banglish-tuned) | `'Inter', 'Noto Sans Bengali', system-ui, sans-serif` | 400 | `14.5px / 24px` (`1.65` leading) | `0em` |
| Small / Metadata / Badges | `'Inter', 'Noto Sans Bengali', system-ui, sans-serif` | 500 | `12px / 16px` | `0.01em` |
| Monospace (Hotkeys, Timestamps, Models) | `'JetBrains Mono', ui-monospace, monospace` | 500 | `11.5px / 16px` | `0em` |

> **Bangla Rendering Rule:** All transcript containers and dictionary inputs MUST use `line-height: 1.65` minimum and `font-synthesis: none` to prevent Bengali vowel signs (`ি`, `ী`, `ু`, `ূ`, `ৃ`, `ে`, `ৈ`) and conjuncts (`যুক্তবর্ণ`) from clipping vertically.

---

### 2.3 Spacing, Layout Grid & Border Radii

- **Base Spacing Unit:** `4px` scale (`4, 8, 12, 16, 20, 24, 32, 40`).
- **Dashboard Window Size:** Default `1040px × 700px`; Minimum `860px × 580px`.
- **Sidebar Width:** `224px` fixed (collapsible to `64px` icon rail below `920px` width).
- **Content Max Width:** `820px` centered inside main scroll area with `28px 32px` padding.
- **Border Radii:**
  - Floating Pill: `9999px` (true capsule).
  - Stat / Transcript Cards: `14px`.
  - Modals & Popovers: `16px`.
  - Inputs & Buttons: `10px`.
  - Badges / Hotkey Kbd Caps: `6px`.

---

### 2.4 Motion & Audio Waveform Specification

- **Pill Morph Spring:** `cubic-bezier(0.22, 1, 0.36, 1)` over `200ms` (width, height, opacity). Never sluggish (>280ms) or bouncy enough to jitter text.
- **Waveform Visualizer (Listening State):**
  - **9 vertical rounded bars** (`width: 3px`, `gap: 3px`, `border-radius: 9999px`).
  - **Height Range:** `4px` (ambient silence floor) to `22px` (peak vocal amplitude).
  - **Envelope Shaping:** Symmetric bell-curve weighting across the 9 bars (`[0.35, 0.55, 0.78, 0.92, 1.0, 0.92, 0.78, 0.55, 0.35]`) with slight per-bar phase offset (`15–40ms`) so speech produces a fluid, organic liquid-wave motion rather than uniform jumping sticks.
  - **Update Rate:** Driven by Rust `cpal` RMS energy events emitted every `33ms` (~30Hz), interpolated smoothly at `60fps` via `requestAnimationFrame` + exponential decay (`current += (target - current) * 0.35`).
- **Processing Animation:** Smooth 3-dot wave or sliding luminous gradient sweep across the 9 collapsed micro-bars (`6px` height, `1.1s ease-in-out infinite`).
- **Reduced Motion:** Respect `prefers-reduced-motion: reduce` by replacing morphing springs with `120ms` cross-fades and replacing waveform motion with a steady opacity-pulsing mic indicator.

---

## 3. Floating Dictation Pill (Overlay Bar) Specification

### 3.1 Window Behavior & Placement

- **Default Position:** Bottom-center of the active monitor's work area, anchored `18px` above the Windows Taskbar / macOS Dock (`work_area.bottom - pill_window_height - 18px`).
- **Multi-Monitor Awareness:** Spawns/repositions on whichever monitor currently hosts the user's focused window (or primary monitor if undetectable).
- **Docking & Dragging:** Users can drag the pill (in Hover state) to snap to **Bottom-Center** (default), **Top-Center**, **Bottom-Left**, or **Bottom-Right**, or temporarily hide it for 1 hour via right-click context menu.
- **OS Window Size Strategy:** The transparent overlay Tauri window maintains a fixed canvas of `320px × 64px` (centered at bottom-center) so the inner pill can spring-expand smoothly inside it without triggering OS window-resize flicker. All empty pixels outside the pill capsule are click-through (`setIgnoreCursorEvents(true)` when idle/unhovered; `false` only while pointer intersects the pill bounding box or active controls).

### 3.2 Complete Visual State Machine (ASCII Wireframes)

#### State 1: Idle / Resting (Default Ambient Capsule)
Minimalist, ultra-low-profile resting bar (`56px × 8px`, 55% opacity) — virtually invisible until needed. Optionally set to **Hidden when idle** (`0%` opacity) in Settings.
```text
                        ╭──────────╮
                        ╰──────────╯
                       (56px × 8px, subtle dark rim)
```

#### State 2: Hover (Cursor over Resting Pill)
Expands smoothly (`196px × 34px`) without stealing focus. Clicking starts Hands-Free; clicking the language badge cycles active mode (`BN+EN` → `EN` → `BN`).
```text
          ╭────────────────────────────────────────────╮
          │  🎙  Hold Ctrl+Win · Click    [ BN+EN ▾ ]  │
          ╰────────────────────────────────────────────╯
          Tooltip above pill (optional on first run):
          "Click to dictate hands-free · Right-click for options"
```

#### State 3: Listening — Push-to-Talk (Holding Hotkey)
Compact, zero-clutter active capture (`144px × 38px`). Pure live waveform + subtle recording dot + active language tag. Releases on key-up to process.
```text
               ╭──────────────────────────────────╮
               │  ●   ╷ ╻ │ ┃ █ ┃ │ ╻ ╷   BN+EN   │
               ╰──────────────────────────────────╯
                 red    9-bar live audio    mode
                 dot    waveform (60fps)    tag
```

#### State 4: Listening — Hands-Free Locked
Expanded pill (`224px × 40px`) when triggered via Hands-Free shortcut (`Ctrl+Win+Space` / `Fn+Space`) or pill click. Exposes explicit **Cancel (`✕`)** and **Stop & Paste (`■`)** controls plus elapsed timer.
```text
       ╭────────────────────────────────────────────────────╮
       │  ( ✕ )   ╷ ╻ │ ┃ █ ┃ │ ╻ ╷   0:14   BN+EN   [ ■ ]  │
       ╰────────────────────────────────────────────────────╯
         Cancel     Live Waveform    Timer   Mode   Stop &
         (Esc)                                      Paste
```

#### State 5: Processing / Polishing
Audio capture has stopped; STT + LLM cleanup is in flight (`156px × 38px`). Smooth lavender-tinted shimmer dots signal active formatting. Clicking `✕` cancels the in-flight request.
```text
              ╭────────────────────────────────────╮
              │  ✦   •  •  •   Polishing…    ( ✕ ) │
              ╰────────────────────────────────────╯
               shimmering wave animation     abort
```

#### State 6: Success / Pasted (Ephemeral `550ms` Flash)
Brief celebratory confirmation (`126px × 36px`) with emerald check before collapsing cleanly back to **Idle**.
```text
                 ╭──────────────────────────────╮
                 │   ✓   Pasted · 1.1s          │
                 ╰──────────────────────────────╯
                  emerald check + subtle glow
```

#### State 7: Error / Offline / Short-Tap Guard
Amber (warning/offline) or Rose (API/mic error) capsule (`256px × 40px`). Auto-dismisses after `4.0s` (paused while hovered).
```text
     ╭────────────────────────────────────────────────────────╮
     │  ⚠  Offline — audio saved locally       [Retry]  ( ✕ ) │
     ╰────────────────────────────────────────────────────────╯

     ╭────────────────────────────────────────────────────────╮
     │  !  Invalid Groq API key                [Setup]  ( ✕ ) │
     ╰────────────────────────────────────────────────────────╯
```

### 3.3 Micro-Interactions & Non-Intrusive Focus Rules

1. **Zero Focus Stealing:** The `pill` window is created with `focusable(false)` and `focused(false)`. Hovering, showing, morphing, or clicking buttons on the pill MUST NEVER activate the Voispr window or move OS keyboard focus away from the user's active text editor.
2. **Accidental Tap Guard (`< 350ms`):** If a user taps and releases the Push-to-Talk hotkey in under `350ms` (or double-taps Hands-Free within `500ms`), Voispr silently cancels without calling any API, plays a soft muted tick (if sound cues are on), and returns to Idle.
3. **Audio Feedback Cues (Optional, Subtle):** Tiny (< 60ms) synthesized/bundled soft wooden/glass tones on *Start Listen* (rising warm click), *Stop* (soft settling click), and *Cancel* (low muted thud). Toggleable in Settings.
4. **Hover-to-Pause Dismiss:** Hovering over an Error or Success pill pauses its auto-hide timer so the user can click **Retry** or **Setup** calmly.
5. **Quick Language Cycle:** Clicking the `BN+EN` badge on the Hover or Hands-Free pill immediately cycles between **Banglish (`BN+EN`)**, **English (`EN`)**, and **Pure Bangla (`BN`)** without opening the Dashboard.

---

## 4. Main Desktop Dashboard Wireframes

### 4.1 Persistent Application Shell

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ ● ● ●   Voispr                                                    ─  □  ×   │
├──────────────────────┬───────────────────────────────────────────────────────┤
│                      │                                                       │
│  [◉] Voispr          │                                                       │
│                      │                                                       │
│  ┌────────────────┐  │                                                       │
│  │ ⌂  Home        │  │                                                       │
│  └────────────────┘  │                                                       │
│    ◷  History        │                  < ACTIVE VIEW >                      │
│    Aa Dictionary     │               (Max-width 820px centered,              │
│    ✂  Snippets       │                 vertical scroll area)                 │
│    ✦  Style & Modes  │                                                       │
│    ⚙  Settings       │                                                       │
│                      │                                                       │
│                      │                                                       │
│  ──────────────────  │                                                       │
│  ● Groq + Gemini     │                                                       │
│    BN+EN · Ready     │                                                       │
│  v0.1.0 · MIT OSS    │                                                       │
└──────────────────────┴───────────────────────────────────────────────────────┘
```

- **Sidebar Footer Status Widget:** Live connection pill showing active pipeline (`Groq + Gemini`, `Soniox + Gemini`, or `Gemini Audio`), active language mode, and a green dot (or amber `"Add API Key →"` link during first-run setup).

---

### 4.2 Tab 1: Home (Overview & Insights)

Inspired by Wispr Flow's clean stats-first home hub, giving immediate gratification around speed, time saved, and recent dictations.

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  Good afternoon                                        [ Mode: BN+EN ▾ ]   │
│  Hold Ctrl+Win anywhere to dictate, or press Ctrl+Win+Space for hands-free │
│                                                                            │
│  ┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐ ┌───────────┐ │
│  │ WORDS THIS WEEK │ │ AVG SPEED       │ │ TIME SAVED      │ │ STREAK    │ │
│  │ 14,820          │ │ 134 WPM         │ │ 3h 42m          │ │ 12 days   │ │
│  │ +1,420 today    │ │ 3.0x typing avg │ │ vs 45 WPM base  │ │ ●●●●●●○   │ │
│  └─────────────────┘ └─────────────────┘ └─────────────────┘ └───────────┘ │
│                                                                            │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │  Quick Dictation Check & Pipeline Status                 [Test Mic]  │  │
│  │  STT: Groq whisper-large-v3-turbo  →  LLM: Gemini 2.5 Flash          │  │
│  │  Avg end-to-end latency: 1.12s · 42 dictionary terms · 9 snippets    │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│                                                                            │
│  RECENT ACTIVITY                                             View all →    │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ 2:18 PM · Slack · BN+EN · 1.0s                          [Copy] [⋯]  │  │
│  │ "আজকে release build টা GitHub Actions এ push করে দিয়েছি, একটু চেক      │  │
│  │  করে জানাও কোন issue পাও কিনা।"                                       │  │
│  ├──────────────────────────────────────────────────────────────────────┤  │
│  │ 1:54 PM · VS Code · EN · 0.9s                           [Copy] [⋯]  │  │
│  │ "Refactor the clipboard restore guard so non-text image buffers are  │  │
│  │  never overwritten during auto-paste."                               │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────┘
```

- **First-Run Onboarding Banner:** When no BYOK API key is configured yet, the top of Home displays a warm, 3-step setup checklist card: *(1) Connect API Key (Groq / Gemini / Soniox) → (2) Test Microphone → (3) Try Your First Dictation*. Once completed, the banner collapses cleanly.

---

### 4.3 Tab 2: History (Chronological Transcript Feed)

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  History                                                 [Export] [Clear]  │
│  ┌──────────────────────────────────────────────┐  [App: All ▾] [Mode ▾]   │
│  │ 🔍 Search transcripts (Bangla or English)…   │                          │
│  └──────────────────────────────────────────────┘                          │
│                                                                            │
│  TODAY — Dec 29                                                            │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ 2:18 PM   [Slack]  [BN+EN]  [1.04s]  [24 words]                      │  │
│  │                                                                      │  │
│  │ আজকে release build টা GitHub Actions এ push করে দিয়েছি, একটু চেক       │  │
│  │ করে জানাও কোন issue পাও কিনা।                                          │  │
│  │                                                                      │  │
│  │ ▸ Show raw STT transcript                                            │  │
│  │ ──────────────────────────────────────────────────────────────────── │  │
│  │ [▶ 0:06 Audio]      [📋 Copy]  [↻ Retry]  [+ Dict Word]  [🗑 Delete] │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│                                                                            │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ 1:40 PM   [Gmail]  [EN]  [⚠ Failed — Offline]                        │  │
│  │ Audio saved locally (0:11). Click Retry once you are back online.    │  │
│  │ ──────────────────────────────────────────────────────────────────── │  │
│  │ [▶ 0:11 Audio]                         [↻ Retry Now]     [🗑 Delete] │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────┘
```

- **Key Capabilities:**
  - Full-text search across both Bengali Unicode and English terms (SQLite FTS5).
  - Expandable `"Show raw STT transcript"` accordion so users can inspect what the AI cleaned up (filler words removed, Banglish script fixed).
  - Inline audio playback (`▶ 0:06 Audio`) for entries within the local audio retention window (default 14 days).
  - One-click **Retry** re-runs the saved WAV through the current STT + LLM pipeline (ideal after network drops or after adding a new Dictionary word).

---

### 4.4 Tab 3: Dictionary (Custom Vocabulary & Banglish Overrides)

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  Dictionary                                                 [+ Add Word]   │
│  Teach Voispr names, acronyms, and exact English spellings for Banglish.   │
│                                                                            │
│  ┌─────────────────────────────────────────┐  [Sort: Newest ▾] [Filter ▾]  │
│  │ 🔍 Search 42 custom words…              │                               │
│  └─────────────────────────────────────────┘                               │
│                                                                            │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ Quick Add: [ Spoken / Misheard (optional) ] → [ Exact Spelling ] [+] │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│                                                                            │
│  TERM / MAPPING                                     SOURCE        ACTIONS  │
│  ────────────────────────────────────────────────────────────────────────  │
│  Voispr             ← "ভয়েসপার", "whisper"         Manual       [✎] [🗑] │
│  Tauri v2           ← "টরি ভার্সন টু"               Manual       [✎] [🗑] │
│  Next.js            ← "নেক্সট জেএস"                 Manual       [✎] [🗑] │
│  Tanvir Rahman                                      ✦ Learned    [✎] [🗑] │
│  Soniox                                             Manual       [✎] [🗑] │
└────────────────────────────────────────────────────────────────────────────┘
```

- **Two Entry Types:**
  1. **Standalone Term** (e.g., `Tanvir Rahman`, `PostgreSQL`) — injected into STT prompt hints and LLM system vocabulary.
  2. **Phonetic / Script Override** (e.g., `ভয়েসপার → Voispr`, `টরি → Tauri`) — explicitly forces English script or exact casing whenever a spoken Banglish term is frequently transliterated into Bangla by Whisper.
- **Character Cap:** Up to 60 characters per term; clean empty-state starter pack option (`"Load Tech / Dev Banglish Starter Pack"` with common terms like GitHub, API, deploy, commit, PR, frontend, backend).

---

### 4.5 Tab 4: Snippets (Voice Shortcuts)

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  Snippets                                                [+ New Snippet]   │
│  Say a short trigger phrase to instantly insert full templates or links.   │
│                                                                            │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ 🔍 Search snippets…                                                  │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│                                                                            │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ 🎙 "my github repo"                                       [✎]  [🗑]  │  │
│  │ → https://github.com/voispr/voispr                                   │  │
│  ├──────────────────────────────────────────────────────────────────────┤  │
│  │ 🎙 "meeting link"                                         [✎]  [🗑]  │  │
│  │ → Let's jump on a quick call here: https://meet.google.com/xxx-xxxx  │  │
│  ├──────────────────────────────────────────────────────────────────────┤  │
│  │ 🎙 "bangla sign off"                                      [✎]  [🗑]  │  │
│  │ → ধন্যবাদ, কোন আপডেট থাকলে জানাবেন।                                    │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────┘
```

- **Add/Edit Modal:** Spoken Trigger input (max 60 chars, case-insensitive, supports English or Bangla triggers) + Multi-line Expansion textarea (max 4,000 chars, preserves line breaks & markdown formatting) + toggle for `"Exact standalone trigger only"` vs `"Expand inline inside sentences"`.

---

### 4.6 Tab 5: Style & Modes (Tone & Context Adaptation)

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  Style & Modes                                                             │
│  Control how Voispr formats punctuation, tone, and Banglish per app.       │
│                                                                            │
│  DEFAULT DICTATION STYLE                                                   │
│  ┌────────────────┐ ┌────────────────┐ ┌────────────────┐ ┌──────────────┐ │
│  │ ● Clean Auto   │ │   Formal       │ │   Casual Chat  │ │  Technical   │ │
│  │ Natural prose, │ │ Full grammar,  │ │ Lowercase ok,  │ │ Preserves    │ │
│  │ crisp bullets  │ │ polished tone  │ │ concise msgs   │ │ code & CLI   │ │
│  └────────────────┘ └────────────────┘ └────────────────┘ └──────────────┘ │
│                                                                            │
│  APP-SPECIFIC OVERRIDES                                     [+ Add App]    │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │  VS Code / Cursor / Terminal     →  Technical (English Terms Strict) │  │
│  │  Slack / Discord / WhatsApp      →  Casual Chat (Natural Banglish)   │  │
│  │  Gmail / Outlook / Notion        →  Formal (Polished Punctuation)    │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│                                                                            │
│  FORMATTING INTELLIGENCE                                                   │
│  [✓] Remove filler words ("um", "uh", "মানে", "ইয়ে", "আসলে" when filler)  │
│  [✓] Auto self-correction ("Tuesday, no wait, Thursday" → "Thursday")      │
│  [✓] Smart numbered & bulleted lists ("first..., second..." → - / 1.)      │
└────────────────────────────────────────────────────────────────────────────┘
```

---

### 4.7 Tab 6: Settings (Organized Sub-Tabs)

Settings uses a clean top segmented bar inside the view: **`General`** | **`Audio`** | **`AI Providers (BYOK)`** | **`Language`** | **`Privacy`**

```text
┌────────────────────────────────────────────────────────────────────────────┐
│  Settings                                                                  │
│  [ General ]  [ Audio ]  [● AI Providers (BYOK) ]  [ Language ]  [Privacy] │
│                                                                            │
│  PIPELINE ARCHITECTURE                                                     │
│  (●) 2-Step Fast Pipeline (STT → Cleanup LLM)   [Recommended · ~0.9–1.5s]  │
│  ( ) 1-Step Direct Audio (Gemini 2.5 Flash)     [Best Banglish · ~1.3–2s]  │
│                                                                            │
│  SPEECH-TO-TEXT (STT) PROVIDER                                             │
│  Provider: [ Groq (Ultra-Fast Whisper)        ▾ ]                          │
│            (Options: Groq | Soniox Real-Time | Gemini 2.5 Flash)           │
│  Model:    [ whisper-large-v3-turbo           ▾ ]                          │
│  API Key:  [ •••••••••••••••••••••••x9Kq        ] [👁] [Test ✓ 240ms]      │
│            🔒 Stored securely in Windows Credential Manager                │
│                                                                            │
│  CLEANUP & FORMATTING LLM                                                  │
│  Provider: [ Google Gemini                    ▾ ]                          │
│            (Options: Google Gemini | Groq Llama | None — Raw STT)          │
│  Model:    [ gemini-2.5-flash                 ▾ ]                          │
│  API Key:  [ •••••••••••••••••••••••K2mP        ] [👁] [Test ✓ 410ms]      │
│            🔒 Stored securely in Windows Credential Manager                │
└────────────────────────────────────────────────────────────────────────────┘
```

#### Summary of All Settings Sub-Tabs
1. **General:**
   - **Push-to-Talk Hotkey:** Interactive key recorder (Default: `Ctrl + Win` on Windows, `Right Option` on macOS, `Ctrl + Shift + Space` on Linux).
   - **Hands-Free Toggle Hotkey:** Interactive key recorder (Default: `Ctrl + Win + Space` on Windows, `Option + Space` on macOS).
   - **Paste Last Transcript Shortcut:** Default `Alt + Shift + V` (`Ctrl + Cmd + V` macOS).
   - **Auto-Paste Behavior:** Toggle auto-paste vs clipboard-only; Toggle `"Restore previous clipboard after paste"` (ON by default).
   - **Floating Pill:** Visibility (`Always show resting pill` / `Show only while active` / `Hidden`), Dock position (`Bottom-Center`, `Top-Center`, `Bottom-Right`, `Bottom-Left`), Theme (`Always Obsidian Glass` / `Match App Theme`).
   - **App Behavior:** Theme (`System` / `Light` / `Dark`), Launch Voispr at OS startup, Minimize to System Tray on close.
2. **Audio:**
   - Microphone selector dropdown (`System Default` + enumerated `cpal` devices) with a live real-time **Input Level Bar** so users can verify mic gain instantly.
   - Interaction sound effects toggle + volume slider.
   - Silence trimming toggle (strips leading/trailing dead air before API upload).
3. **AI Providers (BYOK):**
   - Pipeline selector (2-Step Fast vs 1-Step Multimodal Audio).
   - Independent STT provider (Groq / Soniox / Gemini) and Cleanup LLM provider (Gemini / Groq / Disabled) + model selectors + OS-keychain API key fields + live `Test Connection` button displaying round-trip ping.
4. **Language:**
   - Primary dictation mode (`Banglish (BN + EN)` / `English Only` / `Pure Bangla` / `Auto-Detect`).
   - Banglish Script Rule toggle: `"Keep spoken English words & technical terms in English script"` (ON by default).
   - Bangla punctuation preference (`।` Dari vs `.` Period for Bangla sentences).
5. **Privacy:**
   - Local audio retention selector (`Never save audio` / `24 hours` / `7 days` / `14 days` [default] / `30 days`).
   - Local database location with `Open Folder` button.
   - `Export Data (JSON)` (History + Dictionary + Snippets — **never** exports API keys) and `Delete All History & Audio`.

---

### 4.8 System Tray / Menu Bar Specification

Right-clicking the Windows System Tray icon (or clicking the macOS Menu Bar icon) opens a crisp native OS menu:

```text
┌─────────────────────────────────────────────┐
│  ● Voispr — Ready (Groq + Gemini)           │  (disabled status header)
├─────────────────────────────────────────────┤
│  🎙  Start Hands-Free Dictation             │
│  📋  Paste Last: "আজকে release build টা..."  │  Alt+Shift+V
├─────────────────────────────────────────────┤
│  🌐  Mode: Banglish (BN+EN)              ▸  │  → Banglish (BN+EN) ✓
│                                             │    English Only
│                                             │    Pure Bangla
│  💊  Floating Pill                       ▸  │  → Show Resting Pill ✓
│                                             │    Show Only When Active
│                                             │    Hide for 1 Hour
│  🎤  Microphone                          ▸  │  → System Default ✓ / Devices…
├─────────────────────────────────────────────┤
│  ⌂   Open Dashboard                         │
│  ⚙   Settings…                              │
│  ↻   Check for Updates (GitHub Releases)    │
├─────────────────────────────────────────────┤
│  ✕   Quit Voispr                            │
└─────────────────────────────────────────────┘
```

#### Dynamic Tray Icon States
- **Idle:** Minimal monochrome Voispr wave-glyph (adapts automatically to Windows/macOS light/dark taskbar).
- **Listening:** Accent teal/coral active badge dot on icon.
- **Processing:** Subtle pulsing/tinted state.
- **Error / Missing Key:** Small amber warning indicator dot.

---

## 5. Accessibility & Cross-Platform Visual Polish

- **Keyboard Navigation:** Full `Tab` / `Shift+Tab` focus rings (`2px solid var(--accent-primary)`, `2px` offset) across all Dashboard screens; `Esc` closes modals or cancels active dictation.
- **High-DPI Scaling:** All icons use crisp SVG (`lucide-react`, `1.75px` stroke); pill positioning calculates logical vs physical pixels via Tauri's `scale_factor()` so bottom-center anchoring is pixel-accurate on 100%, 125%, 150%, and 200% DPI monitors.
- **Contrast Compliance:** All Dashboard text meets WCAG AA (`≥ 4.5:1` for body text, `≥ 3:1` for large metrics & UI borders) in both Light and Dark themes.
