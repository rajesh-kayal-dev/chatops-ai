"use client";

import { useEffect, useState } from "react";

/**
 * Smoothly animates a progress value toward `target`.
 * - Never jumps instantly on large server updates.
 * - Never goes backwards.
 * - Caps at 99 until `done` is true, reaching 100 only when ready.
 */
export function useSmoothProgress(target: number, done: boolean): number {
  const safeTarget = done
    ? 100
    : Math.max(0, Math.min(99, Number.isFinite(target) ? target : 0));

  const [display, setDisplay] = useState<number>(() =>
    done ? 100 : Math.min(safeTarget, 8)
  );

  useEffect(() => {
    if (done) {
      setDisplay(100);
      return;
    }

    const timer = window.setInterval(() => {
      setDisplay((prev) => {
        if (prev >= safeTarget) return prev;
        const delta = safeTarget - prev;
        const step = delta > 20 ? 3 : delta > 8 ? 2 : 1;
        return Math.min(safeTarget, prev + step);
      });
    }, 80);

    return () => window.clearInterval(timer);
  }, [safeTarget, done]);

  return Math.max(0, Math.min(100, Math.round(display)));
}
