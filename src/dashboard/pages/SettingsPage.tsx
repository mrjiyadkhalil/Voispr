import { useEffect, useState } from 'react';
import { disable as disableAutostart, enable as enableAutostart, isEnabled as isAutostartEnabled } from '@tauri-apps/plugin-autostart';
import { Check, Download, FolderOpen, KeyRound, Shield, Trash2 } from 'lucide-react';
import { api, formatError } from '../../lib/tauri';
import type {
  AiProvider,
  AppSettings,
  AudioDeviceInfo,
  LanguageMode,
  LlmProvider,
  PipelineMode,
  ProviderKeyStatus,
  SttProvider,
} from '../../lib/types';

type SettingsSubTab = 'general' | 'audio' | 'providers' | 'language' | 'privacy';

interface SettingsPageProps {
  settings: AppSettings;
  keyStatuses: ProviderKeyStatus[];
  devices: AudioDeviceInfo[];
  onPatchSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onKeyStatusesChange: (next: ProviderKeyStatus[]) => void;
  onHistoryCleared: () => Promise<void>;
  onError: (msg: string) => void;
}

const PROVIDERS: { id: AiProvider; label: string; desc: string }[] = [
  { id: 'groq', label: 'Groq', desc: 'Ultra-fast Whisper STT & Llama cleanup' },
  { id: 'gemini', label: 'Google Gemini', desc: 'gemini-2.5-flash (2-step cleanup or 1-step direct audio)' },
  { id: 'soniox', label: 'Soniox', desc: 'Real-time WebSocket BN+EN code-switching STT' },
];

export function SettingsPage({
  settings,
  keyStatuses,
  devices,
  onPatchSettings,
  onKeyStatusesChange,
  onHistoryCleared,
  onError,
}: SettingsPageProps) {
  const [subTab, setSubTab] = useState<SettingsSubTab>('providers');
  const [keyDrafts, setKeyDrafts] = useState<Record<AiProvider, string>>({
    groq: '',
    gemini: '',
    soniox: '',
  });
  const [testMessages, setTestMessages] = useState<Record<AiProvider, string>>({
    groq: '',
    gemini: '',
    soniox: '',
  });
  const [autostart, setAutostart] = useState(false);
  const [dataDir, setDataDir] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    void isAutostartEnabled()
      .then(setAutostart)
      .catch(() => {});
    void api
      .getDataDirPath()
      .then(setDataDir)
      .catch(() => {});
  }, []);

  async function handleToggleAutostart(enabled: boolean) {
    try {
      if (enabled) {
        await enableAutostart();
      } else {
        await disableAutostart();
      }
      setAutostart(enabled);
    } catch (err) {
      onError(formatError(err));
    }
  }

  async function handleSaveKey(provider: AiProvider) {
    const raw = keyDrafts[provider].trim();
    if (!raw) return;
    try {
      const status = await api.saveApiKey(provider, raw);
      onKeyStatusesChange(keyStatuses.map((k) => (k.provider === provider ? status : k)));
      setKeyDrafts((prev) => ({ ...prev, [provider]: '' }));
      setTestMessages((prev) => ({ ...prev, [provider]: 'Saved in OS Keychain' }));
    } catch (err) {
      setTestMessages((prev) => ({ ...prev, [provider]: formatError(err) }));
    }
  }

  async function handleDeleteKey(provider: AiProvider) {
    try {
      const status = await api.deleteApiKey(provider);
      onKeyStatusesChange(keyStatuses.map((k) => (k.provider === provider ? status : k)));
      setTestMessages((prev) => ({ ...prev, [provider]: 'Removed' }));
    } catch (err) {
      setTestMessages((prev) => ({ ...prev, [provider]: formatError(err) }));
    }
  }

  async function handleTestProvider(provider: AiProvider) {
    setTestMessages((prev) => ({ ...prev, [provider]: 'Testing…' }));
    try {
      const res = await api.testProviderConnection(provider);
      setTestMessages((prev) => ({ ...prev, [provider]: `Connected · ${res.latencyMs}ms` }));
    } catch (err) {
      setTestMessages((prev) => ({ ...prev, [provider]: formatError(err) }));
    }
  }

  async function handleExportJson() {
    try {
      const jsonStr = await api.exportUserData();
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `voispr-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      onError(formatError(err));
    }
  }

  async function handleClearAll() {
    try {
      await api.clearAllHistory();
      setConfirmClear(false);
      await onHistoryCleared();
    } catch (err) {
      onError(formatError(err));
    }
  }

  const SUB_TABS: { id: SettingsSubTab; label: string }[] = [
    { id: 'general', label: 'General' },
    { id: 'audio', label: 'Audio' },
    { id: 'providers', label: 'AI Providers (BYOK)' },
    { id: 'language', label: 'Language' },
    { id: 'privacy', label: 'Privacy' },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          Configure hotkeys, microphone, BYOK API keys, Banglish rules, and local privacy.
        </p>
      </div>

      {/* Segmented Sub-Tab Bar */}
      <div
        className="inline-flex flex-wrap gap-1 p-1 rounded-xl border"
        style={{ backgroundColor: 'var(--bg-sidebar)', borderColor: 'var(--border-subtle)' }}
      >
        {SUB_TABS.map((t) => {
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. GENERAL */}
      {subTab === 'general' && (
        <div
          className="rounded-2xl border p-5 space-y-5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="space-y-1">
              <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Push-to-Talk Chord
              </label>
              <input
                type="text"
                value={settings.pttShortcut}
                onChange={(e) => void onPatchSettings({ pttShortcut: e.target.value })}
                className="w-full text-xs font-mono px-3 py-2 rounded-xl border outline-none"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Hands-Free Toggle
              </label>
              <input
                type="text"
                value={settings.handsFreeShortcut}
                onChange={(e) => void onPatchSettings({ handsFreeShortcut: e.target.value })}
                className="w-full text-xs font-mono px-3 py-2 rounded-xl border outline-none"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Paste Last Shortcut
              </label>
              <input
                type="text"
                value={settings.pasteLastShortcut}
                onChange={(e) => void onPatchSettings({ pasteLastShortcut: e.target.value })}
                className="w-full text-xs font-mono px-3 py-2 rounded-xl border outline-none"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="space-y-1">
              <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Appearance Theme
              </label>
              <select
                value={settings.theme}
                onChange={(e) => void onPatchSettings({ theme: e.target.value })}
                className="w-full text-sm px-3 py-2 rounded-xl border outline-none"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                <option value="system">System</option>
                <option value="light">Light (Warm Editorial)</option>
                <option value="dark">Dark (Carbon Obsidian)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Floating Pill Visibility
              </label>
              <select
                value={settings.pillVisibility}
                onChange={(e) => void onPatchSettings({ pillVisibility: e.target.value })}
                className="w-full text-sm px-3 py-2 rounded-xl border outline-none"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                <option value="always">Always show resting pill</option>
                <option value="active_only">Show only while active</option>
                <option value="hidden">Hidden</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                Pill Dock Position
              </label>
              <select
                value={settings.pillPosition}
                onChange={(e) => void onPatchSettings({ pillPosition: e.target.value })}
                className="w-full text-sm px-3 py-2 rounded-xl border outline-none"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
              >
                <option value="bottom_center">Bottom-Center</option>
                <option value="top_center">Top-Center</option>
                <option value="bottom_right">Bottom-Right</option>
                <option value="bottom_left">Bottom-Left</option>
              </select>
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enableModifierPttHook}
                onChange={(e) => void onPatchSettings({ enableModifierPttHook: e.target.checked })}
              />
              <span>Enable modifier-only Push-to-Talk (Ctrl+Win on Windows / Right Option on macOS)</span>
            </label>

            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoPaste}
                onChange={(e) => void onPatchSettings({ autoPaste: e.target.checked })}
              />
              <span>Auto-paste directly into the active app</span>
            </label>

            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={settings.restoreClipboard}
                onChange={(e) => void onPatchSettings({ restoreClipboard: e.target.checked })}
              />
              <span>Restore previous clipboard (text & images) after auto-paste</span>
            </label>

            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={autostart}
                onChange={(e) => void handleToggleAutostart(e.target.checked)}
              />
              <span>Launch Voispr automatically at OS startup</span>
            </label>
          </div>
        </div>
      )}

      {/* 2. AUDIO */}
      {subTab === 'audio' && (
        <div
          className="rounded-2xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Input Microphone
            </label>
            <select
              value={settings.audioDeviceName ?? ''}
              onChange={(e) =>
                void onPatchSettings({ audioDeviceName: e.target.value || null })
              }
              className="w-full text-sm px-3 py-2 rounded-xl border outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            >
              <option value="">System Default Microphone</option>
              {devices.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name} {d.isDefault ? '(Default)' : ''}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={settings.soundCues}
              onChange={(e) => void onPatchSettings({ soundCues: e.target.checked })}
            />
            <span>Play subtle tactile audio cues on start, stop, and paste</span>
          </label>

          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={settings.trimSilence}
              onChange={(e) => void onPatchSettings({ trimSilence: e.target.checked })}
            />
            <span>Trim leading & trailing silence before API upload (reduces latency & hallucinations)</span>
          </label>
        </div>
      )}

      {/* 3. AI PROVIDERS (BYOK) */}
      {subTab === 'providers' && (
        <div className="space-y-4">
          {/* Pipeline Mode */}
          <div
            className="rounded-2xl border p-5 space-y-3"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Pipeline Architecture
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  {
                    id: 'two_step',
                    title: '2-Step Fast Pipeline',
                    desc: 'Fast STT (Groq / Soniox) → Cleanup LLM (~0.9–1.5s)',
                  },
                  {
                    id: 'gemini_direct_audio',
                    title: '1-Step Direct Audio (Gemini 2.5 Flash)',
                    desc: 'Raw audio straight to Gemini — highest Banglish fidelity',
                  },
                ] as { id: PipelineMode; title: string; desc: string }[]
              ).map((opt) => {
                const active = settings.pipelineMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void onPatchSettings({ pipelineMode: opt.id })}
                    className="text-left p-3.5 rounded-xl border cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    }}
                  >
                    <div className="text-sm font-semibold">{opt.title}</div>
                    <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>

            {settings.pipelineMode === 'two_step' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="space-y-1">
                  <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Speech-to-Text (STT)
                  </label>
                  <select
                    value={settings.sttProvider}
                    onChange={(e) => {
                      const p = e.target.value as SttProvider;
                      void onPatchSettings({
                        sttProvider: p,
                        sttModel: p === 'groq' ? 'whisper-large-v3-turbo' : 'stt-rt-v5',
                      });
                    }}
                    className="w-full text-sm px-3 py-2 rounded-xl border outline-none"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                  >
                    <option value="groq">Groq · whisper-large-v3-turbo</option>
                    <option value="soniox">Soniox Real-Time WS · stt-rt-v5</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    Cleanup & Formatting LLM
                  </label>
                  <select
                    value={settings.llmProvider}
                    onChange={(e) => {
                      const p = e.target.value as LlmProvider;
                      void onPatchSettings({
                        llmProvider: p,
                        llmModel: p === 'groq' ? 'llama-3.3-70b-versatile' : 'gemini-2.5-flash',
                      });
                    }}
                    className="w-full text-sm px-3 py-2 rounded-xl border outline-none"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
                  >
                    <option value="gemini">Google Gemini · gemini-2.5-flash</option>
                    <option value="groq">Groq · llama-3.3-70b-versatile</option>
                    <option value="none">None (Raw STT only)</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* OS Keychain API Keys */}
          <div
            className="rounded-2xl border p-5 space-y-3.5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <KeyRound className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                API Keys (Stored in Native OS Keychain)
              </div>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Never written to disk or synced
              </span>
            </div>

            {PROVIDERS.map(({ id, label, desc }) => {
              const status = keyStatuses.find((k) => k.provider === id);
              return (
                <div
                  key={id}
                  className="p-3.5 rounded-xl border space-y-2.5"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium flex items-center gap-2">
                        {label}
                        {status?.configured && (
                          <span
                            className="inline-flex items-center gap-1 text-[11px] font-mono px-1.5 py-0.5 rounded"
                            style={{
                              backgroundColor: 'var(--accent-soft)',
                              color: 'var(--accent-primary)',
                            }}
                          >
                            <Check className="w-3 h-3" /> {status.maskedHint}
                          </span>
                        )}
                      </div>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {desc}
                      </div>
                    </div>
                    {testMessages[id] && (
                      <span className="text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>
                        {testMessages[id]}
                      </span>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={keyDrafts[id]}
                      onChange={(e) =>
                        setKeyDrafts((prev) => ({ ...prev, [id]: e.target.value }))
                      }
                      placeholder={
                        status?.configured ? 'Enter new key to replace…' : `Paste ${label} API key…`
                      }
                      className="flex-1 text-sm px-3 py-1.5 rounded-xl border outline-none"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-strong)',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveKey(id)}
                      className="px-3.5 py-1.5 rounded-xl text-xs font-medium text-white cursor-pointer"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      disabled={!status?.configured}
                      onClick={() => void handleTestProvider(id)}
                      className="px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer disabled:opacity-40"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      Test
                    </button>
                    {status?.configured && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteKey(id)}
                        title="Remove key"
                        className="p-2 rounded-xl border cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. LANGUAGE */}
      {subTab === 'language' && (
        <div
          className="rounded-2xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Primary Dictation Language Mode
            </label>
            <select
              value={settings.languageMode}
              onChange={(e) =>
                void onPatchSettings({ languageMode: e.target.value as LanguageMode })
              }
              className="w-full text-sm px-3 py-2 rounded-xl border outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            >
              <option value="BANGLISH_BN_EN">Banglish (বাংলা + English Code-Switching)</option>
              <option value="ENGLISH_ONLY">English Only</option>
              <option value="PURE_BANGLA">Pure Bangla (বাংলা)</option>
              <option value="AUTO">Auto-Detect</option>
            </select>
          </div>

          <label className="flex items-start gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              className="mt-1"
              checked={settings.keepEnglishScriptInBanglish}
              onChange={(e) =>
                void onPatchSettings({ keepEnglishScriptInBanglish: e.target.checked })
              }
            />
            <div>
              <div className="font-medium">
                Keep spoken English words & technical terms in English script
              </div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Writes “আজকে API deploy করবো।” instead of transliterating English into Bangla script.
              </div>
            </div>
          </label>

          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={settings.banglaDari}
              onChange={(e) => void onPatchSettings({ banglaDari: e.target.checked })}
            />
            <span>Use Bangla Dari (।) for Bengali sentence endings</span>
          </label>
        </div>
      )}

      {/* 5. PRIVACY */}
      {subTab === 'privacy' && (
        <div
          className="rounded-2xl border p-5 space-y-5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Shield className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
            Local-First Privacy & Retention
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Local Audio Retention Window (for History Playback & Offline Retry)
            </label>
            <select
              value={settings.audioRetentionDays}
              onChange={(e) =>
                void onPatchSettings({ audioRetentionDays: Number(e.target.value) })
              }
              className="w-full text-sm px-3 py-2 rounded-xl border outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)' }}
            >
              <option value={0}>Never save audio files</option>
              <option value={1}>24 hours</option>
              <option value={7}>7 days</option>
              <option value={14}>14 days (Recommended)</option>
              <option value={30}>30 days</option>
            </select>
          </div>

          {dataDir && (
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="min-w-0">
                <div className="text-xs font-medium">Local Database Folder</div>
                <div className="text-xs font-mono truncate" style={{ color: 'var(--text-muted)' }}>
                  {dataDir}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void api.openDataDir()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer shrink-0"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <FolderOpen className="w-3.5 h-3.5" /> Open Folder
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => void handleExportJson()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <Download className="w-3.5 h-3.5" /> Export Backup JSON (No Keys)
            </button>

            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border cursor-pointer"
                style={{ borderColor: 'var(--status-error)', color: 'var(--status-error)' }}
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete All History & Audio
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs" style={{ color: 'var(--status-error)' }}>
                  Confirm delete all?
                </span>
                <button
                  type="button"
                  onClick={() => void handleClearAll()}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-white cursor-pointer"
                  style={{ backgroundColor: 'var(--status-error)' }}
                >
                  Yes, Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-3 py-1.5 rounded-lg text-xs border cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
