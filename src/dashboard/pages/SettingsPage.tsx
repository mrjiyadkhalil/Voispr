import { useEffect, useState } from 'react';
import {
  disable as disableAutostart,
  enable as enableAutostart,
  isEnabled as isAutostartEnabled,
} from '@tauri-apps/plugin-autostart';
import {
  Check,
  Download,
  FolderOpen,
  HardDrive,
  KeyRound,
  Languages,
  Monitor,
  Search,
  Shield,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { api, formatError, isTauriRuntime } from '../../lib/tauri';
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
import { ShortcutsModal } from '../components/ShortcutsModal';
import { ToggleSwitch } from '../components/ToggleSwitch';

type SettingsSection = 'general' | 'system' | 'providers' | 'language' | 'privacy';

interface SettingsPageProps {
  settings: AppSettings;
  keyStatuses: ProviderKeyStatus[];
  devices: AudioDeviceInfo[];
  initialShortcutsOpen?: boolean;
  onPatchSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onKeyStatusesChange: (next: ProviderKeyStatus[]) => void;
  onHistoryCleared: () => Promise<void>;
  onClose?: () => void;
  onError: (msg: string) => void;
}

const PROVIDERS: { id: AiProvider; label: string; desc: string }[] = [
  { id: 'groq', label: 'Groq', desc: 'Ultra-fast Whisper STT & Llama cleanup' },
  { id: 'gemini', label: 'Google Gemini', desc: 'gemini-2.5-flash (2-step or 1-step direct audio)' },
  { id: 'soniox', label: 'Soniox', desc: 'Real-time WebSocket BN+EN code-switching STT' },
];

const SETTINGS_NAV: {
  id: SettingsSection;
  label: string;
  group: 'SETTINGS' | 'DATA';
  icon: typeof SlidersHorizontal;
  keywords: string;
}[] = [
  {
    id: 'general',
    label: 'General',
    group: 'SETTINGS',
    icon: SlidersHorizontal,
    keywords: 'shortcuts hotkey microphone language theme dark light',
  },
  {
    id: 'system',
    label: 'System',
    group: 'SETTINGS',
    icon: Monitor,
    keywords: 'login startup flow bar pill sound audio clipboard auto paste silence',
  },
  {
    id: 'providers',
    label: 'AI Providers',
    group: 'SETTINGS',
    icon: KeyRound,
    keywords: 'api key byok groq gemini soniox stt llm pipeline model',
  },
  {
    id: 'language',
    label: 'Language',
    group: 'SETTINGS',
    icon: Languages,
    keywords: 'banglish bangla english script dari punctuation',
  },
  {
    id: 'privacy',
    label: 'Data and Privacy',
    group: 'DATA',
    icon: Shield,
    keywords: 'retention audio folder backup export delete clear history',
  },
];

export function SettingsPage({
  settings,
  keyStatuses,
  devices,
  initialShortcutsOpen = false,
  onPatchSettings,
  onKeyStatusesChange,
  onHistoryCleared,
  onClose,
  onError,
}: SettingsPageProps) {
  const [section, setSection] = useState<SettingsSection>('general');
  const [search, setSearch] = useState('');
  const [shortcutsOpen, setShortcutsOpen] = useState(initialShortcutsOpen);

  useEffect(() => {
    if (initialShortcutsOpen) setShortcutsOpen(true);
  }, [initialShortcutsOpen]);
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
    if (isTauriRuntime()) {
      void isAutostartEnabled()
        .then(setAutostart)
        .catch(() => {});
    }
    void api
      .getDataDirPath()
      .then(setDataDir)
      .catch(() => {});
  }, []);

  async function handleToggleAutostart(enabled: boolean) {
    if (!isTauriRuntime()) {
      setAutostart(enabled);
      return;
    }
    try {
      if (enabled) await enableAutostart();
      else await disableAutostart();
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
      setTestMessages((prev) => ({ ...prev, [provider]: 'Saved in Keychain' }));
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

  const q = search.trim().toLowerCase();
  const filteredNav = SETTINGS_NAV.filter(
    (item) =>
      !q || item.label.toLowerCase().includes(q) || item.keywords.includes(q),
  );

  useEffect(() => {
    if (filteredNav.length > 0 && !filteredNav.some((item) => item.id === section)) {
      setSection(filteredNav[0].id);
    }
  }, [filteredNav, section]);

  const settingsGroup = filteredNav.filter((i) => i.group === 'SETTINGS');
  const dataGroup = filteredNav.filter((i) => i.group === 'DATA');

  const languageSummary =
    settings.languageMode === 'BANGLISH_BN_EN'
      ? 'English · Bengali (বাংলা)'
      : settings.languageMode === 'ENGLISH_ONLY'
        ? 'English'
        : settings.languageMode === 'PURE_BANGLA'
          ? 'Bengali (বাংলা)'
          : 'Auto-Detect';

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden">
      {/* Left Settings Sub-Sidebar (Wispr Flow Settings layout) */}
      <aside
        className="w-[216px] shrink-0 h-full border-r flex flex-col px-3 py-4 select-none"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Search Settings */}
        <div
          className="flex items-center gap-2 px-3 py-2 rounded-xl border mb-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search settings"
            className="w-full text-[12.5px] bg-transparent outline-none"
          />
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto">
          {settingsGroup.length > 0 && (
            <div className="space-y-1">
              <div
                className="px-2.5 text-[10.5px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                Settings
              </div>
              {settingsGroup.map(({ id, label, icon: Icon }) => {
                const active = section === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSection(id)}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--bg-nav-active)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    <Icon className="w-4 h-4 shrink-0" strokeWidth={active ? 2 : 1.7} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {dataGroup.length > 0 && (
            <div
              className="space-y-1 pt-4 border-t"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div
                className="px-2.5 text-[10.5px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                Data
              </div>
              {dataGroup.map(({ id, label, icon: Icon }) => {
                const active = section === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSection(id)}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--bg-nav-active)' : 'transparent',
                      color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    <Icon className="w-4 h-4 shrink-0" strokeWidth={active ? 2 : 1.7} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </nav>

        {/* Version Footer */}
        <div
          className="pt-3 border-t flex items-center justify-between text-[11.5px] px-1"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
        >
          <span>Voispr v0.2.0</span>
          <HardDrive className="w-3.5 h-3.5" />
        </div>
      </aside>

      {/* Right Settings Content Pane */}
      <div className="relative flex-1 h-full overflow-y-auto px-10 py-8">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="absolute top-5 right-5 p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        )}
        <div className="max-w-[660px] space-y-6">
          {/* 1. GENERAL */}
          {section === 'general' && (
            <div className="space-y-6">
              <h1 className="font-editorial text-[34px] leading-none font-normal">General</h1>

              <div
                className="rounded-2xl divide-y overflow-hidden"
                style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
              >
                {/* Shortcuts */}
                <div
                  className="p-5 flex items-center justify-between gap-4"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="space-y-1">
                    <div className="text-[14px] font-semibold">Shortcuts</div>
                    <div className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                      Hold{' '}
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {settings.enableModifierPttHook ? 'Ctrl + Win' : settings.pttShortcut}
                      </strong>{' '}
                      and speak.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShortcutsOpen(true)}
                    className="px-4 py-2 rounded-lg text-[13px] font-medium cursor-pointer shrink-0 transition-colors"
                    style={{
                      backgroundColor: 'var(--btn-soft-bg)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    Change
                  </button>
                </div>

                {/* Microphone */}
                <div
                  className="p-5 flex items-center justify-between gap-4"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-[14px] font-semibold">Microphone</div>
                    <div
                      className="text-[13px] truncate"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {settings.audioDeviceName || 'Auto-detect'}
                    </div>
                  </div>
                  <select
                    value={settings.audioDeviceName ?? ''}
                    onChange={(e) =>
                      void onPatchSettings({ audioDeviceName: e.target.value || null })
                    }
                    className="max-w-[200px] text-[13px] px-3 py-2 rounded-lg border outline-none cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <option value="">Auto-detect</option>
                    {devices.map((d) => (
                      <option key={d.name} value={d.name}>
                        {d.name} {d.isDefault ? '(Default)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* My languages */}
                <div
                  className="p-5 flex items-center justify-between gap-4"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="space-y-1">
                    <div className="text-[14px] font-semibold">My languages</div>
                    <div className="text-[13px] banglish-text" style={{ color: 'var(--text-secondary)' }}>
                      {languageSummary}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('language')}
                    className="px-4 py-2 rounded-lg text-[13px] font-medium cursor-pointer shrink-0"
                    style={{
                      backgroundColor: 'var(--btn-soft-bg)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    Change
                  </button>
                </div>

                {/* Theme */}
                <div
                  className="p-5 flex items-center justify-between gap-4"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="space-y-1">
                    <div className="text-[14px] font-semibold">Theme</div>
                    <div className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                      Choose how Voispr looks on your desktop
                    </div>
                  </div>
                  <select
                    value={settings.theme}
                    onChange={(e) => void onPatchSettings({ theme: e.target.value })}
                    className="w-[156px] text-[13px] px-3 py-2 rounded-lg border outline-none cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                    <option value="system">System</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* 2. SYSTEM */}
          {section === 'system' && (
            <div className="space-y-6">
              <h1 className="font-editorial text-[34px] leading-none font-normal">System</h1>

              {/* App settings */}
              <div className="space-y-2.5">
                <h2 className="text-[13.5px] font-semibold">App settings</h2>
                <div
                  className="rounded-2xl divide-y overflow-hidden"
                  style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
                >
                  <div
                    className="px-5 py-4 flex items-center justify-between gap-4"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="text-[14px] font-medium">Launch app at login</span>
                    <ToggleSwitch
                      checked={autostart}
                      onChange={(v) => void handleToggleAutostart(v)}
                      ariaLabel="Launch app at login"
                    />
                  </div>

                  <div
                    className="px-5 py-4 flex items-center justify-between gap-4"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="text-[14px] font-medium">Show Flow Bar at all times</span>
                    <ToggleSwitch
                      checked={settings.pillVisibility === 'always'}
                      onChange={(v) =>
                        void onPatchSettings({ pillVisibility: v ? 'always' : 'active_only' })
                      }
                      ariaLabel="Show Flow Bar at all times"
                    />
                  </div>

                  <div
                    className="px-5 py-4 flex items-center justify-between gap-4"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="text-[14px] font-medium">Flow Bar position</span>
                    <select
                      value={settings.pillPosition}
                      onChange={(e) => void onPatchSettings({ pillPosition: e.target.value })}
                      className="w-[164px] text-[13px] px-3 py-1.5 rounded-lg border outline-none cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <option value="bottom_center">Bottom-Center</option>
                      <option value="top_center">Top-Center</option>
                      <option value="bottom_right">Bottom-Right</option>
                      <option value="bottom_left">Bottom-Left</option>
                    </select>
                  </div>

                  <div
                    className="px-5 py-4 flex items-center justify-between gap-4"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div>
                      <div className="text-[14px] font-medium">Modifier-only Push-to-Talk</div>
                      <div className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
                        Hold Ctrl+Win (Windows) or Right Option (macOS)
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={settings.enableModifierPttHook}
                      onChange={(v) => void onPatchSettings({ enableModifierPttHook: v })}
                      ariaLabel="Modifier-only Push-to-Talk"
                    />
                  </div>
                </div>
              </div>

              {/* Sound */}
              <div className="space-y-2.5">
                <h2 className="text-[13.5px] font-semibold">Sound</h2>
                <div
                  className="rounded-2xl divide-y overflow-hidden"
                  style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
                >
                  <div
                    className="px-5 py-4 flex items-center justify-between gap-4"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="text-[14px] font-medium">
                      Dictation and notification sounds
                    </span>
                    <ToggleSwitch
                      checked={settings.soundCues}
                      onChange={(v) => void onPatchSettings({ soundCues: v })}
                      ariaLabel="Dictation and notification sounds"
                    />
                  </div>

                  <div
                    className="px-5 py-4 flex items-center justify-between gap-4"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div>
                      <div className="text-[14px] font-medium">Trim edge silence</div>
                      <div className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
                        Strips dead air before upload for lower latency
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={settings.trimSilence}
                      onChange={(v) => void onPatchSettings({ trimSilence: v })}
                      ariaLabel="Trim edge silence"
                    />
                  </div>
                </div>
              </div>

              {/* Clipboard & Pasting */}
              <div className="space-y-2.5">
                <h2 className="text-[13.5px] font-semibold">Pasting</h2>
                <div
                  className="rounded-2xl divide-y overflow-hidden"
                  style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
                >
                  <div
                    className="px-5 py-4 flex items-center justify-between gap-4"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div>
                      <div className="text-[14px] font-medium">Auto-paste into active app</div>
                      <div className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
                        Inserts formatted text directly at your cursor
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={settings.autoPaste}
                      onChange={(v) => void onPatchSettings({ autoPaste: v })}
                      ariaLabel="Auto-paste into active app"
                    />
                  </div>

                  <div
                    className="px-5 py-4 flex items-center justify-between gap-4"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div>
                      <div className="text-[14px] font-medium">Preserve previous clipboard</div>
                      <div className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
                        Restores copied text or screenshots right after pasting
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={settings.restoreClipboard}
                      onChange={(v) => void onPatchSettings({ restoreClipboard: v })}
                      ariaLabel="Preserve previous clipboard"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 3. AI PROVIDERS (BYOK) */}
          {section === 'providers' && (
            <div className="space-y-6">
              <h1 className="font-editorial text-[34px] leading-none font-normal">AI Providers</h1>

              <div className="space-y-2.5">
                <h2 className="text-[13.5px] font-semibold">Pipeline</h2>
                <div
                  className="rounded-2xl p-5 space-y-4"
                  style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
                >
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
                          title: '1-Step Gemini Direct Audio',
                          desc: 'Raw audio straight to Gemini 2.5 Flash — best Banglish',
                        },
                      ] as { id: PipelineMode; title: string; desc: string }[]
                    ).map((opt) => {
                      const active = settings.pipelineMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => void onPatchSettings({ pipelineMode: opt.id })}
                          className="text-left p-4 rounded-xl border cursor-pointer transition-all"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: active
                              ? 'var(--text-primary)'
                              : 'var(--border-subtle)',
                          }}
                        >
                          <div className="text-[13.5px] font-semibold">{opt.title}</div>
                          <div
                            className="text-[12px] mt-0.5"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {settings.pipelineMode === 'two_step' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1">
                        <label
                          className="text-[12px] font-medium"
                          style={{ color: 'var(--text-secondary)' }}
                        >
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
                          className="w-full text-[13px] px-3 py-2 rounded-lg border outline-none"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <option value="groq">Groq · whisper-large-v3-turbo</option>
                          <option value="soniox">Soniox Real-Time WS · stt-rt-v5</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label
                          className="text-[12px] font-medium"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          Cleanup LLM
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
                          className="w-full text-[13px] px-3 py-2 rounded-lg border outline-none"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <option value="gemini">Google Gemini · gemini-2.5-flash</option>
                          <option value="groq">Groq · llama-3.3-70b-versatile</option>
                          <option value="none">None (Raw STT only)</option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[13.5px] font-semibold">BYOK API Keys (OS Keychain)</h2>
                  <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                    Encrypted locally · Never synced
                  </span>
                </div>

                <div
                  className="rounded-2xl divide-y overflow-hidden"
                  style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
                >
                  {PROVIDERS.map(({ id, label, desc }) => {
                    const status = keyStatuses.find((k) => k.provider === id);
                    return (
                      <div
                        key={id}
                        className="p-5 space-y-3"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-[14px] font-semibold flex items-center gap-2">
                              {label}
                              {status?.configured && (
                                <span
                                  className="inline-flex items-center gap-1 text-[11px] font-mono-code px-2 py-0.5 rounded-full"
                                  style={{
                                    backgroundColor: 'var(--accent-soft)',
                                    color: 'var(--accent-primary)',
                                  }}
                                >
                                  <Check className="w-3 h-3" /> {status.maskedHint}
                                </span>
                              )}
                            </div>
                            <div className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
                              {desc}
                            </div>
                          </div>
                          {testMessages[id] && (
                            <span
                              className="text-[11.5px] font-mono-code"
                              style={{ color: 'var(--text-secondary)' }}
                            >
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
                              status?.configured
                                ? 'Enter new key to replace…'
                                : `Paste ${label} API key…`
                            }
                            className="flex-1 text-[13px] px-3.5 py-2 rounded-lg border outline-none"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveKey(id)}
                            className="px-4 py-2 rounded-lg text-[12.5px] font-medium cursor-pointer"
                            style={{
                              backgroundColor: 'var(--btn-ink-bg)',
                              color: 'var(--btn-ink-fg)',
                            }}
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            disabled={!status?.configured}
                            onClick={() => void handleTestProvider(id)}
                            className="px-3.5 py-2 rounded-lg text-[12.5px] font-medium cursor-pointer disabled:opacity-40"
                            style={{
                              backgroundColor: 'var(--btn-soft-bg)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            Test
                          </button>
                          {status?.configured && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteKey(id)}
                              title="Remove key"
                              className="p-2 rounded-lg cursor-pointer"
                              style={{
                                backgroundColor: 'var(--btn-soft-bg)',
                                color: 'var(--text-muted)',
                              }}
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
            </div>
          )}

          {/* 4. LANGUAGE */}
          {section === 'language' && (
            <div className="space-y-6">
              <h1 className="font-editorial text-[34px] leading-none font-normal">Language</h1>

              <div
                className="rounded-2xl divide-y overflow-hidden"
                style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
              >
                <div
                  className="p-5 flex items-center justify-between gap-4"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="space-y-0.5">
                    <div className="text-[14px] font-semibold">Primary dictation mode</div>
                    <div className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
                      Controls speech recognition and Banglish formatting
                    </div>
                  </div>
                  <select
                    value={settings.languageMode}
                    onChange={(e) =>
                      void onPatchSettings({ languageMode: e.target.value as LanguageMode })
                    }
                    className="w-[210px] text-[13px] px-3 py-2 rounded-lg border outline-none cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <option value="BANGLISH_BN_EN">Banglish (বাংলা + English)</option>
                    <option value="ENGLISH_ONLY">English Only</option>
                    <option value="PURE_BANGLA">Pure Bangla (বাংলা)</option>
                    <option value="AUTO">Auto-Detect</option>
                  </select>
                </div>

                <div
                  className="p-5 flex items-center justify-between gap-4"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div>
                    <div className="text-[14px] font-medium">
                      Keep spoken English words in English script
                    </div>
                    <div className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
                      Outputs “আজকে API deploy করবো।” instead of transliterating English into Bangla
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={settings.keepEnglishScriptInBanglish}
                    onChange={(v) => void onPatchSettings({ keepEnglishScriptInBanglish: v })}
                    ariaLabel="Keep spoken English words in English script"
                  />
                </div>

                <div
                  className="p-5 flex items-center justify-between gap-4"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div>
                    <div className="text-[14px] font-medium">Use Bangla Dari (।)</div>
                    <div className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
                      End Bengali sentences with Dari (।) instead of a Latin period (.)
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={settings.banglaDari}
                    onChange={(v) => void onPatchSettings({ banglaDari: v })}
                    ariaLabel="Use Bangla Dari"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 5. DATA AND PRIVACY */}
          {section === 'privacy' && (
            <div className="space-y-6">
              <h1 className="font-editorial text-[34px] leading-none font-normal">
                Data and Privacy
              </h1>

              <div
                className="rounded-2xl divide-y overflow-hidden"
                style={{ backgroundColor: 'var(--bg-surface-subtle)' }}
              >
                <div
                  className="p-5 flex items-center justify-between gap-4"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="space-y-0.5">
                    <div className="text-[14px] font-semibold">Local audio retention</div>
                    <div className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
                      Used for history playback and offline retry
                    </div>
                  </div>
                  <select
                    value={settings.audioRetentionDays}
                    onChange={(e) =>
                      void onPatchSettings({ audioRetentionDays: Number(e.target.value) })
                    }
                    className="w-[180px] text-[13px] px-3 py-2 rounded-lg border outline-none cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <option value={0}>Never save audio</option>
                    <option value={1}>24 hours</option>
                    <option value={7}>7 days</option>
                    <option value={14}>14 days</option>
                    <option value={30}>30 days</option>
                  </select>
                </div>

                {dataDir && (
                  <div
                    className="p-5 flex items-center justify-between gap-4"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-[14px] font-semibold">Local data directory</div>
                      <div
                        className="text-[12px] font-mono-code truncate"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {dataDir}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void api.openDataDir()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-medium cursor-pointer shrink-0"
                      style={{
                        backgroundColor: 'var(--btn-soft-bg)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <FolderOpen className="w-3.5 h-3.5" /> Open
                    </button>
                  </div>
                )}

                <div
                  className="p-5 flex flex-wrap items-center justify-between gap-3"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <button
                    type="button"
                    onClick={() => void handleExportJson()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: 'var(--btn-soft-bg)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Download className="w-3.5 h-3.5" /> Export Backup JSON
                  </button>

                  {!confirmClear ? (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-[13px] font-medium border cursor-pointer"
                      style={{ borderColor: 'var(--status-error)', color: 'var(--status-error)' }}
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete All History
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-[12.5px]" style={{ color: 'var(--status-error)' }}>
                        Delete everything?
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleClearAll()}
                        className="px-3.5 py-1.5 rounded-lg text-[12.5px] font-medium text-white cursor-pointer"
                        style={{ backgroundColor: 'var(--status-error)' }}
                      >
                        Yes, Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="px-3.5 py-1.5 rounded-lg text-[12.5px] cursor-pointer"
                        style={{ backgroundColor: 'var(--btn-soft-bg)' }}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {shortcutsOpen && (
        <ShortcutsModal
          settings={settings}
          onPatchSettings={onPatchSettings}
          onClose={() => setShortcutsOpen(false)}
        />
      )}
    </div>
  );
}
