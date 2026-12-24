"use client";

import { useEffect, useRef } from "react";

interface Snowflake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftX: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  opacity: number;
}

export function SnowfallBackground({
  theme = "dark",
}: {
  theme?: "dark" | "light";
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let width = 0;
    let height = 0;
    let rafId = 0;
    let lastTime = 0;
    let flakes: Snowflake[] = [];

    const createFlake = (randomY: boolean): Snowflake => {
      const depth = Math.random();
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -8 - Math.random() * 24,
        r: 0.45 + depth * 0.95,
        speedY: 8 + depth * 14,
        driftX: (Math.random() - 0.5) * 4,
        swayAmp: 4 + Math.random() * 8,
        swayFreq: 0.22 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
        opacity: 0.12 + depth * 0.34,
      };
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(rect.width, 1);
      height = Math.max(rect.height, 1);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = Math.min(
        60,
        Math.max(26, Math.floor((width * height) / 28000))
      );
      if (flakes.length === 0) {
        flakes = Array.from({ length: targetCount }, () => createFlake(true));
      } else if (flakes.length < targetCount) {
        while (flakes.length < targetCount) {
          flakes.push(createFlake(true));
        }
      } else if (flakes.length > targetCount) {
        flakes = flakes.slice(0, targetCount);
      }
    };

    const draw = (timeSec: number, dt: number) => {
      ctx.clearRect(0, 0, width, height);
      const isLight = theme === "light";

      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        if (!reducedMotion) {
          f.y += f.speedY * dt;
          f.x += f.driftX * dt;

          if (f.y > height + 12) {
            flakes[i] = createFlake(false);
            continue;
          }
          if (f.x < -16) f.x = width + 12;
          else if (f.x > width + 16) f.x = -12;
        }

        const sway = reducedMotion
          ? 0
          : Math.sin(timeSec * f.swayFreq + f.phase) * f.swayAmp;
        const drawX = f.x + sway;
        const alpha = isLight ? f.opacity * 0.55 : f.opacity;

        ctx.beginPath();
        ctx.arc(drawX, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = isLight
          ? `rgba(82, 82, 76, ${alpha.toFixed(3)})`
          : `rgba(242, 241, 235, ${alpha.toFixed(3)})`;
        ctx.fill();
      }
    };

    resize();
    window.addEventListener("resize", resize);

    const frame = (now: number) => {
      const timeSec = now * 0.001;
      const dt = lastTime === 0 ? 0.016 : Math.min((now - lastTime) * 0.001, 0.05);
      lastTime = now;
      draw(timeSec, dt);
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.removeEventListener("resize", resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="snowfall-bg-canvas"
    />
  );
}
