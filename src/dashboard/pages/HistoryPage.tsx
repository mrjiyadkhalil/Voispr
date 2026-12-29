import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Play,
  RefreshCw,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { api, formatError } from '../../lib/tauri';
import type { TranscriptRecord } from '../../lib/types';

interface HistoryPageProps {
  transcripts: TranscriptRecord[];
  onRefresh: (query?: string) => Promise<void>;
  onError: (msg: string) => void;
}

function groupLabel(ts: number): string {
  const date = new Date(ts);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function HistoryPage({ transcripts, onRefresh, onError }: HistoryPageProps) {
  const [search, setSearch] = useState('');
  const [appFilter, setAppFilter] = useState('ALL');
  const [modeFilter, setModeFilter] = useState('ALL');
  const [expandedRaw, setExpandedRaw] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void onRefresh(search.trim() || undefined);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [search, onRefresh]);

  useEffect(() => {
    return () => {
      if (audioEl) audioEl.pause();
    };
  }, [audioEl]);

  const apps = Array.from(new Set(transcripts.map((t) => t.targetApp ?? 'Desktop'))).sort();

  const filtered = transcripts.filter((t) => {
    if (appFilter !== 'ALL' && (t.targetApp ?? 'Desktop') !== appFilter) return false;
    if (modeFilter !== 'ALL' && t.languageMode !== modeFilter) return false;
    return true;
  });

  const grouped: { label: string; items: TranscriptRecord[] }[] = [];
  for (const rec of filtered) {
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
      await onRefresh(search.trim() || undefined);
    } catch (err) {
      onError(formatError(err));
    } finally {
      setRetryingId(null);
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.deleteTranscript(id);
      await onRefresh(search.trim() || undefined);
    } catch (err) {
      onError(formatError(err));
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-[32px] leading-tight font-normal">History</h1>
        <p className="text-[13.5px] mt-1" style={{ color: 'var(--text-secondary)' }}>
          Search past dictations in বাংলা or English, play saved audio, or retry failed entries.
        </p>
      </div>

      {/* Calm Search & Pill Filters */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div
          className="flex-1 flex items-center gap-2 px-3.5 py-2 rounded-xl border"
          style={{
            backgroundColor: 'var(--bg-surface-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search transcripts…"
            className="w-full text-[13.5px] bg-transparent outline-none banglish-text"
          />
        </div>

        <select
          value={appFilter}
          onChange={(e) => setAppFilter(e.target.value)}
          className="text-[12px] font-medium px-3 py-2 rounded-xl border outline-none cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-surface-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <option value="ALL">All Apps</option>
          {apps.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>

        <select
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value)}
          className="text-[12px] font-medium px-3 py-2 rounded-xl border outline-none cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-surface-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <option value="ALL">All Modes</option>
          <option value="BANGLISH_BN_EN">BN + EN</option>
          <option value="ENGLISH_ONLY">English</option>
          <option value="PURE_BANGLA">Pure Bangla</option>
        </select>
      </div>

      {/* Grouped Timeline */}
      {grouped.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed py-12 text-center text-sm"
          style={{ borderColor: 'var(--border-strong)', color: 'var(--text-muted)' }}
        >
          No matching transcripts found.
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map((group) => (
            <div key={group.label} className="space-y-2">
              <h2
                className="text-[11px] font-semibold uppercase tracking-wider px-1"
                style={{ color: 'var(--text-muted)' }}
              >
                {group.label}
              </h2>

              <div
                className="rounded-2xl border divide-y overflow-hidden"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {group.items.map((item) => {
                  const showRaw = !!expandedRaw[item.id];
                  const durSec = Math.max(1, Math.round(item.audioDurationMs / 1000));
                  const isFailed = item.status !== 'completed';

                  return (
                    <div
                      key={item.id}
                      className="group px-4 py-4 flex items-start gap-4 transition-colors hover:bg-[var(--bg-surface-hover)]"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div
                        className="w-[62px] shrink-0 pt-0.5 text-[11.5px] font-mono-code tabular-nums"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {new Date(item.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>

                      <div className="flex-1 min-w-0 space-y-2">
                        {item.cleanedText ? (
                          <p className="text-[14px] banglish-text whitespace-pre-wrap break-words">
                            {item.cleanedText}
                          </p>
                        ) : (
                          <p className="text-[13.5px]" style={{ color: 'var(--status-error)' }}>
                            {item.errorMessage ?? 'Audio saved locally — click retry'}
                          </p>
                        )}

                        <div
                          className="flex flex-wrap items-center gap-2 text-[11px]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <span>{item.targetApp ?? 'Desktop'}</span>
                          <span>·</span>
                          <span
                            className="px-1.5 py-0.5 rounded font-mono-code"
                            style={{
                              backgroundColor: 'var(--accent-lavender)',
                              color: 'var(--accent-lavender-fg)',
                            }}
                          >
                            {item.languageMode === 'BANGLISH_BN_EN' ? 'BN+EN' : item.languageMode}
                          </span>
                          {item.latencyMs > 0 && (
                            <>
                              <span>·</span>
                              <span className="font-mono-code">
                                {(item.latencyMs / 1000).toFixed(2)}s
                              </span>
                            </>
                          )}
                          {isFailed && (
                            <span className="text-amber-600 font-medium">
                              · {item.status === 'offline_queued' ? 'Offline' : 'Failed'}
                            </span>
                          )}
                          {item.rawText && item.rawText !== item.cleanedText && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedRaw((prev) => ({ ...prev, [item.id]: !showRaw }))
                              }
                              className="inline-flex items-center gap-0.5 ml-1 cursor-pointer hover:underline"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {showRaw ? (
                                <ChevronDown className="w-3 h-3" />
                              ) : (
                                <ChevronRight className="w-3 h-3" />
                              )}
                              Raw STT
                            </button>
                          )}
                        </div>

                        {showRaw && item.rawText && (
                          <p
                            className="text-xs p-2.5 rounded-lg banglish-text"
                            style={{
                              backgroundColor: 'var(--bg-sidebar)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {item.rawText}
                          </p>
                        )}
                      </div>

                      {/* Hover-revealed minimalist action cluster */}
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                        {item.audioPath && (
                          <button
                            type="button"
                            onClick={() => void handlePlayAudio(item.id)}
                            title={`Play 0:${durSec.toString().padStart(2, '0')} audio`}
                            className="p-1.5 rounded-lg cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {playingId === item.id ? (
                              <Square className="w-3.5 h-3.5 fill-current" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-current" />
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
                            title="Retry transcription"
                            className="p-1.5 rounded-lg cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                            style={{ color: 'var(--accent-primary)' }}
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
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
