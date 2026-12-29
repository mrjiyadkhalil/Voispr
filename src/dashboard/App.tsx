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

const NAV_ITEMS: { id: DashboardTab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'dictionary', label: 'Dictionary', icon: BookOpen },
  { id: 'snippets', label: 'Snippets', icon: Scissors },
  { id: 'style', label: 'Style & Modes', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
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
    void (async () => {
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
      } catch (err) {
        setErrorBanner(`Initialization error: ${formatError(err)}`);
      }
    })();

    const unsubState = onDictationState((payload) => setDictState(payload));
    const unsubHist = onHistoryUpdated((rec) => {
      setTranscripts((prev) => [rec, ...prev.filter((r) => r.id !== rec.id)].slice(0, 100));
      void api.listDailyStats(30).then(setDailyStats).catch(() => {});
    });
    const unsubSettings = onSettingsUpdated((cfg) => setSettings(cfg));
    const unsubNav = onNavigate((section) => {
      if (NAV_ITEMS.some((item) => item.id === section)) {
        setActiveTab(section as DashboardTab);
      }
    });

    return () => {
      void unsubState.then((fn) => fn());
      void unsubHist.then((fn) => fn());
      void unsubSettings.then((fn) => fn());
      void unsubNav.then((fn) => fn());
    };
  }, []);

  // Apply Light / Dark / System theme to document root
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
      {/* Persistent Left Sidebar (224px) */}
      <aside
        className="w-[224px] shrink-0 h-full flex flex-col border-r select-none"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Brand Mark */}
        <div className="px-4 pt-5 pb-4 flex items-center gap-2.5">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center gap-[2px] shrink-0"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <span className="w-[2px] h-2 rounded-full bg-[#FAF9F5]" />
            <span className="w-[2px] h-3.5 rounded-full bg-[#FAF9F5]" />
            <span className="w-[2px] h-4 rounded-full bg-[#FAF9F5]" />
            <span className="w-[2px] h-2.5 rounded-full bg-[#FAF9F5]" />
          </div>
          <span className="text-base font-semibold tracking-tight">Voispr</span>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-2.5 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13.5px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? 'var(--bg-nav-active)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer Status Card */}
        <div
          className="p-3 m-2.5 rounded-xl border space-y-1 cursor-pointer"
          onClick={() => setActiveTab('settings')}
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2 text-xs font-medium capitalize">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{
                backgroundColor: hasAnyKey ? 'var(--status-success)' : 'var(--status-warning)',
              }}
            />
            <span className="truncate">{hasAnyKey ? providerBadge : 'Add API Key →'}</span>
          </div>
          <div className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
            {settings?.languageMode === 'BANGLISH_BN_EN' ? 'BN+EN' : settings?.languageMode ?? '—'} ·{' '}
            {dictState.phase === 'idle' ? 'Ready' : dictState.phase}
          </div>
          <div className="text-[10.5px] pt-1" style={{ color: 'var(--text-muted)' }}>
            v0.1.0 · MIT Open Source
          </div>
        </div>
      </aside>

      {/* Main Scrollable Viewport */}
      <main className="flex-1 h-full overflow-y-auto">
        <div className="max-w-[820px] mx-auto px-8 py-7 space-y-5">
          {errorBanner && (
            <div
              className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-xs"
              style={{
                backgroundColor: 'var(--bg-surface)',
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
            <div className="py-20 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              Loading Voispr…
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
                  dictionaryCount={dictionary.length}
                  snippetCount={snippets.length}
                  onPatchSettings={handlePatchSettings}
                  onToggleDictation={handleToggleDictation}
                  onNavigate={setActiveTab}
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
