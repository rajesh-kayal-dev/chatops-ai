"use client";

import { useEffect, useMemo, useRef } from "react";
import type { VoiceCallState } from "./types";

interface GlobePoint {
  x: number;
  y: number;
  z: number;
}

function createGlobePoints(count = 640): GlobePoint[] {
  const pts: GlobePoint[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    pts.push({
      x: Math.cos(theta) * r,
      y,
      z: Math.sin(theta) * r,
    });
  }
  return pts;
}

interface VoiceOrbProps {
  callState: VoiceCallState;
  analyserRef: React.RefObject<AnalyserNode | null>;
  freqDataRef: React.RefObject<Uint8Array<ArrayBuffer> | null>;
  onTap: () => void;
}

export function VoiceOrb({
  callState,
  analyserRef,
  freqDataRef,
  onTap,
}: VoiceOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<VoiceCallState>(callState);
  stateRef.current = callState;

  const points = useMemo(() => createGlobePoints(640), []);

  useEffect(() => {
    let rafId = 0;
    let angle = 0;
    let pulsePhase = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          let level = 0;
          if (analyserRef.current && freqDataRef.current) {
            analyserRef.current.getByteFrequencyData(freqDataRef.current);
            let sum = 0;
            for (let i = 0; i < freqDataRef.current.length; i += 1) {
              sum += freqDataRef.current[i];
            }
            level = sum / (freqDataRef.current.length * 255);
          }

          const s = stateRef.current;
          const simulatedAudio =
            s === "SPEAKING" ||
            s === "GREETING_PLAYING" ||
            s === "LOADING_GREETING"
              ? 0.18 + Math.abs(Math.sin(pulsePhase * 2.1)) * 0.22
              : 0;
          const energy = Math.max(level, simulatedAudio);

          const speed =
            s === "PROCESSING" || s === "LOADING_GREETING"
              ? 0.026
              : s === "SPEAKING" || s === "GREETING_PLAYING"
              ? 0.018 + energy * 0.02
              : s === "LISTENING"
              ? 0.009 + energy * 0.025
              : 0.003;

          angle += speed;
          pulsePhase += 0.04;

          const cosA = Math.cos(angle);
          const sinA = Math.sin(angle);
          const cx = w / 2;
          const cy = h / 2;
          const baseRadius = Math.min(w, h) * (0.37 + energy * 0.055);

          // Soft inner glow
          const glow = ctx.createRadialGradient(
            cx,
            cy,
            baseRadius * 0.2,
            cx,
            cy,
            baseRadius * 1.18
          );
          if (s === "MUTED" || s === "ENDED") {
            glow.addColorStop(0, "rgba(100, 116, 139, 0.10)");
            glow.addColorStop(1, "rgba(7, 11, 15, 0)");
          } else {
            glow.addColorStop(0, "rgba(56, 189, 248, 0.18)");
            glow.addColorStop(0.6, "rgba(59, 130, 246, 0.06)");
            glow.addColorStop(1, "rgba(7, 11, 15, 0)");
          }
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(cx, cy, baseRadius * 1.18, 0, Math.PI * 2);
          ctx.fill();

          for (let i = 0; i < points.length; i += 1) {
            const pt = points[i];
            const wave =
              1 +
              energy *
                0.14 *
                Math.sin(pt.y * 5 + pulsePhase + i * 0.05);
            const rx = (pt.x * cosA - pt.z * sinA) * wave;
            const rz = (pt.x * sinA + pt.z * cosA) * wave;
            const ry = pt.y * wave;

            const depth = (rz + 1.5) / 2.5;
            const px = cx + rx * baseRadius;
            const py = cy + ry * baseRadius;
            const alpha = Math.max(0.1, Math.min(0.95, depth));

            ctx.fillStyle =
              s === "MUTED" || s === "ENDED"
                ? `rgba(148, 163, 184, ${alpha * 0.55})`
                : `rgba(103, 212, 255, ${alpha})`;
            ctx.beginPath();
            ctx.arc(px, py, 0.9 + depth * 1.35, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [points, analyserRef, freqDataRef]);

  return (
    <button
      type="button"
      onClick={onTap}
      aria-label="Toggle voice listening"
      className="group relative flex h-56 w-56 items-center justify-center rounded-full border-0 bg-transparent p-0 transition-transform duration-300 hover:scale-[1.02] active:scale-[0.98] sm:h-64 sm:w-64"
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-4 rounded-full border transition-opacity duration-500 ${
          callState === "LISTENING" ||
          callState === "SPEAKING" ||
          callState === "GREETING_PLAYING"
            ? "border-sky-400/25 opacity-100"
            : "border-white/10 opacity-40"
        }`}
      />
      <canvas
        ref={canvasRef}
        width={380}
        height={380}
        aria-hidden="true"
        className="pointer-events-none h-full w-full"
      />
    </button>
  );
}
