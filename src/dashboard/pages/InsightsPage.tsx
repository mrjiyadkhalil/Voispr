import { useEffect, useMemo, useState } from 'react';
import type { DailyStat, TranscriptRecord } from '../../lib/types';

interface InsightsPageProps {
  dailyStats: DailyStat[];
  transcripts: TranscriptRecord[];
}

function computeStreaks(stats: DailyStat[]): { current: number; longest: number } {
  const activeDates = new Set(stats.filter((s) => s.wordCount > 0).map((s) => s.dateIso));
  let current = 0;
  const cursor = new Date();
  for (let i = 0; i < 365; i++) {
    const iso = cursor.toISOString().slice(0, 10);
    if (activeDates.has(iso)) {
      current++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (i === 0) {
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }

  const sorted = Array.from(activeDates).sort();
  let longest = 0;
  let run = 0;
  let prevTime: number | null = null;
  for (const iso of sorted) {
    const t = new Date(`${iso}T00:00:00`).getTime();
    if (prevTime !== null && Math.round((t - prevTime) / 86_400_000) === 1) {
      run++;
    } else {
      run = 1;
    }
    if (run > longest) longest = run;
    prevTime = t;
  }

  return { current, longest: Math.max(longest, current) };
}

function wordsMilestone(words: number): string {
  if (words >= 50_000) return "You've written a full novel.";
  if (words >= 15_000) return "You've written a short novel.";
  if (words >= 5_000) return "You've written a short story.";
  if (words >= 1_000) return "You've written an essay.";
  if (words > 0) return 'Every word saves keystrokes.';
  return 'Start dictating to track your words.';
}

function timeSavedMilestone(minutes: number): string {
  if (minutes >= 120) return 'Enough time for a feature film.';
  if (minutes >= 45) return 'Enough time to listen to a music album.';
  if (minutes >= 15) return 'Enough time for a coffee break.';
  if (minutes > 0) return 'Building momentum every day.';
  return 'Speak faster than typing.';
}

export function InsightsPage({ dailyStats, transcripts }: InsightsPageProps) {
  const [mounted, setMounted] = useState(false);
  const [hoveredDay, setHoveredDay] = useState<{ iso: string; count: number } | null>(null);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);
  const totalWords = useMemo(
    () => dailyStats.reduce((sum, d) => sum + d.wordCount, 0),
    [dailyStats],
  );
  const totalSpeakingMs = useMemo(
    () => dailyStats.reduce((sum, d) => sum + d.speakingMs, 0),
    [dailyStats],
  );
  const totalDictations = useMemo(
    () => dailyStats.reduce((sum, d) => sum + d.dictationCount, 0),
    [dailyStats],
  );

  const avgWpm =
    totalSpeakingMs > 1000 ? Math.round((totalWords / totalSpeakingMs) * 60_000) : 0;

  // Estimate typing time at 40 WPM minus actual speaking time
  const typingMins = totalWords / 40;
  const speakingMins = totalSpeakingMs / 60_000;
  const savedMinutes = Math.max(0, Math.round(typingMins - speakingMins));
  const savedDisplay =
    savedMinutes >= 60
      ? `${(savedMinutes / 60).toFixed(1).replace(/\.0$/, '')} hr`
      : `${savedMinutes} min`;

  const { current: currentStreak, longest: longestStreak } = useMemo(
    () => computeStreaks(dailyStats),
    [dailyStats],
  );

  // Build 12-week heatmap (84 days ending today)
  const heatmap = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of dailyStats) map.set(s.dateIso, s.wordCount);

    const today = new Date();
    const days: { iso: string; count: number; isToday: boolean; month: string }[] = [];
    for (let i = 83; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      days.push({
        iso,
        count: map.get(iso) ?? 0,
        isToday: i === 0,
        month: d.toLocaleDateString(undefined, { month: 'short' }),
      });
    }

    const weeks: typeof days[] = [];
    for (let w = 0; w < 12; w++) {
      weeks.push(days.slice(w * 7, w * 7 + 7));
    }
    return weeks;
  }, [dailyStats]);

  // App breakdown from transcripts
  const appBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of transcripts) {
      const app = t.targetApp || 'Desktop';
      counts.set(app, (counts.get(app) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [transcripts]);

  // Language mode breakdown
  const langBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of transcripts) {
      const label =
        t.languageMode === 'BANGLISH_BN_EN'
          ? 'Banglish (BN+EN)'
          : t.languageMode === 'ENGLISH_ONLY'
            ? 'English'
            : t.languageMode === 'PURE_BANGLA'
              ? 'Pure Bangla'
              : 'Auto';
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [transcripts]);

  // Gauge arc calculation (semicircle radius 72, circumference ~226)
  const clampedWpm = Math.min(180, Math.max(0, avgWpm));
  const arcTotal = Math.PI * 72; // ~226.2
  const arcFill = avgWpm > 0 ? (clampedWpm / 180) * arcTotal : arcTotal * 0.15;
  const percentile =
    avgWpm >= 130 ? 'Top 1%' : avgWpm >= 100 ? 'Top 5%' : avgWpm >= 75 ? 'Top 15%' : 'Active';

  function cellColor(count: number): string {
    if (count <= 0) return 'var(--bg-nav-active)';
    if (count < 100) return '#A8DDD3';
    if (count < 350) return '#4DA89A';
    if (count < 800) return '#167568';
    return '#0B4D44';
  }

  return (
    <div className="space-y-6">
      {/* Header + Underline Tab */}
      <div className="space-y-4">
        <h1 className="text-[24px] font-semibold tracking-tight">Insights</h1>
        <div className="border-b flex items-center gap-6" style={{ borderColor: 'var(--border-subtle)' }}>
          <span
            className="pb-2.5 text-[13.5px] font-semibold border-b-2"
            style={{
              borderColor: 'var(--text-primary)',
              color: 'var(--text-primary)',
            }}
          >
            Your Voispr
          </span>
        </div>
      </div>

      {/* Top 3-Column Bento Grid (matching Wispr Flow Insights) */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Column 1: Streak + 12-Week Activity Heatmap */}
        <div
          className="rounded-2xl border p-5 flex flex-col justify-between gap-5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[14px] font-medium">Streak</span>
              <span
                className="text-[12.5px] font-medium"
                style={{ color: 'var(--accent-primary)' }}
              >
                {currentStreak > 0 ? 'Welcome back' : 'Start today'}
              </span>
            </div>
            <div className="text-[30px] font-bold leading-tight tracking-tight">
              {currentStreak} {currentStreak === 1 ? 'day' : 'days'}
            </div>
            <div className="flex items-center justify-between text-[12px]">
              <span style={{ color: 'var(--text-muted)' }}>
                Longest: {longestStreak} {longestStreak === 1 ? 'day' : 'days'}
              </span>
              {hoveredDay && (
                <span className="font-mono-code text-[11px]" style={{ color: 'var(--accent-primary)' }}>
                  {hoveredDay.iso}: {hoveredDay.count.toLocaleString()}w
                </span>
              )}
            </div>
          </div>

          {/* 12-Week Heatmap */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-12 gap-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
              {heatmap.map((week, idx) => {
                const showMonth =
                  idx === 0 || week[0].month !== heatmap[idx - 1][0].month;
                return (
                  <span key={idx} className="truncate">
                    {showMonth ? week[0].month : ''}
                  </span>
                );
              })}
            </div>
            <div className="grid grid-cols-12 gap-1">
              {heatmap.map((week, wi) => (
                <div key={wi} className="flex flex-col gap-1">
                  {week.map((day) => (
                    <div
                      key={day.iso}
                      onMouseEnter={() => setHoveredDay({ iso: day.iso, count: day.count })}
                      onMouseLeave={() => setHoveredDay(null)}
                      title={`${day.iso}: ${day.count.toLocaleString()} words`}
                      className="aspect-square rounded-[3px] transition-transform duration-150 hover:scale-125 cursor-pointer"
                      style={{
                        backgroundColor: cellColor(day.count),
                        outline: day.isToday ? '1.5px solid var(--text-primary)' : 'none',
                        outlineOffset: '-1px',
                      }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Column 2: Words Dictated + Time Saved Stacked Cards */}
        <div className="flex flex-col gap-4">
          <div
            className="flex-1 rounded-2xl border p-5 flex items-center justify-between gap-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="space-y-1">
              <div className="text-[13.5px] font-medium">Words dictated</div>
              <div className="text-[30px] font-bold leading-tight tracking-tight">
                {totalWords.toLocaleString()}
              </div>
              <p className="text-[12px] max-w-[155px]" style={{ color: 'var(--text-muted)' }}>
                {wordsMilestone(totalWords)}
              </p>
            </div>

            {/* Minimal Editorial Book SVG */}
            <svg width="58" height="68" viewBox="0 0 58 68" fill="none" className="shrink-0">
              <rect
                x="10"
                y="6"
                width="40"
                height="54"
                rx="4"
                transform="rotate(-5 10 6)"
                fill="#EFE6FE"
                stroke="#18181A"
                strokeWidth="1.6"
              />
              <line x1="17" y1="19" x2="35" y2="17" stroke="#18181A" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="18" y1="26" x2="31" y2="25" stroke="#18181A" strokeWidth="1.5" strokeLinecap="round" />
              <circle cx="32" cy="42" r="9" fill="#F2B866" stroke="#18181A" strokeWidth="1.6" />
            </svg>
          </div>

          <div
            className="flex-1 rounded-2xl border p-5 flex items-center justify-between gap-3"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-[13.5px] font-medium">Time saved</span>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {totalDictations} dictations
                </span>
              </div>
              <div className="text-[30px] font-bold leading-tight tracking-tight">
                {savedDisplay}
              </div>
              <p className="text-[12px] max-w-[155px]" style={{ color: 'var(--text-muted)' }}>
                {timeSavedMilestone(savedMinutes)}
              </p>
            </div>

            {/* Minimal Editorial Vinyl Record SVG */}
            <svg width="68" height="58" viewBox="0 0 68 58" fill="none" className="shrink-0">
              <circle cx="44" cy="29" r="19" fill="#18181A" />
              <circle cx="44" cy="29" r="6" fill="#F2B866" />
              <rect
                x="4"
                y="6"
                width="42"
                height="46"
                rx="3"
                transform="rotate(-4 4 6)"
                fill="#E8724A"
                stroke="#18181A"
                strokeWidth="1.6"
              />
              <path d="M9 48 C18 32, 32 28, 44 38 L44 50 L9 50 Z" fill="#EFE6FE" />
            </svg>
          </div>
        </div>

        {/* Column 3: Tall Dark Forest-Green Dictation Speed Gauge */}
        <div
          className="rounded-2xl p-5 flex flex-col justify-between text-white"
          style={{ backgroundColor: '#0A362F' }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[14px] font-medium text-white/95">Dictation speed</span>
            <span className="text-[12.5px] font-medium text-[#7FD4C2]">{percentile}</span>
          </div>

          <div className="flex flex-col items-center justify-center py-4">
            <div className="relative w-[184px] h-[112px] flex items-end justify-center">
              <svg width="184" height="106" viewBox="0 0 184 106" className="overflow-visible">
                {/* Track arc */}
                <path
                  d="M 20 96 A 72 72 0 0 1 164 96"
                  fill="none"
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="14"
                  strokeLinecap="round"
                />
                {/* Filled mint arc (smoothly animated on mount) */}
                <path
                  d="M 20 96 A 72 72 0 0 1 164 96"
                  fill="none"
                  stroke="#9FDCD0"
                  strokeWidth="14"
                  strokeLinecap="round"
                  strokeDasharray={`${mounted ? arcFill : 0} ${arcTotal}`}
                  style={{ transition: 'stroke-dasharray 750ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                />
              </svg>

              <div className="absolute bottom-1 text-center">
                <div className="text-[36px] font-bold leading-none tracking-tight text-white">
                  {avgWpm > 0 ? avgWpm : '—'}
                </div>
                <div className="text-[12px] mt-1 text-white/70">Words per minute</div>
              </div>
            </div>
          </div>

          <div className="text-[11.5px] text-white/60 text-center">
            {avgWpm > 40
              ? `${(avgWpm / 40).toFixed(1)}× faster than average typing`
              : 'Dictate to measure your speaking speed'}
          </div>
        </div>
      </section>

      {/* Bottom Section: Across your Apps */}
      <section className="space-y-3 pt-1">
        <h2 className="text-[15px] font-semibold">Across your Apps</h2>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* App Distribution */}
          <div
            className="lg:col-span-2 rounded-2xl border p-5 space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="text-[14px] font-medium">See where you dictate</div>

            {appBreakdown.length === 0 ? (
              <div className="py-8 text-center text-[13px]" style={{ color: 'var(--text-muted)' }}>
                Dictate in Slack, VS Code, Chrome, or Gmail to unlock app insights.
              </div>
            ) : (
              <div className="space-y-3">
                {appBreakdown.map(([app, count]) => {
                  const max = appBreakdown[0][1] || 1;
                  const pct = Math.max(8, Math.round((count / max) * 100));
                  return (
                    <div key={app} className="space-y-1">
                      <div className="flex items-center justify-between text-[12.5px]">
                        <span className="font-medium">{app}</span>
                        <span className="font-mono-code text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                          {count} {count === 1 ? 'dictation' : 'dictations'}
                        </span>
                      </div>
                      <div
                        className="h-2 w-full rounded-full overflow-hidden"
                        style={{ backgroundColor: 'var(--bg-nav-active)' }}
                      >
                        <div
                          className="h-full rounded-full transition-all duration-700 ease-out"
                          style={{
                            width: `${mounted ? pct : 0}%`,
                            backgroundColor: 'var(--accent-primary)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Language Breakdown */}
          <div
            className="rounded-2xl border p-5 space-y-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="text-[14px] font-medium">Language mix</div>

            {langBreakdown.length === 0 ? (
              <div className="py-8 text-center text-[13px]" style={{ color: 'var(--text-muted)' }}>
                No sessions recorded yet.
              </div>
            ) : (
              <div className="space-y-3">
                {langBreakdown.map(([label, count]) => {
                  const total = transcripts.length || 1;
                  const pct = Math.round((count / total) * 100);
                  return (
                    <div key={label} className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="truncate">{label}</span>
                      <span
                        className="text-[11.5px] font-mono-code px-2 py-0.5 rounded-full shrink-0"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent-primary)',
                        }}
                      >
                        {pct}%
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
