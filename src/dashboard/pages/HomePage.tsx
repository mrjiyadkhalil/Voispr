import { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Flame,
  Gauge,
  KeyRound,
  Mic,
  Play,
  Square,
  Timer,
  Type,
} from 'lucide-react';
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
  dictionaryCount: number;
  snippetCount: number;
  onPatchSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onToggleDictation: () => Promise<void>;
  onNavigate: (tab: DashboardTab) => void;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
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
      // Allow streak from yesterday if user hasn't dictated yet today
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

function formatTimeSaved(totalWords: number, totalSpeakingMs: number): string {
  if (totalWords === 0) return '0m';
  // Compare against 45 WPM manual typing baseline
  const typingMin = totalWords / 45;
  const speakingMin = totalSpeakingMs / 60_000;
  const savedMin = Math.max(0, Math.round(typingMin - speakingMin));
  const hrs = Math.floor(savedMin / 60);
  const mins = savedMin % 60;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins}m`;
}

export function HomePage({
  settings,
  keyStatuses,
  dictState,
  transcripts,
  dailyStats,
  dictionaryCount,
  snippetCount,
  onPatchSettings,
  onToggleDictation,
  onNavigate,
}: HomePageProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const hasAnyKey = keyStatuses.some((k) => k.configured);
  const isListening = dictState.phase === 'listening';

  const todayIso = new Date().toISOString().slice(0, 10);
  const last7 = dailyStats.slice(0, 7);
  const weekWords = last7.reduce((sum, d) => sum + d.wordCount, 0);
  const todayWords = dailyStats.find((d) => d.dateIso === todayIso)?.wordCount ?? 0;
  const totalSpeakingMs = last7.reduce((sum, d) => sum + d.speakingMs, 0);
  const avgWpm =
    totalSpeakingMs > 1000 ? Math.round((weekWords / totalSpeakingMs) * 60_000) : 0;
  const streak = computeStreak(dailyStats);

  const completed = transcripts.filter((t) => t.status === 'completed' && t.latencyMs > 0);
  const avgLatencySec =
    completed.length > 0
      ? (
          completed.reduce((sum, t) => sum + t.latencyMs, 0) /
          completed.length /
          1000
        ).toFixed(2)
      : '—';

  const pipelineSummary =
    settings.pipelineMode === 'gemini_direct_audio'
      ? `1-Step Direct Audio · Gemini ${settings.geminiAudioModel}`
      : `STT: ${settings.sttProvider} (${settings.sttModel}) → LLM: ${settings.llmProvider === 'none' ? 'Raw STT' : `${settings.llmProvider} (${settings.llmModel})`}`;

  async function handleCopy(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
  }

  return (
    <div className="space-y-6">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1
            className="text-3xl tracking-tight"
            style={{ fontFamily: "Georgia, 'Instrument Serif', serif" }}
          >
            {getGreeting()}
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            Hold{' '}
            <kbd
              className="font-mono text-xs px-1.5 py-0.5 rounded border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {settings.enableModifierPttHook ? 'Ctrl+Win' : settings.pttShortcut}
            </kbd>{' '}
            anywhere to dictate, or press{' '}
            <kbd
              className="font-mono text-xs px-1.5 py-0.5 rounded border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {settings.handsFreeShortcut}
            </kbd>{' '}
            for hands-free.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={settings.languageMode}
            onChange={(e) =>
              void onPatchSettings({ languageMode: e.target.value as LanguageMode })
            }
            className="text-xs font-medium px-3 py-2 rounded-xl border outline-none cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <option value="BANGLISH_BN_EN">Mode: BN + EN (Banglish)</option>
            <option value="ENGLISH_ONLY">Mode: English Only</option>
            <option value="PURE_BANGLA">Mode: Pure Bangla</option>
            <option value="AUTO">Mode: Auto-Detect</option>
          </select>

          <button
            type="button"
            onClick={() => void onToggleDictation()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-white cursor-pointer transition-opacity hover:opacity-90"
            style={{
              backgroundColor: isListening
                ? 'var(--status-listening)'
                : 'var(--accent-primary)',
            }}
          >
            {isListening ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isListening ? 'Stop' : 'Dictate'}
          </button>
        </div>
      </div>

      {/* First-Run Onboarding Checklist */}
      {!hasAnyKey && (
        <div
          className="rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent-primary)',
          }}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--accent-primary)' }}>
              <KeyRound className="w-4 h-4" />
              Welcome to Voispr — Connect a BYOK API Key to Start
            </div>
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Add your Groq, Google Gemini, or Soniox key in OS Keychain. Zero subscriptions, zero telemetry.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium text-white shrink-0 cursor-pointer"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            Setup API Key <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4 Editorial Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div
          className="rounded-2xl border p-4 space-y-1.5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Words (7d)
            <Type className="w-3.5 h-3.5" />
          </div>
          <div className="text-2xl font-semibold tracking-tight">
            {weekWords.toLocaleString()}
          </div>
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            +{todayWords.toLocaleString()} today
          </div>
        </div>

        <div
          className="rounded-2xl border p-4 space-y-1.5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Avg Speed
            <Gauge className="w-3.5 h-3.5" />
          </div>
          <div className="text-2xl font-semibold tracking-tight">
            {avgWpm > 0 ? `${avgWpm} WPM` : '—'}
          </div>
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            {avgWpm > 0 ? `${(avgWpm / 45).toFixed(1)}× typing avg` : 'vs 45 WPM baseline'}
          </div>
        </div>

        <div
          className="rounded-2xl border p-4 space-y-1.5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Time Saved
            <Timer className="w-3.5 h-3.5" />
          </div>
          <div className="text-2xl font-semibold tracking-tight">
            {formatTimeSaved(weekWords, totalSpeakingMs)}
          </div>
          <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Last 7 days
          </div>
        </div>

        <div
          className="rounded-2xl border p-4 space-y-1.5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Streak
            <Flame className="w-3.5 h-3.5" />
          </div>
          <div className="text-2xl font-semibold tracking-tight">
            {streak} {streak === 1 ? 'day' : 'days'}
          </div>
          <div className="flex items-center gap-1 pt-0.5">
            {Array.from({ length: 7 }).map((_, idx) => {
              const d = new Date();
              d.setDate(d.getDate() - (6 - idx));
              const iso = d.toISOString().slice(0, 10);
              const active = dailyStats.some((s) => s.dateIso === iso && s.wordCount > 0);
              return (
                <span
                  key={iso}
                  title={iso}
                  className="w-2.5 h-2.5 rounded-full"
                  style={{
                    backgroundColor: active
                      ? 'var(--accent-primary)'
                      : 'var(--border-subtle)',
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Pipeline Status Strip */}
      <div
        className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="space-y-0.5">
          <div className="text-sm font-medium flex items-center gap-2">
            <Mic className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
            Active Dictation Pipeline
          </div>
          <div className="text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>
            {pipelineSummary}
          </div>
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Avg latency: {avgLatencySec}s · {dictionaryCount} dictionary terms · {snippetCount} snippets
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="text-xs font-medium px-3 py-1.5 rounded-lg border cursor-pointer shrink-0"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          Configure
        </button>
      </div>

      {/* Recent Activity */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Recent Activity
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:underline"
            style={{ color: 'var(--accent-primary)' }}
          >
            View all <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div
          className="rounded-2xl border divide-y overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {transcripts.length === 0 ? (
            <div className="p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              Your recent dictations will appear here as soon as you speak.
            </div>
          ) : (
            transcripts.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="p-4 space-y-1.5"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                    <span>{new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    <span>·</span>
                    <span>{item.targetApp ?? 'Desktop'}</span>
                    <span>·</span>
                    <span>{item.languageMode === 'BANGLISH_BN_EN' ? 'BN+EN' : item.languageMode}</span>
                    {item.latencyMs > 0 && (
                      <>
                        <span>·</span>
                        <span>{(item.latencyMs / 1000).toFixed(1)}s</span>
                      </>
                    )}
                  </div>
                  {item.cleanedText && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(item.id, item.cleanedText!)}
                      className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-md border cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-500" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copy
                        </>
                      )}
                    </button>
                  )}
                </div>

                {item.cleanedText ? (
                  <p className="text-sm banglish-text">{item.cleanedText}</p>
                ) : (
                  <p className="text-xs" style={{ color: 'var(--status-error)' }}>
                    {item.errorMessage ?? 'Failed transcription'}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
