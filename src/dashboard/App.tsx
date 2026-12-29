import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Clock,
  Home,
  Scissors,
  Settings as SettingsIcon,
  Sparkles,
  X,
} from 'lucide-react';
import {
  api,
  formatError,
  onDictationState,
  onHistoryUpdated,
  onNavigate,
  onSettingsUpdated,
} from '../lib/tauri';
import type {
  AppSettings,
  AudioDeviceInfo,
  DailyStat,
  DashboardTab,
  DictationStatePayload,
  DictionaryEntry,
  ProviderKeyStatus,
  Snippet,
  StyleRule,
  TranscriptRecord,
} from '../lib/types';
import { DictionaryPage } from './pages/DictionaryPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { SettingsPage } from './pages/SettingsPage';
import { SnippetsPage } from './pages/SnippetsPage';
import { StylePage } from './pages/StylePage';

const PRIMARY_NAV: { id: DashboardTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'dictionary', label: 'Dictionary', icon: BookOpen },
  { id: 'snippets', label: 'Snippets', icon: Scissors },
  { id: 'style', label: 'Style', icon: Sparkles },
];

export function App() {
  const [activeTab, setActiveTab] = useState<DashboardTab>('home');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [keyStatuses, setKeyStatuses] = useState<ProviderKeyStatus[]>([]);
  const [devices, setDevices] = useState<AudioDeviceInfo[]>([]);
  const [dictState, setDictState] = useState<DictationStatePayload>({ phase: 'idle' });
  const [transcripts, setTranscripts] = useState<TranscriptRecord[]>([]);
  const [dailyStats, setDailyStats] = useState<DailyStat[]>([]);
  const [dictionary, setDictionary] = useState<DictionaryEntry[]>([]);
  const [snippets, setSnippets] = useState<Snippet[]>([]);
  const [styleRules, setStyleRules] = useState<StyleRule[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [initFailed, setInitFailed] = useState(false);

  const hydrateAll = useCallback(async () => {
    setInitFailed(false);
    setErrorBanner(null);

    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        const [s, keys, devs, st, hist, stats, dict, snips, rules] = await Promise.all([
          api.getSettings(),
          api.getAllKeyStatuses(),
          api.listAudioDevices().catch(() => [] as AudioDeviceInfo[]),
          api.getDictationState(),
          api.listTranscripts(undefined, 100),
          api.listDailyStats(30),
          api.listDictionary(),
          api.listSnippets(),
          api.listStyleRules(),
        ]);
        setSettings(s);
        setKeyStatuses(keys);
        setDevices(devs);
        setDictState(st);
        setTranscripts(hist);
        setDailyStats(stats);
        setDictionary(dict);
        setSnippets(snips);
        setStyleRules(rules);
        return;
      } catch (err) {
        lastErr = err;
        await new Promise((resolve) => window.setTimeout(resolve, 150 * (attempt + 1)));
      }
    }

    setInitFailed(true);
    setErrorBanner(`Initialization error: ${formatError(lastErr)}`);
  }, []);

  const refreshTranscripts = useCallback(async (query?: string) => {
    try {
      const [hist, stats] = await Promise.all([
        api.listTranscripts(query, 100),
        api.listDailyStats(30),
      ]);
      setTranscripts(hist);
      setDailyStats(stats);
    } catch (err) {
      setErrorBanner(formatError(err));
    }
  }, []);

  const refreshDictionary = useCallback(async () => {
    const list = await api.listDictionary();
    setDictionary(list);
  }, []);

  const refreshSnippets = useCallback(async () => {
    const list = await api.listSnippets();
    setSnippets(list);
  }, []);

  const refreshStyleRules = useCallback(async () => {
    const list = await api.listStyleRules();
    setStyleRules(list);
  }, []);

  useEffect(() => {
    void hydrateAll();

    const unsubState = onDictationState((payload) => setDictState(payload));
    const unsubHist = onHistoryUpdated((rec) => {
      setTranscripts((prev) => [rec, ...prev.filter((r) => r.id !== rec.id)].slice(0, 100));
      void api.listDailyStats(30).then(setDailyStats).catch(() => {});
    });
    const unsubSettings = onSettingsUpdated((cfg) => setSettings(cfg));
    const unsubNav = onNavigate((section) => {
      if (section === 'settings' || PRIMARY_NAV.some((item) => item.id === section)) {
        setActiveTab(section as DashboardTab);
      }
    });

    return () => {
      void unsubState.then((fn) => fn());
      void unsubHist.then((fn) => fn());
      void unsubSettings.then((fn) => fn());
      void unsubNav.then((fn) => fn());
    };
  }, [hydrateAll]);

  useEffect(() => {
    if (settings?.theme) {
      document.documentElement.dataset.theme = settings.theme;
    }
  }, [settings?.theme]);

  async function handlePatchSettings(patch: Partial<AppSettings>) {
    if (!settings) return;
    const next = { ...settings, ...patch };
    setSettings(next);
    try {
      const saved = await api.updateSettings(next);
      setSettings(saved);
    } catch (err) {
      setErrorBanner(formatError(err));
    }
  }

  async function handleToggleDictation() {
    setErrorBanner(null);
    try {
      if (dictState.phase === 'listening') {
        await api.stopDictation();
      } else {
        await api.startHandsFree();
      }
    } catch (err) {
      setErrorBanner(formatError(err));
    }
  }

  const hasAnyKey = keyStatuses.some((k) => k.configured);
  const providerBadge = settings
    ? settings.pipelineMode === 'gemini_direct_audio'
      ? 'Gemini Audio'
      : settings.llmProvider === 'none'
        ? `${settings.sttProvider} STT`
        : `${settings.sttProvider} + ${settings.llmProvider}`
    : 'Loading…';

  return (
    <div
      className="h-screen w-screen flex overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      {/* Wispr Flow Warm Parchment Sidebar (216px) */}
      <aside
        className="w-[216px] shrink-0 h-full flex flex-col border-r select-none"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Minimalist Brand Header */}
        <div className="px-4 pt-5 pb-5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className="w-6 h-6 rounded-[7px] flex items-center justify-center gap-[2px] shrink-0"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              <span className="w-[1.8px] h-1.5 rounded-full bg-[#FAF9F5]" />
              <span className="w-[1.8px] h-3 rounded-full bg-[#FAF9F5]" />
              <span className="w-[1.8px] h-3.5 rounded-full bg-[#FAF9F5]" />
              <span className="w-[1.8px] h-2 rounded-full bg-[#FAF9F5]" />
            </div>
            <span className="text-[15.5px] font-semibold tracking-tight">Voispr</span>
          </div>
          <span
            className="text-[10px] font-mono-code px-1.5 py-0.5 rounded-md"
            style={{
              backgroundColor: 'var(--bg-nav-active)',
              color: 'var(--text-secondary)',
            }}
          >
            BYOK
          </span>
        </div>

        {/* Primary Upper Nav */}
        <nav className="flex-1 px-2.5 space-y-0.5">
          {PRIMARY_NAV.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className="w-full flex items-center gap-2.5 px-3 py-[8px] rounded-[10px] text-[13.5px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? 'var(--bg-nav-active)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="w-[16px] h-[16px] shrink-0" strokeWidth={active ? 2 : 1.65} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom-Anchored Settings + Subtle Status Card (Wispr Flow signature) */}
        <div className="px-2.5 pb-3 space-y-2">
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="w-full flex items-center gap-2.5 px-3 py-[8px] rounded-[10px] text-[13.5px] font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: activeTab === 'settings' ? 'var(--bg-nav-active)' : 'transparent',
              color: activeTab === 'settings' ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            <SettingsIcon
              className="w-[16px] h-[16px] shrink-0"
              strokeWidth={activeTab === 'settings' ? 2 : 1.65}
            />
            <span>Settings</span>
          </button>

          <div
            onClick={() => setActiveTab('settings')}
            className="p-3 rounded-xl border space-y-1 cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-2 text-[12px] font-medium capitalize min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: hasAnyKey
                      ? 'var(--status-success)'
                      : 'var(--status-warning)',
                  }}
                />
                <span className="truncate">{hasAnyKey ? providerBadge : 'Connect Key'}</span>
              </div>
              <span
                className="text-[10px] font-mono-code px-1.5 py-0.5 rounded"
                style={{
                  backgroundColor: 'var(--accent-lavender)',
                  color: 'var(--accent-lavender-fg)',
                }}
              >
                {settings?.languageMode === 'BANGLISH_BN_EN' ? 'BN+EN' : settings?.languageMode ?? '—'}
              </span>
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              v0.1.0 · Open Source MIT
            </div>
          </div>
        </div>
      </aside>

      {/* Pure Crisp Main Content Sheet */}
      <main className="flex-1 h-full overflow-y-auto">
        <div className="max-w-[780px] mx-auto px-10 py-9 space-y-6">
          {errorBanner && (
            <div
              className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-xs"
              style={{
                backgroundColor: 'var(--bg-cream-hero)',
                borderColor: 'var(--status-warning)',
              }}
            >
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                className="p-0.5 rounded cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {!settings ? (
            <div className="py-24 text-center space-y-3">
              <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
                {initFailed ? 'Could not connect to Voispr backend.' : 'Loading Voispr…'}
              </div>
              {initFailed && (
                <button
                  type="button"
                  onClick={() => void hydrateAll()}
                  className="px-4 py-2 rounded-full text-xs font-medium cursor-pointer"
                  style={{ backgroundColor: 'var(--btn-ink-bg)', color: 'var(--btn-ink-fg)' }}
                >
                  Retry
                </button>
              )}
            </div>
          ) : (
            <>
              {activeTab === 'home' && (
                <HomePage
                  settings={settings}
                  keyStatuses={keyStatuses}
                  dictState={dictState}
                  transcripts={transcripts}
                  dailyStats={dailyStats}
                  onPatchSettings={handlePatchSettings}
                  onToggleDictation={handleToggleDictation}
                  onRefreshTranscripts={() => refreshTranscripts()}
                  onNavigate={setActiveTab}
                  onError={setErrorBanner}
                />
              )}

              {activeTab === 'history' && (
                <HistoryPage
                  transcripts={transcripts}
                  onRefresh={refreshTranscripts}
                  onError={setErrorBanner}
                />
              )}

              {activeTab === 'dictionary' && (
                <DictionaryPage
                  entries={dictionary}
                  onRefresh={refreshDictionary}
                  onError={setErrorBanner}
                />
              )}

              {activeTab === 'snippets' && (
                <SnippetsPage
                  snippets={snippets}
                  onRefresh={refreshSnippets}
                  onError={setErrorBanner}
                />
              )}

              {activeTab === 'style' && (
                <StylePage
                  settings={settings}
                  rules={styleRules}
                  onPatchSettings={handlePatchSettings}
                  onRefreshRules={refreshStyleRules}
                  onError={setErrorBanner}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsPage
                  settings={settings}
                  keyStatuses={keyStatuses}
                  devices={devices}
                  onPatchSettings={handlePatchSettings}
                  onKeyStatusesChange={setKeyStatuses}
                  onHistoryCleared={() => refreshTranscripts()}
                  onError={setErrorBanner}
                />
              )}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
