import { useCallback, useEffect, useState } from 'react';
import {
  BarChart2,
  BookText,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  LayoutGrid,
  Moon,
  PanelLeft,
  Scissors,
  Settings as SettingsIcon,
  StickyNote,
  Sun,
  Type,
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
import { InsightsPage } from './pages/InsightsPage';
import { ScratchpadPage } from './pages/ScratchpadPage';
import { SettingsPage } from './pages/SettingsPage';
import { SnippetsPage } from './pages/SnippetsPage';
import { StylePage } from './pages/StylePage';

const PRIMARY_NAV: { id: DashboardTab; label: string; icon: typeof LayoutGrid }[] = [
  { id: 'home', label: 'Home', icon: LayoutGrid },
  { id: 'insights', label: 'Insights', icon: BarChart2 },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'dictionary', label: 'Dictionary', icon: BookText },
  { id: 'snippets', label: 'Snippets', icon: Scissors },
  { id: 'style', label: 'Style', icon: Type },
  { id: 'scratchpad', label: 'Scratchpad', icon: StickyNote },
];

export function App() {
  const [activeTab, setActiveTab] = useState<DashboardTab>('home');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [openShortcutsInitially, setOpenShortcutsInitially] = useState(false);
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
          api.listDailyStats(90),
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
        api.listDailyStats(90),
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
      void api.listDailyStats(90).then(setDailyStats).catch(() => {});
    });
    const unsubSettings = onSettingsUpdated((cfg) => setSettings(cfg));
    const unsubNav = onNavigate((section) => {
      if (section === 'settings') {
        setOpenShortcutsInitially(false);
        setSettingsOpen(true);
      } else if (section === 'shortcuts') {
        setOpenShortcutsInitially(true);
        setSettingsOpen(true);
      } else if (PRIMARY_NAV.some((item) => item.id === section)) {
        setSettingsOpen(false);
        setOpenShortcutsInitially(false);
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

  useEffect(() => {
    if (!settingsOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setSettingsOpen(false);
        setOpenShortcutsInitially(false);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen]);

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
  const hasDictated = transcripts.length > 0;
  const hasCustomWord = dictionary.length > 0;
  const hasSnippet = snippets.length > 0;

  const setupSteps = [
    { label: 'Connect API key', done: hasAnyKey, tab: 'settings' as DashboardTab },
    { label: 'First dictation', done: hasDictated, tab: 'home' as DashboardTab },
    { label: 'Add custom word', done: hasCustomWord, tab: 'dictionary' as DashboardTab },
    { label: 'Create a snippet', done: hasSnippet, tab: 'snippets' as DashboardTab },
  ];
  const completedSteps = setupSteps.filter((s) => s.done).length;
  const setupPct = Math.round((completedSteps / setupSteps.length) * 100);

  function handleNavigate(tab: DashboardTab) {
    if (tab === 'settings') {
      setSettingsOpen(true);
    } else {
      setSettingsOpen(false);
      setActiveTab(tab);
    }
  }

  function handleToggleTheme() {
    if (!settings) return;
    const isCurrentlyDark =
      settings.theme === 'dark' ||
      (settings.theme === 'system' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    void handlePatchSettings({ theme: isCurrentlyDark ? 'light' : 'dark' });
  }

  const isDarkUi =
    settings?.theme === 'dark' ||
    (settings?.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-frame)', color: 'var(--text-primary)' }}
    >
      {/* Wispr Flow Top Utility Bar (Sidebar Toggle + Live Status + Theme Switch) */}
      <header
        className="h-10 shrink-0 px-3 flex items-center justify-between select-none"
        style={{ backgroundColor: 'var(--bg-frame)' }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg cursor-pointer transition-colors hover:bg-[var(--bg-nav-active)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {/* Live Dynamic Dictation Status Pill */}
          {dictState.phase === 'listening' && (
            <button
              type="button"
              onClick={() => void handleToggleDictation()}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11.5px] font-medium text-white cursor-pointer shadow-sm"
              style={{ backgroundColor: 'var(--status-listening)' }}
            >
              <span className="flex items-center gap-[2px] h-3">
                <span className="w-[2px] h-full rounded-full bg-white live-bar-1" />
                <span className="w-[2px] h-full rounded-full bg-white live-bar-2" />
                <span className="w-[2px] h-full rounded-full bg-white live-bar-3" />
                <span className="w-[2px] h-full rounded-full bg-white live-bar-4" />
              </span>
              <span>Listening · Click to stop</span>
            </button>
          )}

          {dictState.phase === 'processing' && (
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-medium"
              style={{
                backgroundColor: 'var(--accent-lavender)',
                color: 'var(--accent-lavender-fg)',
              }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-current voispr-dot-1" />
              <span className="w-1.5 h-1.5 rounded-full bg-current voispr-dot-2" />
              <span className="w-1.5 h-1.5 rounded-full bg-current voispr-dot-3" />
              <span className="ml-0.5">Polishing…</span>
            </span>
          )}

          {dictState.phase === 'pasted' && (
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-medium text-white animate-page-enter"
              style={{ backgroundColor: 'var(--status-success)' }}
            >
              <Check className="w-3 h-3" />
              <span>Pasted · {(dictState.latencyMs / 1000).toFixed(1)}s</span>
            </span>
          )}

          {/* Quick Light / Dark Theme Toggle (Flow top-right moon icon) */}
          <button
            type="button"
            onClick={handleToggleTheme}
            title={isDarkUi ? 'Switch to Light theme' : 'Switch to Dark theme'}
            className="p-1.5 rounded-lg cursor-pointer transition-colors hover:bg-[var(--bg-nav-active)]"
            style={{ color: 'var(--text-secondary)' }}
          >
            {isDarkUi ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0 overflow-hidden">
      {/* Wispr Flow Warm Parchment Sidebar (Smoothly Collapsible) */}
      <aside
        className={`${sidebarCollapsed ? 'w-[66px]' : 'w-[214px]'} shrink-0 h-full flex flex-col select-none px-2.5 pt-1 pb-3 transition-[width] duration-200 ease-out`}
        style={{ backgroundColor: 'var(--bg-sidebar)' }}
      >
        {/* Brand Header (Flow + Pro pill style) */}
        <div
          className={`pb-4 flex items-center ${sidebarCollapsed ? 'justify-center px-0' : 'gap-2 px-2.5'}`}
        >
          <div className="flex items-center gap-[2.5px] h-5 shrink-0" aria-hidden="true">
            <span
              className="w-[2.5px] h-2 rounded-full"
              style={{ backgroundColor: 'var(--text-primary)' }}
            />
            <span
              className="w-[2.5px] h-4 rounded-full"
              style={{ backgroundColor: 'var(--text-primary)' }}
            />
            <span
              className="w-[2.5px] h-3 rounded-full"
              style={{ backgroundColor: 'var(--text-primary)' }}
            />
            <span
              className="w-[2.5px] h-4.5 rounded-full"
              style={{ backgroundColor: 'var(--text-primary)' }}
            />
          </div>
          {!sidebarCollapsed && (
            <>
              <span className="text-[17px] font-bold tracking-tight">Voispr</span>
              <span
                className="text-[11px] font-semibold px-2 py-0.5 rounded-md leading-none"
                style={{
                  backgroundColor: 'var(--accent-lavender)',
                  color: 'var(--accent-lavender-fg)',
                }}
              >
                BYOK
              </span>
            </>
          )}
        </div>

        {/* Primary Navigation */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto">
          {PRIMARY_NAV.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                title={sidebarCollapsed ? label : undefined}
                onClick={() => handleNavigate(id)}
                className={`w-full flex items-center ${sidebarCollapsed ? 'justify-center px-0' : 'gap-2.5 px-3'} py-[8px] rounded-[10px] text-[13.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-nav-active)]/70`}
                style={{
                  backgroundColor: active && !settingsOpen ? 'var(--bg-nav-active)' : 'transparent',
                  color: active && !settingsOpen ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="w-[16px] h-[16px] shrink-0" strokeWidth={active && !settingsOpen ? 2 : 1.7} />
                {!sidebarCollapsed && <span>{label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Setup Progress Card (Wispr Flow "Set up Notetaker" style) */}
        {!sidebarCollapsed && (
          <div
            className="mt-3 mb-2.5 p-3.5 rounded-2xl border space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold">Set up Voispr</span>
                <span className="text-[10.5px] font-mono-code" style={{ color: 'var(--text-muted)' }}>
                  {completedSteps}/{setupSteps.length}
                </span>
              </div>
              <div
                className="h-[4px] w-full rounded-full overflow-hidden"
                style={{ backgroundColor: 'var(--bg-nav-active)' }}
              >
                <div
                  className="h-full rounded-full transition-all duration-500 ease-out"
                  style={{
                    width: `${Math.max(8, setupPct)}%`,
                    backgroundColor: 'var(--accent-primary)',
                  }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              {setupSteps.map((step) => (
                <button
                  key={step.label}
                  type="button"
                  onClick={() => handleNavigate(step.tab)}
                  className="w-full flex items-center gap-2 text-left text-[12px] cursor-pointer hover:opacity-80 transition-opacity"
                  style={{
                    color: step.done ? 'var(--text-secondary)' : 'var(--text-primary)',
                  }}
                >
                  {step.done ? (
                    <CheckCircle2
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: 'var(--accent-primary)' }}
                    />
                  ) : (
                    <Circle
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: 'var(--border-strong)' }}
                    />
                  )}
                  <span className="truncate">{step.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Bottom-Anchored Settings */}
        <div className="space-y-0.5 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            title={sidebarCollapsed ? 'Settings' : undefined}
            onClick={() => setSettingsOpen(true)}
            className={`w-full flex items-center ${sidebarCollapsed ? 'justify-center px-0' : 'gap-2.5 px-3'} py-[8px] rounded-[10px] text-[13.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-nav-active)]/70`}
            style={{
              backgroundColor: settingsOpen ? 'var(--bg-nav-active)' : 'transparent',
              color: settingsOpen ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            <SettingsIcon
              className="w-[16px] h-[16px] shrink-0"
              strokeWidth={settingsOpen ? 2 : 1.7}
            />
            {!sidebarCollapsed && <span>Settings</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Container: Rounded Elevated White Sheet inside Parchment Frame */}
      <div className="flex-1 h-full pr-2.5 pb-2.5 min-w-0">
        <main
          className="h-full w-full rounded-2xl border overflow-hidden flex flex-col"
          style={{
            backgroundColor: 'var(--bg-canvas)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {errorBanner && (
            <div
              className="mx-6 mt-4 flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-xs shrink-0"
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
            <div className="flex-1 flex flex-col items-center justify-center space-y-3">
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
            <div className="flex-1 overflow-y-auto">
              <div key={activeTab} className="max-w-[980px] mx-auto px-8 py-7 animate-page-enter">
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
                    onNavigate={handleNavigate}
                    onError={setErrorBanner}
                  />
                )}

                {activeTab === 'insights' && (
                  <InsightsPage
                    dailyStats={dailyStats}
                    transcripts={transcripts}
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

                {activeTab === 'scratchpad' && (
                  <ScratchpadPage
                    settings={settings}
                    dictState={dictState}
                    latestTranscript={transcripts[0] ?? null}
                    onToggleDictation={handleToggleDictation}
                  />
                )}
              </div>
            </div>
          )}
        </main>
      </div>
      </div>

      {/* Wispr Flow Centered Settings Modal Overlay */}
      {settingsOpen && settings && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-black/25 backdrop-blur-[1.5px] animate-backdrop-enter"
          onClick={() => {
            setSettingsOpen(false);
            setOpenShortcutsInitially(false);
          }}
        >
          <div
            className="w-full max-w-[900px] h-[min(82vh,640px)] rounded-2xl border shadow-2xl overflow-hidden flex animate-modal-enter"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <SettingsPage
              settings={settings}
              keyStatuses={keyStatuses}
              devices={devices}
              initialShortcutsOpen={openShortcutsInitially}
              onPatchSettings={handlePatchSettings}
              onKeyStatusesChange={setKeyStatuses}
              onHistoryCleared={() => refreshTranscripts()}
              onClose={() => {
                setSettingsOpen(false);
                setOpenShortcutsInitially(false);
              }}
              onError={setErrorBanner}
            />
          </div>
        </div>
      )}
    </div>
  );
}
