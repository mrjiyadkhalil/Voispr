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
      if (audioEl) {
        audioEl.pause();
      }
    };
  }, [audioEl]);

  const apps = Array.from(
    new Set(transcripts.map((t) => t.targetApp ?? 'Unknown')),
  ).sort();

  const filtered = transcripts.filter((t) => {
    if (appFilter !== 'ALL' && (t.targetApp ?? 'Unknown') !== appFilter) return false;
    if (modeFilter !== 'ALL' && t.languageMode !== modeFilter) return false;
    return true;
  });

  // Group chronologically by day label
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
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
  }

  async function handlePlayAudio(id: string) {
    if (playingId === id && audioEl) {
      audioEl.pause();
      setPlayingId(null);
      return;
    }
    if (audioEl) {
      audioEl.pause();
    }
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
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">History</h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          Search Bangla & English transcripts, play back saved audio, or retry offline recordings.
        </p>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div
          className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl border"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search transcripts (বাংলা or English)…"
            className="w-full text-sm bg-transparent outline-none banglish-text"
          />
        </div>

        <select
          value={appFilter}
          onChange={(e) => setAppFilter(e.target.value)}
          className="text-xs px-3 py-2 rounded-xl border outline-none"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <option value="ALL">App: All</option>
          {apps.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>

        <select
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value)}
          className="text-xs px-3 py-2 rounded-xl border outline-none"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <option value="ALL">Mode: All</option>
          <option value="BANGLISH_BN_EN">BN + EN</option>
          <option value="ENGLISH_ONLY">English</option>
          <option value="PURE_BANGLA">Pure Bangla</option>
        </select>
      </div>

      {/* Grouped Transcript Cards */}
      {grouped.length === 0 ? (
        <div
          className="rounded-2xl border p-10 text-center text-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          No matching transcripts found.
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map((group) => (
            <div key={group.label} className="space-y-2.5">
              <h2
                className="text-[11px] font-semibold uppercase tracking-wider px-1"
                style={{ color: 'var(--text-muted)' }}
              >
                {group.label}
              </h2>

              <div className="space-y-3">
                {group.items.map((item) => {
                  const showRaw = !!expandedRaw[item.id];
                  const durSec = Math.max(1, Math.round(item.audioDurationMs / 1000));
                  const isFailed = item.status !== 'completed';

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border p-4 space-y-3"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: isFailed ? 'var(--status-warning)' : 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                        <span style={{ color: 'var(--text-secondary)' }}>
                          {new Date(item.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span
                          className="px-2 py-0.5 rounded-md"
                          style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}
                        >
                          {item.targetApp ?? 'Desktop'}
                        </span>
                        <span
                          className="px-2 py-0.5 rounded-md"
                          style={{
                            backgroundColor: 'var(--accent-lavender)',
                            color: 'var(--accent-lavender-fg)',
                          }}
                        >
                          {item.languageMode === 'BANGLISH_BN_EN' ? 'BN+EN' : item.languageMode}
                        </span>
                        {item.latencyMs > 0 && (
                          <span style={{ color: 'var(--text-muted)' }}>
                            {(item.latencyMs / 1000).toFixed(2)}s
                          </span>
                        )}
                        {item.wordCount > 0 && (
                          <span style={{ color: 'var(--text-muted)' }}>
                            {item.wordCount} words
                          </span>
                        )}
                        {isFailed && (
                          <span className="text-amber-600 font-semibold">
                            ⚠ {item.status === 'offline_queued' ? 'Offline Saved' : 'Failed'}
                          </span>
                        )}
                      </div>

                      {item.cleanedText ? (
                        <p className="text-[14.5px] banglish-text whitespace-pre-wrap">
                          {item.cleanedText}
                        </p>
                      ) : (
                        <p className="text-sm" style={{ color: 'var(--status-error)' }}>
                          {item.errorMessage ?? 'Audio saved locally. Click Retry to transcribe.'}
                        </p>
                      )}

                      {item.rawText && item.rawText !== item.cleanedText && (
                        <div>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRaw((prev) => ({ ...prev, [item.id]: !showRaw }))
                            }
                            className="inline-flex items-center gap-1 text-xs cursor-pointer"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {showRaw ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                            Show raw STT transcript
                          </button>
                          {showRaw && (
                            <p
                              className="mt-1.5 text-xs p-2.5 rounded-lg banglish-text"
                              style={{
                                backgroundColor: 'var(--bg-canvas)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {item.rawText}
                            </p>
                          )}
                        </div>
                      )}

                      <div
                        className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div>
                          {item.audioPath && (
                            <button
                              type="button"
                              onClick={() => void handlePlayAudio(item.id)}
                              className="inline-flex items-center gap-1.5 text-xs font-mono px-2.5 py-1 rounded-lg border cursor-pointer"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {playingId === item.id ? (
                                <Square className="w-3 h-3 fill-current" />
                              ) : (
                                <Play className="w-3 h-3 fill-current" />
                              )}
                              0:{durSec.toString().padStart(2, '0')} Audio
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {item.cleanedText && (
                            <button
                              type="button"
                              onClick={() => void handleCopy(item.id, item.cleanedText!)}
                              className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border cursor-pointer"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              {copiedId === item.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-500" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" /> Copy
                                </>
                              )}
                            </button>
                          )}

                          {item.audioPath && (
                            <button
                              type="button"
                              disabled={retryingId === item.id}
                              onClick={() => void handleRetry(item.id)}
                              className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border cursor-pointer disabled:opacity-50"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--accent-primary)',
                              }}
                            >
                              <RefreshCw
                                className={`w-3.5 h-3.5 ${retryingId === item.id ? 'animate-spin' : ''}`}
                              />
                              {retryingId === item.id ? 'Retrying…' : 'Retry'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => void handleDelete(item.id)}
                            title="Delete transcript"
                            className="p-1.5 rounded-lg border cursor-pointer"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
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
