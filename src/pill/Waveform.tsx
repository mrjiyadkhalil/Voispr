import { useEffect, useRef } from 'react';

/**
 * 9-bar organic 60fps audio waveform visualizer matching DESIGN.md Section 2.4.
 * - Symmetric bell-curve weighting with subtle per-bar phase offset
 * - Exponential decay interpolation (`current += (target - current) * 0.35`)
 * - Strictly stops `requestAnimationFrame` when `active === false` (Guardrail G5)
 * - Respects `prefers-reduced-motion: reduce`
 */

const BAR_WEIGHTS = [0.35, 0.55, 0.78, 0.92, 1.0, 0.92, 0.78, 0.55, 0.35];
const BAR_PHASES = [0.0, 0.55, 1.1, 1.65, 2.2, 2.75, 3.3, 3.85, 4.4];
const MIN_H = 4;
const MAX_H = 22;

interface WaveformProps {
  active: boolean;
  levelRef: React.MutableRefObject<number>;
}

export function Waveform({ active, levelRef }: WaveformProps) {
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const heightsRef = useRef<number[]>(BAR_WEIGHTS.map(() => MIN_H));

  useEffect(() => {
    if (!active) {
      heightsRef.current = BAR_WEIGHTS.map(() => MIN_H);
      for (const el of barRefs.current) {
        if (el) el.style.height = `${MIN_H}px`;
      }
      return;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      barRefs.current.forEach((el, idx) => {
        if (el) {
          el.style.height = `${Math.round(MIN_H + BAR_WEIGHTS[idx] * 10)}px`;
        }
      });
      return;
    }

    let rafId = 0;
    const startTs = performance.now();

    const tick = (now: number) => {
      const t = (now - startTs) / 1000;
      const rms = levelRef.current;

      for (let i = 0; i < BAR_WEIGHTS.length; i++) {
        // Gentle organic wave modulation so speech feels fluid like liquid motion
        const ripple = 0.82 + 0.18 * Math.sin(t * 7.5 + BAR_PHASES[i]);
        const ambientBreath = 0.06 * (0.5 + 0.5 * Math.sin(t * 3.2 + BAR_PHASES[i]));
        const energy = Math.min(1, rms * ripple + ambientBreath);
        const target = MIN_H + energy * BAR_WEIGHTS[i] * (MAX_H - MIN_H);

        const next = heightsRef.current[i] + (target - heightsRef.current[i]) * 0.35;
        heightsRef.current[i] = next;

        const el = barRefs.current[i];
        if (el) {
          el.style.height = `${next.toFixed(1)}px`;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [active, levelRef]);

  return (
    <div
      className="flex items-center justify-center gap-[3px] h-[22px]"
      aria-label="Live audio waveform"
    >
      {BAR_WEIGHTS.map((_, idx) => (
        <span
          key={idx}
          ref={(el) => {
            barRefs.current[idx] = el;
          }}
          className="w-[3px] rounded-full bg-[#FAF9F5] will-change-[height]"
          style={{ height: `${MIN_H}px` }}
        />
      ))}
    </div>
  );
}
