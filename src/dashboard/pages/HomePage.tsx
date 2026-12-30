import { useState } from 'react';
import {
  Check,
  Copy,
  Mic,
  Play,
  RefreshCw,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { api, formatError } from '../../lib/tauri';
import type {
  AppSettings,
  DailyStat,
  DashboardTab,
  DictationStatePayload,
  LanguageMode,
  ProviderKeyStatus,
  TranscriptRecord,
} from '../../lib/types';

interface HomePageProps {
  settings: AppSettings;
  keyStatuses: ProviderKeyStatus[];
  dictState: DictationStatePayload;
  transcripts: TranscriptRecord[];
  dailyStats: DailyStat[];
  onPatchSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onToggleDictation: () => Promise<void>;
  onRefreshTranscripts: () => Promise<void>;
  onNavigate: (tab: DashboardTab) => void;
  onError: (msg: string) => void;
}

function computeStreak(stats: DailyStat[]): number {
  const dates = new Set(stats.filter((s) => s.wordCount > 0).map((s) => s.dateIso));
  let streak = 0;
  const cursor = new Date();
  for (let i = 0; i < 365; i++) {
    const iso = cursor.toISOString().slice(0, 10);
    if (dates.has(iso)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (i === 0) {
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

function formatCompactWords(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

function formatTimeShort(ts: number): string {
  return new Date(ts)
    .toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    .toLowerCase()
    .replace(' ', '');
}

export function HomePage({
  settings,
  keyStatuses,
  dictState,
  transcripts,
  dailyStats,
  onPatchSettings,
  onToggleDictation,
  onRefreshTranscripts,
  onNavigate,
  onError,
}: HomePageProps) {
  const [bannerVisible, setBannerVisible] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);

  const hasAnyKey = keyStatuses.some((k) => k.configured);
  const isListening = dictState.phase === 'listening';

  const totalWords = dailyStats.reduce((sum, d) => sum + d.wordCount, 0);
  const totalDictations = dailyStats.reduce((sum, d) => sum + d.dictationCount, 0);
  const streak = computeStreak(dailyStats);

  const providerLabel =
    settings.pipelineMode === 'gemini_direct_audio'
      ? 'Gemini 2.5 Flash Audio'
      : settings.llmProvider === 'none'
        ? `${settings.sttProvider} STT`
        : `${settings.sttProvider} + ${settings.llmProvider}`;

  const profileLabel =
    settings.languageMode === 'BANGLISH_BN_EN'
      ? 'বাংলা + English'
      : settings.languageMode === 'PURE_BANGLA'
        ? 'শুদ্ধ বাংলা'
        : settings.languageMode === 'ENGLISH_ONLY'
          ? 'English Focus'
          : 'Auto-Detect';

  const recentItems = transcripts.slice(0, 8);

  async function handleCopy(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1400);
  }

  async function handlePlayAudio(id: string) {
    if (playingId === id && audioEl) {
      audioEl.pause();
      setPlayingId(null);
      return;
    }
    if (audioEl) audioEl.pause();
    try {
      const b64 = await api.readTranscriptAudioB64(id);
      const audio = new Audio(`data:audio/wav;base64,${b64}`);
      audio.onended = () => setPlayingId(null);
      setAudioEl(audio);
      setPlayingId(id);
      await audio.play();
    } catch (err) {
      setPlayingId(null);
      onError(formatError(err));
    }
  }

  async function handleRetry(id: string) {
    setRetryingId(id);
    try {
      await api.retryTranscript(id);
      await onRefreshTranscripts();
    } catch (err) {
      onError(formatError(err));
    } finally {
      setRetryingId(null);
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.deleteTranscript(id);
      await onRefreshTranscripts();
    } catch (err) {
      onError(formatError(err));
    }
  }

  const MODE_TABS: { id: LanguageMode; label: string }[] = [
    { id: 'BANGLISH_BN_EN', label: 'Banglish' },
    { id: 'ENGLISH_ONLY', label: 'English' },
    { id: 'PURE_BANGLA', label: 'বাংলা' },
  ];

  return (
    <div className="space-y-5">
      <h1 className="text-[24px] font-semibold tracking-tight">Welcome back</h1>

      {/* Wispr Flow 2-Column Home Layout */}
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* Main Left Column */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          {/* Atmospheric Editorial Hero Banner */}
          {bannerVisible && (
            <section className="banner-home relative rounded-2xl px-6 py-5 text-white overflow-hidden">
              <button
                type="button"
                onClick={() => setBannerVisible(false)}
                aria-label="Dismiss banner"
                className="absolute top-3.5 right-3.5 p-1 rounded-full text-white/70 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pr-6">
                <div className="space-y-1">
                  <h2 className="font-editorial text-[28px] leading-[1.15] font-normal text-white">
                    {hasAnyKey
                      ? 'Speak naturally across every app.'
                      : 'Connect your BYOK key in seconds.'}
                  </h2>
                  <p className="text-[12.5px] text-white/80 max-w-md">
                    {hasAnyKey
                      ? `Hold ${settings.enableModifierPttHook ? 'Ctrl + Win' : settings.pttShortcut} anywhere to dictate in বাংলা + English with zero friction.`
                      : 'Add your Groq, Google Gemini, or Soniox API key locally in your OS Keychain.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    hasAnyKey ? void onToggleDictation() : onNavigate('settings')
                  }
                  className="px-4 py-2 rounded-xl text-[12.5px] font-semibold bg-white text-[#18181A] hover:bg-white/90 cursor-pointer shrink-0 transition-colors shadow-sm"
                >
                  {!hasAnyKey
                    ? 'Setup API key'
                    : isListening
                      ? 'Stop dictation'
                      : 'Try hands-free'}
                </button>
              </div>
            </section>
          )}

          {/* Quick Dictation & Mode Control Card (Flow's Today/Past + Start card style) */}
          <section
            className="rounded-2xl border p-4 space-y-5"
            style={{
              backgroundColor: 'var(--bg-surface-subtle)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div
                className="inline-flex items-center gap-0.5 p-1 rounded-xl"
                style={{ backgroundColor: 'var(--bg-nav-active)' }}
              >
                {MODE_TABS.map((tab) => {
                  const active = settings.languageMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => void onPatchSettings({ languageMode: tab.id })}
                      className="px-3 py-1 rounded-lg text-[12px] font-medium cursor-pointer transition-all"
                      style={{
                        backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                        color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                        boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                      }}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => void onToggleDictation()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border text-[12.5px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: isListening
                    ? 'var(--status-listening)'
                    : 'var(--bg-surface)',
                  borderColor: isListening
                    ? 'var(--status-listening)'
                    : 'var(--border-subtle)',
                  color: isListening ? '#FFFFFF' : 'var(--text-primary)',
                }}
              >
                {isListening ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" /> Stop
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" /> Start
                  </>
                )}
              </button>
            </div>

            <div className="py-3 text-center space-y-2">
              {isListening && (
                <div className="inline-flex items-center justify-center gap-[3px] h-6">
                  <span
                    className="w-[3px] h-full rounded-full live-bar-1"
                    style={{ backgroundColor: 'var(--status-listening)' }}
                  />
                  <span
                    className="w-[3px] h-full rounded-full live-bar-2"
                    style={{ backgroundColor: 'var(--status-listening)' }}
                  />
                  <span
                    className="w-[3px] h-full rounded-full live-bar-3"
                    style={{ backgroundColor: 'var(--status-listening)' }}
                  />
                  <span
                    className="w-[3px] h-full rounded-full live-bar-4"
                    style={{ backgroundColor: 'var(--status-listening)' }}
                  />
                </div>
              )}
              <p className="text-[13.5px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                {isListening
                  ? 'Listening… speak naturally and click Stop when done.'
                  : 'Ready to dictate anywhere on your desktop'}
              </p>
              <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                Hold{' '}
                <span className="kbd-cap mx-0.5">
                  {settings.enableModifierPttHook ? 'Ctrl + Win' : settings.pttShortcut}
                </span>{' '}
                for Push-to-Talk or press{' '}
                <span className="kbd-cap mx-0.5">{settings.handsFreeShortcut}</span>
              </p>
            </div>

            <div className="flex items-center justify-between text-[12px]">
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="cursor-pointer hover:underline"
                style={{ color: 'var(--text-secondary)' }}
              >
                See all history
              </button>
              <span className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {settings.styleMode}
              </span>
            </div>
          </section>

          {/* TODAY'S DICTATIONS Timeline */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <div className="flex items-center gap-2.5">
                <h2
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Today&apos;s Dictations
                </h2>
                <span className="text-[11px] capitalize" style={{ color: 'var(--text-muted)' }}>
                  Powered by {providerLabel}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                title="Search all history"
                className="p-1.5 rounded-lg cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{ color: 'var(--text-muted)' }}
              >
                <Search className="w-4 h-4" />
              </button>
            </div>

            <div
              className="rounded-2xl border divide-y overflow-hidden"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {recentItems.length === 0 ? (
                <div className="py-10 px-6 text-center space-y-1">
                  <p className="text-[13.5px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    No dictations yet
                  </p>
                  <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    Place your cursor in any app and hold your shortcut to dictate.
                  </p>
                </div>
              ) : (
                recentItems.map((item) => (
                  <div
                    key={item.id}
                    className="group px-4 py-3.5 flex items-start gap-4 transition-colors hover:bg-[var(--bg-surface-hover)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span
                      className="w-[56px] shrink-0 pt-0.5 text-[11.5px] tabular-nums"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {formatTimeShort(item.createdAt)}
                    </span>

                    <div className="flex-1 min-w-0">
                      {item.cleanedText ? (
                        <p className="text-[13.5px] banglish-text whitespace-pre-wrap break-words">
                          {item.cleanedText}
                        </p>
                      ) : (
                        <p className="text-[13px]" style={{ color: 'var(--status-error)' }}>
                          {item.errorMessage ?? 'Audio saved locally — click retry'}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                      {item.audioPath && (
                        <button
                          type="button"
                          onClick={() => void handlePlayAudio(item.id)}
                          title="Play audio"
                          className="p-1.5 rounded-lg cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {playingId === item.id ? (
                            <Square className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      {item.cleanedText && (
                        <button
                          type="button"
                          onClick={() => void handleCopy(item.id, item.cleanedText!)}
                          title="Copy"
                          className="p-1.5 rounded-lg cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {copiedId === item.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      {item.audioPath && (
                        <button
                          type="button"
                          disabled={retryingId === item.id}
                          onClick={() => void handleRetry(item.id)}
                          title="Retry"
                          className="p-1.5 rounded-lg cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${retryingId === item.id ? 'animate-spin' : ''}`}
                          />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id)}
                        title="Delete"
                        className="p-1.5 rounded-lg cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Right Stats & Voice Profile Rail (Wispr Flow signature) */}
        <aside
          className="w-full lg:w-[232px] shrink-0 rounded-2xl border p-5 space-y-5"
          style={{
            backgroundColor: 'var(--bg-surface-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="space-y-3.5">
            <div className="flex items-baseline gap-2">
              <span className="font-editorial text-[28px] leading-none">
                {formatCompactWords(totalWords)}
              </span>
              <span className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                total words
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="font-editorial text-[28px] leading-none">{totalDictations}</span>
              <span className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                dictations
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="font-editorial text-[28px] leading-none">{streak}</span>
              <span className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                day streak
              </span>
            </div>
          </div>

          <div className="border-t pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <div className="text-[13.5px] font-semibold">Voice Profile</div>
                <div
                  className="text-[12px] banglish-text truncate"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {profileLabel}
                </div>
              </div>

              {/* Minimal Editorial Voice Illustration */}
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--accent-lavender)' }}
              >
                <div className="flex items-end gap-[2.5px] h-5">
                  <span
                    className="w-[3px] h-2 rounded-full"
                    style={{ backgroundColor: 'var(--accent-lavender-fg)' }}
                  />
                  <span
                    className="w-[3px] h-4 rounded-full"
                    style={{ backgroundColor: 'var(--accent-lavender-fg)' }}
                  />
                  <span
                    className="w-[3px] h-5 rounded-full"
                    style={{ backgroundColor: 'var(--accent-lavender-fg)' }}
                  />
                  <span
                    className="w-[3px] h-3 rounded-full"
                    style={{ backgroundColor: 'var(--accent-lavender-fg)' }}
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('insights')}
              className="mt-4 w-full py-2 rounded-xl text-[12px] font-medium border cursor-pointer transition-colors hover:bg-[var(--bg-surface)]"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              View Insights →
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
