import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Flame,
  KeyRound,
  Mic,
  Play,
  RefreshCw,
  Square,
  Trash2,
  Zap,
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

function groupLabel(ts: number): string {
  const date = new Date(ts);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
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
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const hasAnyKey = keyStatuses.some((k) => k.configured);
  const isListening = dictState.phase === 'listening';

  const last7 = dailyStats.slice(0, 7);
  const totalWords = dailyStats.reduce((sum, d) => sum + d.wordCount, 0);
  const weekWords = last7.reduce((sum, d) => sum + d.wordCount, 0);
  const weekSpeakingMs = last7.reduce((sum, d) => sum + d.speakingMs, 0);
  const avgWpm =
    weekSpeakingMs > 1000 ? Math.round((weekWords / weekSpeakingMs) * 60_000) : 0;
  const streak = computeStreak(dailyStats);

  // Group recent 12 transcripts by Today / Yesterday / Date (Wispr Flow Hub timeline)
  const grouped: { label: string; items: TranscriptRecord[] }[] = [];
  for (const rec of transcripts.slice(0, 12)) {
    const label = groupLabel(rec.createdAt);
    const last = grouped[grouped.length - 1];
    if (last && last.label === label) {
      last.items.push(rec);
    } else {
      grouped.push({ label, items: [rec] });
    }
  }

  async function handleCopy(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1400);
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

  return (
    <div className="space-y-7">
      {/* Wispr Flow Header: Editorial Serif Welcome + Inline Pill Stats Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="font-editorial text-[34px] leading-none font-normal">
          Welcome back
        </h1>

        <div
          className="inline-flex flex-wrap items-center gap-3 px-3.5 py-2 rounded-full border text-[12px] font-medium"
          style={{
            backgroundColor: 'var(--bg-surface-subtle)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <span className="inline-flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            <strong style={{ color: 'var(--text-primary)' }}>{streak}</strong>{' '}
            {streak === 1 ? 'day' : 'days'}
          </span>
          <span style={{ color: 'var(--border-strong)' }}>·</span>
          <span>
            <strong style={{ color: 'var(--text-primary)' }}>
              {totalWords.toLocaleString()}
            </strong>{' '}
            words
          </span>
          <span style={{ color: 'var(--border-strong)' }}>·</span>
          <span className="inline-flex items-center gap-1">
            <Zap className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
            <strong style={{ color: 'var(--text-primary)' }}>
              {avgWpm > 0 ? avgWpm : '—'}
            </strong>{' '}
            WPM
          </span>
        </div>
      </div>

      {/* Wispr Flow Signature Warm Cream Hero Card */}
      <section
        className="rounded-2xl border p-6 space-y-4"
        style={{
          backgroundColor: 'var(--bg-cream-hero)',
          borderColor: 'var(--border-cream-hero)',
        }}
      >
        {!hasAnyKey ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[15px] font-semibold">
                <KeyRound className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                Connect a BYOK API key to start dictating
              </div>
              <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                Add your Groq, Google Gemini, or Soniox key securely in your OS Keychain.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-medium cursor-pointer shrink-0 transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--btn-ink-bg)',
                color: 'var(--btn-ink-fg)',
              }}
            >
              Setup API Key <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2">
              <h2 className="font-editorial text-[24px] leading-snug">
                Hold{' '}
                <span className="kbd-cap align-middle mx-0.5">
                  {settings.enableModifierPttHook ? 'Ctrl + Win' : settings.pttShortcut}
                </span>{' '}
                to dictate in any app
              </h2>
              <p className="text-[13px]" style={{ color: 'var(--text-secondary)' }}>
                Speak naturally in বাংলা + English. Press{' '}
                <span className="kbd-cap mx-0.5">{settings.handsFreeShortcut}</span> for hands-free mode.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                value={settings.languageMode}
                onChange={(e) =>
                  void onPatchSettings({ languageMode: e.target.value as LanguageMode })
                }
                className="text-[12px] font-medium px-3 py-2 rounded-full border outline-none cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <option value="BANGLISH_BN_EN">BN + EN</option>
                <option value="ENGLISH_ONLY">English</option>
                <option value="PURE_BANGLA">বাংলা</option>
                <option value="AUTO">Auto</option>
              </select>

              <button
                type="button"
                onClick={() => void onToggleDictation()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-medium cursor-pointer transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: isListening
                    ? 'var(--status-listening)'
                    : 'var(--btn-ink-bg)',
                  color: isListening ? '#FFFFFF' : 'var(--btn-ink-fg)',
                }}
              >
                {isListening ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" /> Stop
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" /> Try Hands-Free
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Wispr Flow Chronological "Today / Yesterday" Transcript Timeline */}
      <section className="space-y-5">
        {grouped.length === 0 ? (
          <div
            className="rounded-2xl border border-dashed py-14 px-6 text-center space-y-2"
            style={{ borderColor: 'var(--border-strong)' }}
          >
            <div
              className="w-10 h-10 rounded-full mx-auto flex items-center justify-center"
              style={{ backgroundColor: 'var(--bg-sidebar)' }}
            >
              <Play className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
            </div>
            <p className="text-sm font-medium">No dictations yet</p>
            <p className="text-xs max-w-sm mx-auto" style={{ color: 'var(--text-muted)' }}>
              Place your cursor in Slack, VS Code, Gmail, or anywhere else and hold your hotkey to speak.
            </p>
          </div>
        ) : (
          grouped.map((group) => (
            <div key={group.label} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h3
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {group.label}
                </h3>
                {group.label === grouped[0].label && transcripts.length > 5 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('history')}
                    className="text-[12px] font-medium cursor-pointer hover:underline"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    See all history →
                  </button>
                )}
              </div>

              <div
                className="rounded-2xl border divide-y overflow-hidden"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {group.items.map((item) => (
                  <div
                    key={item.id}
                    className="group px-4 py-3.5 flex items-start gap-4 transition-colors hover:bg-[var(--bg-surface-hover)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {/* Left timestamp column (Wispr Flow signature) */}
                    <div
                      className="w-[62px] shrink-0 pt-0.5 text-[11.5px] font-mono-code tabular-nums"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {new Date(item.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>

                    {/* Center Banglish transcript text */}
                    <div className="flex-1 min-w-0 space-y-1">
                      {item.cleanedText ? (
                        <p className="text-[14px] banglish-text whitespace-pre-wrap break-words">
                          {item.cleanedText}
                        </p>
                      ) : (
                        <p className="text-[13px]" style={{ color: 'var(--status-error)' }}>
                          {item.errorMessage ?? 'Audio saved offline — click retry'}
                        </p>
                      )}
                      <div
                        className="flex items-center gap-2 text-[11px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <span>{item.targetApp ?? 'Desktop'}</span>
                        <span>·</span>
                        <span>
                          {item.languageMode === 'BANGLISH_BN_EN' ? 'BN+EN' : item.languageMode}
                        </span>
                        {item.latencyMs > 0 && (
                          <>
                            <span>·</span>
                            <span>{(item.latencyMs / 1000).toFixed(1)}s</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Right Hover-Revealed Minimalist Actions */}
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                      {item.cleanedText && (
                        <button
                          type="button"
                          onClick={() => void handleCopy(item.id, item.cleanedText!)}
                          title="Copy transcript"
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
                          title="Retry transcription"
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
                ))}
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
