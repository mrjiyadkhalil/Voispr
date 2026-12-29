import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Mic, RotateCcw, Settings, Sparkles, Square, X } from 'lucide-react';
import { api, onAudioLevel, onDictationState, onSettingsUpdated } from '../lib/tauri';
import type { AppSettings, DictationStatePayload } from '../lib/types';
import { playCancelCue, playPastedCue, playStartCue, playStopCue } from './sounds';
import { Waveform } from './Waveform';

function shortLangBadge(mode: string): string {
  switch (mode) {
    case 'BANGLISH_BN_EN':
      return 'BN+EN';
    case 'ENGLISH_ONLY':
      return 'EN';
    case 'PURE_BANGLA':
      return 'বাংলা';
    default:
      return 'AUTO';
  }
}

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function PillApp() {
  const [state, setState] = useState<DictationStatePayload>({ phase: 'idle' });
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [hovered, setHovered] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const levelRef = useRef(0);
  const prevPhaseRef = useRef<DictationStatePayload['phase']>('idle');
  const errorDismissTimerRef = useRef<number | null>(null);

  // Hydrate initial state & settings + subscribe to Rust events
  useEffect(() => {
    void Promise.all([api.getDictationState(), api.getSettings()])
      .then(([st, cfg]) => {
        setState(st);
        setSettings(cfg);
      })
      .catch(() => {});

    const unsubState = onDictationState((payload) => {
      setState(payload);
      if (payload.phase !== 'listening') {
        levelRef.current = 0;
      }
    });
    const unsubLevel = onAudioLevel((rms) => {
      levelRef.current = rms;
    });
    const unsubSettings = onSettingsUpdated((cfg) => setSettings(cfg));

    return () => {
      void unsubState.then((fn) => fn());
      void unsubLevel.then((fn) => fn());
      void unsubSettings.then((fn) => fn());
    };
  }, []);

  // Subtle audio feedback cues on phase transitions
  useEffect(() => {
    const prev = prevPhaseRef.current;
    const next = state.phase;
    prevPhaseRef.current = next;
    const cuesOn = settings?.soundCues ?? true;

    if (prev !== 'listening' && next === 'listening') {
      playStartCue(cuesOn);
    } else if (prev === 'listening' && next === 'processing') {
      playStopCue(cuesOn);
    } else if (prev === 'listening' && next === 'idle') {
      playCancelCue(cuesOn);
    } else if (next === 'pasted') {
      playPastedCue(cuesOn);
    }
  }, [state.phase, settings?.soundCues]);

  // Live elapsed seconds counter for Hands-Free listening
  useEffect(() => {
    if (state.phase !== 'listening' || state.mode !== 'hands_free') {
      setElapsedSec(0);
      return;
    }
    const update = () => {
      const diff = Math.max(0, Math.floor((Date.now() - state.startedAtMs) / 1000));
      setElapsedSec(diff);
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [state]);

  // Auto-dismiss Error pill after 4s unless hovered
  useEffect(() => {
    if (errorDismissTimerRef.current) {
      window.clearTimeout(errorDismissTimerRef.current);
      errorDismissTimerRef.current = null;
    }
    if (state.phase === 'error' && !hovered) {
      errorDismissTimerRef.current = window.setTimeout(() => {
        void api.cancelDictation();
      }, 4000);
    }
    return () => {
      if (errorDismissTimerRef.current) {
        window.clearTimeout(errorDismissTimerRef.current);
      }
    };
  }, [state.phase, hovered]);

  // Expand/collapse native pill window smoothly on hover in Idle state
  function handleMouseEnter() {
    setHovered(true);
    if (state.phase === 'idle') {
      void api.setPillExpanded(true);
    }
  }

  function handleMouseLeave() {
    setHovered(false);
    if (state.phase === 'idle') {
      void api.setPillExpanded(false);
    }
  }

  function handleContextMenu(e: React.MouseEvent) {
    e.preventDefault();
    if (state.phase === 'idle') {
      setHovered(false);
      void api.hidePillTemporarily(60);
    }
  }

  async function handleCycleLanguage(e: React.MouseEvent) {
    e.stopPropagation();
    try {
      await api.cycleLanguageMode();
    } catch {
      // Ignore transient IPC error
    }
  }

  const activeLang =
    state.phase === 'listening' || state.phase === 'processing'
      ? state.languageMode
      : (settings?.languageMode ?? 'BANGLISH_BN_EN');

  const isAuthError =
    state.phase === 'error' &&
    (state.code === 'MISSING_API_KEY' || state.code === 'INVALID_API_KEY');

  const isOfflineWarn =
    state.phase === 'error' && state.code === 'NETWORK_OFFLINE';

  // State 1: Idle Resting (Wispr Flow ultra-slim hairline capsule)
  if (state.phase === 'idle' && !hovered) {
    return (
      <div
        className="w-screen h-screen flex items-end justify-center pb-2.5 select-none"
        onMouseEnter={handleMouseEnter}
        onContextMenu={handleContextMenu}
      >
        <div
          className="pill-spring w-[44px] h-[6px] rounded-full cursor-pointer"
          style={{
            backgroundColor: 'rgba(17, 17, 19, 0.72)',
            border: '1px solid rgba(255, 255, 255, 0.22)',
            boxShadow: '0 2px 10px rgba(0, 0, 0, 0.32)',
          }}
        />
      </div>
    );
  }

  // State 2: Hover (from Idle)
  if (state.phase === 'idle' && hovered) {
    return (
      <div
        className="w-screen h-screen flex items-center justify-center select-none"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onContextMenu={handleContextMenu}
      >
        <div
          onClick={() => void api.startHandsFree()}
          title="Click to dictate hands-free · Right-click to hide for 1 hour"
          className="pill-spring flex items-center gap-2.5 h-[34px] px-3 rounded-full cursor-pointer"
          style={{
            backgroundColor: 'rgba(18, 18, 21, 0.90)',
            backdropFilter: 'blur(18px) saturate(160%)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            boxShadow:
              '0 10px 30px -6px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.10)',
            color: '#FAF9F5',
          }}
        >
          <Mic className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0" />
          <span className="text-[11.5px] font-medium whitespace-nowrap text-[#FAF9F5]/90">
            Click to dictate
          </span>
          <button
            type="button"
            onClick={(e) => void handleCycleLanguage(e)}
            title="Switch dictation language mode"
            className="text-[10.5px] font-mono px-1.5 py-0.5 rounded-full cursor-pointer transition-colors"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.12)',
              color: '#FAF9F5',
            }}
          >
            {shortLangBadge(activeLang)}
          </button>
        </div>
      </div>
    );
  }

  // States 3–7: Active Pill Capsules
  return (
    <div
      className="w-screen h-screen flex items-center justify-center select-none"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div
        className="pill-spring flex items-center gap-2.5 px-3.5 rounded-full"
        style={{
          height: state.phase === 'listening' && state.mode === 'hands_free' ? '40px' : '38px',
          backgroundColor: 'rgba(18, 18, 21, 0.91)',
          backdropFilter: 'blur(18px) saturate(160%)',
          border:
            state.phase === 'pasted'
              ? '1px solid rgba(52, 211, 153, 0.45)'
              : state.phase === 'error'
                ? isOfflineWarn
                  ? '1px solid rgba(251, 191, 36, 0.45)'
                  : '1px solid rgba(248, 113, 113, 0.45)'
                : '1px solid rgba(255, 255, 255, 0.14)',
          boxShadow:
            state.phase === 'pasted'
              ? '0 10px 28px -6px rgba(16, 185, 129, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.10)'
              : '0 10px 30px -6px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.10)',
          color: '#FAF9F5',
        }}
      >
        {/* State 3: Listening — Push-to-Talk */}
        {state.phase === 'listening' && state.mode === 'push_to_talk' && (
          <>
            <span className="w-2 h-2 rounded-full bg-[#EF4444] animate-pulse shrink-0" />
            <Waveform active levelRef={levelRef} />
            <span className="text-[10.5px] font-mono text-[#FAF9F5]/70 pl-0.5">
              {shortLangBadge(activeLang)}
            </span>
          </>
        )}

        {/* State 4: Listening — Hands-Free Locked */}
        {state.phase === 'listening' && state.mode === 'hands_free' && (
          <>
            <button
              type="button"
              onClick={() => void api.cancelDictation()}
              title="Cancel dictation (Esc)"
              className="w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition-colors hover:bg-white/20"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.10)' }}
            >
              <X className="w-3.5 h-3.5 text-[#FAF9F5]/85" />
            </button>

            <Waveform active levelRef={levelRef} />

            <span className="text-[11px] font-mono tabular-nums text-[#FAF9F5]/70 min-w-[30px] text-center">
              {formatElapsed(elapsedSec)}
            </span>

            <button
              type="button"
              onClick={(e) => void handleCycleLanguage(e)}
              title="Switch dictation language mode"
              className="text-[10px] font-mono px-1.5 py-0.5 rounded-full cursor-pointer hover:bg-white/20"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.10)' }}
            >
              {shortLangBadge(activeLang)}
            </button>

            <button
              type="button"
              onClick={() => void api.stopDictation()}
              title="Stop & Paste"
              className="w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition-colors"
              style={{ backgroundColor: '#14B8A6', color: '#0A2E2A' }}
            >
              <Square className="w-3 h-3 fill-current" />
            </button>
          </>
        )}

        {/* State 5: Processing / Polishing */}
        {state.phase === 'processing' && (
          <>
            <Sparkles className="w-3.5 h-3.5 text-[#C4B5FD] shrink-0" />
            <div className="flex items-center gap-1 px-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#C4B5FD] voispr-dot-1" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#C4B5FD] voispr-dot-2" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#C4B5FD] voispr-dot-3" />
            </div>
            <span className="text-[12px] font-medium text-[#FAF9F5]/90 whitespace-nowrap">
              Polishing…
            </span>
            <button
              type="button"
              onClick={() => void api.cancelDictation()}
              title="Cancel processing (Esc)"
              className="w-5 h-5 rounded-full flex items-center justify-center cursor-pointer hover:bg-white/20"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.10)' }}
            >
              <X className="w-3 h-3 text-[#FAF9F5]/80" />
            </button>
          </>
        )}

        {/* State 6: Success / Pasted */}
        {state.phase === 'pasted' && (
          <>
            <span className="w-5 h-5 rounded-full bg-emerald-500/20 flex items-center justify-center">
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            </span>
            <span className="text-[12px] font-medium text-emerald-300 whitespace-nowrap">
              Pasted
            </span>
            <span className="text-[11px] font-mono text-[#FAF9F5]/65">
              {(state.latencyMs / 1000).toFixed(1)}s
            </span>
          </>
        )}

        {/* State 7: Error / Offline */}
        {state.phase === 'error' && (
          <>
            <AlertTriangle
              className={`w-3.5 h-3.5 shrink-0 ${
                isOfflineWarn ? 'text-amber-400' : 'text-rose-400'
              }`}
            />
            <span className="text-[11.5px] font-medium max-w-[150px] truncate">
              {isOfflineWarn ? 'Offline — audio saved' : state.message}
            </span>

            {isAuthError && (
              <button
                type="button"
                onClick={() => {
                  void api.openDashboardSection('settings');
                  void api.cancelDictation();
                }}
                className="inline-flex items-center gap-1 text-[10.5px] font-medium px-2 py-0.5 rounded-full cursor-pointer"
                style={{ backgroundColor: 'rgba(255, 255, 255, 0.15)' }}
              >
                <Settings className="w-3 h-3" /> Setup
              </button>
            )}

            {!isAuthError && state.canRetry && state.transcriptId && (
              <button
                type="button"
                onClick={() => {
                  if (state.transcriptId) {
                    void api.retryTranscript(state.transcriptId);
                  }
                }}
                className="inline-flex items-center gap-1 text-[10.5px] font-medium px-2 py-0.5 rounded-full cursor-pointer"
                style={{ backgroundColor: 'rgba(255, 255, 255, 0.15)' }}
              >
                <RotateCcw className="w-3 h-3" /> Retry
              </button>
            )}

            <button
              type="button"
              onClick={() => void api.cancelDictation()}
              title="Dismiss"
              className="w-5 h-5 rounded-full flex items-center justify-center cursor-pointer hover:bg-white/20"
              style={{ backgroundColor: 'rgba(255, 255, 255, 0.10)' }}
            >
              <X className="w-3 h-3 text-[#FAF9F5]/80" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
