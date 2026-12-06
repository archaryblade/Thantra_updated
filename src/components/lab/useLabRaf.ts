import { useEffect, useRef } from 'react';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Reusable requestAnimationFrame loop that:
 * - only runs when `active` is true
 * - automatically pauses when `document.hidden` is true (visibilitychange)
 * - skips decorative continuous ticking when `respectReducedMotion && prefersReducedMotion()`
 * - guarantees cancellation on unmount
 */
export function useLabRaf(
  active: boolean,
  onFrame: (dt: number, now: number) => void,
  options?: { respectReducedMotion?: boolean }
): void {
  const cbRef = useRef(onFrame);
  cbRef.current = onFrame;
  const respectReduced = options?.respectReducedMotion ?? true;

  useEffect(() => {
    if (!active) return;
    if (respectReduced && prefersReducedMotion()) return;

    let rafId = 0;
    let last = performance.now();
    let hidden = typeof document !== 'undefined' ? document.hidden : false;

    const tick = (now: number) => {
      if (hidden) {
        rafId = 0;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      cbRef.current(dt, now);
      rafId = requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      hidden = document.hidden;
      if (!hidden && rafId === 0) {
        last = performance.now();
        rafId = requestAnimationFrame(tick);
      } else if (hidden && rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    if (!hidden) {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [active, respectReduced]);
}
