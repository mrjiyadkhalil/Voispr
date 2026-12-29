/**
 * Subtle, zero-dependency Web Audio API tactile cues (< 60ms) inspired by Wispr Flow.
 * Never blocks UI and fails silently if WebView audio context is unavailable.
 */

let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  startFreq: number,
  endFreq: number,
  durationSec: number,
  peakGain: number,
  type: OscillatorType = 'sine',
) {
  const ctx = getContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.01);
}

export function playStartCue(enabled: boolean) {
  if (!enabled) return;
  playTone(520, 680, 0.055, 0.045, 'sine');
}

export function playStopCue(enabled: boolean) {
  if (!enabled) return;
  playTone(560, 420, 0.05, 0.04, 'sine');
}

export function playPastedCue(enabled: boolean) {
  if (!enabled) return;
  playTone(660, 880, 0.06, 0.035, 'triangle');
}

export function playCancelCue(enabled: boolean) {
  if (!enabled) return;
  playTone(300, 190, 0.055, 0.04, 'sine');
}
