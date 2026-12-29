# Voispr

**Open-source, lightweight AI desktop voice dictation** built with **Tauri v2** (React + TypeScript + Tailwind CSS + Rust) — inspired by the desktop craft of Wispr Flow, engineered for **BYOK (Bring Your Own API Key)** privacy and **first-class Bengali + English code-switching (Banglish)**.

---

## Why Voispr?

- **Tiny Native Footprint:** Built on Tauri v2 + native OS WebView (strictly no Electron), targeting `< 75 MB` idle RAM instead of ~800 MB.
- **Zero-Focus-Steal Floating Pill:** Always-on-top, bottom-center obsidian glass capsule with 60fps 9-bar live audio waveform, hover quick-controls, and `WS_EX_NOACTIVATE` / non-activating overlay behavior so your cursor never leaves VS Code, Slack, Gmail, Notion, or Chrome.
- **First-Class Banglish (`বাংলা + English`):** Keeps Bengali prose in natural Unicode Bangla script while preserving spoken English words, brand names, and technical terms in proper English script.
- **Sub-2-Second BYOK AI Pipelines:** Choose between ultra-fast **2-Step** (Groq `whisper-large-v3-turbo` or Soniox real-time WebSocket `stt-rt-v5` → Gemini `2.5 Flash` or Groq Llama cleanup) or **1-Step Direct Audio** (Gemini `2.5 Flash` multimodal audio for maximum Banglish accuracy).
- **Clipboard-Safe Auto-Paste:** Snapshots and restores both text and image clipboards automatically, with a modifier-release guard so `Ctrl+Win` never collides with Windows Clipboard History (`Win+V`).
- **100% Local-First & Private:** API keys live exclusively in your OS Keychain (Windows Credential Manager, macOS Keychain, Linux Secret Service). History, Dictionary, Snippets, and Style Rules stay in local SQLite (FTS5). Zero telemetry.

### Banglish Code-Switching Examples

| Spoken Input | Voispr Output |
| :--- | :--- |
| *"উম আজকে ওই রিয়্যাক্ট প্রজেক্টের ডেপ্লয়মেন্টটা ভার্সেলে পুশ করবো—না ওয়েট, গিটহাব অ্যাকশনসে পুশ করবো"* | `আজকে ওই React project-এর deployment-টা GitHub Actions-এ push করবো।` |
| *"Let's meet on Tuesday, no wait, actually make it Thursday at 3 PM"* | `Let's meet on Thursday at 3 PM.` |
| *"ভয়েসপার এর নতুন টরি ভার্সন টু বিল্ড খুব ফাস্ট"* (with Dictionary) | `Voispr-এর নতুন Tauri v2 build খুব fast।` |

---

## Downloads (GitHub Releases)

All installers are built automatically in the cloud via **GitHub Actions** (`tauri-apps/tauri-action`) and published to **GitHub Releases**:

- **Windows (x64):** `.exe` (NSIS installer, recommended) or `.msi`
- **macOS:** `aarch64.dmg` (Apple Silicon M1–M4) or `x64.dmg` (Intel)
- **Linux (x64):** `.AppImage` or `.deb`

> **Unsigned Open-Source Builds:**
> - **Windows SmartScreen:** Click *More info → Run anyway*.
> - **macOS Gatekeeper:** Run `xattr -cr /Applications/Voispr.app` or allow in *System Settings → Privacy & Security*. Also grant **Microphone** and **Accessibility** permissions for global hotkeys and auto-paste.
> - **Linux:** `chmod +x Voispr_*.AppImage` and run.

---

## Quick BYOK Setup

1. Open Voispr → **Settings → AI Providers (BYOK)**.
2. Choose your preferred pipeline:
   - **Recommended (Fastest & Cheapest):** 2-Step Pipeline with **Groq** (`whisper-large-v3-turbo`) + **Google Gemini** (`gemini-2.5-flash`).
   - **Best Real-Time Banglish Streaming:** 2-Step Pipeline with **Soniox** (`stt-rt-v5`) + **Google Gemini** (`gemini-2.5-flash`).
   - **Best Single-Pass Banglish Accuracy:** 1-Step Direct Audio with **Google Gemini** (`gemini-2.5-flash`) — requires only 1 API key!
3. Paste your API key(s), click **Save** (stored in OS Keychain), and click **Test** to verify latency.

---

## Default Keyboard Shortcuts

| Action | Windows / Linux | macOS |
| :--- | :--- | :--- |
| **Push-to-Talk (Modifier Hold)** | Hold `Ctrl + Win` | Hold `Right Option` |
| **Push-to-Talk (Chord)** | Hold `Ctrl + Shift + Space` | Hold `Option + Space` |
| **Hands-Free Toggle** | `Ctrl + Alt + Space` | `Option + Cmd + Space` |
| **Paste Last Transcript** | `Alt + Shift + V` | `Ctrl + Cmd + V` |
| **Cancel Active Dictation** | `Esc` | `Esc` |

---

## Development & Cloud Releases

### Local Frontend & Dev Run
```bash
npm install
npm run typecheck
npm run build
npm run tauri dev
```

### Publishing a Cloud Release (`v0.1.0`)
Ensure `version` matches across `package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json`, then push a semantic tag:

```bash
git tag v0.1.0
git push origin v0.1.0
```

GitHub Actions (`.github/workflows/release.yml`) will compile Windows, macOS (Intel + Apple Silicon), and Linux installers and create a draft GitHub Release with all artifacts attached.

---

## Documentation

- [`DESIGN.md`](./DESIGN.md) — Editorial design system, tokens, floating pill states, and dashboard wireframes
- [`ARCHITECTURE.md`](./ARCHITECTURE.md) — Tauri v2 architecture, AI pipelines, Banglish prompt engineering, SQLite schema, and CI/CD spec
- [`AGENT.md`](./AGENT.md) — Repo layout, engineering guardrails, and phased roadmap
- [`CONTRIBUTING.md`](./CONTRIBUTING.md) — Contribution guidelines and PR checklist

## License

MIT — see [`LICENSE`](./LICENSE).
