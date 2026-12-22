"use client";
import { useEffect, useRef } from "react";

export function Ribbon() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext("2d");
    if (!node || !ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0, phase = 0;
    const draw = () => {
      const width = node.width = node.clientWidth, height = node.height = node.clientHeight;
      ctx.clearRect(0, 0, width, height);
      const start = width * .02, span = width * .96, base = height * .53;
      for (let strand = 0; strand < 30; strand++) {
        const u = strand / 29 * 2 - 1;
        const gradient = ctx.createLinearGradient(start, base, start + span, base);
        gradient.addColorStop(0, "rgba(108,76,224,.6)"); gradient.addColorStop(.5, "rgba(156,124,255,.8)"); gradient.addColorStop(1, "rgba(59,130,246,.35)");
        ctx.strokeStyle = gradient; ctx.lineWidth = 1.2; ctx.beginPath();
        for (let step = 0; step <= 150; step++) {
          const t = step / 150;
          const arch = -Math.sin(t * Math.PI * 1.35) * height * .13;
          const peak = -Math.pow(Math.sin(Math.max(0, (t - .42) / .58) * Math.PI), 1.45) * height * .27;
          const dip = Math.exp(-Math.pow((t - .46) / .14, 2)) * height * .05;
          const motion = Math.sin(t * 5 - phase + strand / 29 * .35) * 14 + Math.cos(t * 3 + phase * .7) * 8;
          const twist = (t - .47) * 3.25 + Math.sin(phase * .6) * .12;
          const spread = height * .145 * (.13 + .87 * Math.abs(Math.sin(twist)));
          const x = start + span * t, y = base + arch + peak + dip + motion + u * spread * Math.cos(twist);
          if (step) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
      phase += .014;
      if (!reduced.matches && !document.hidden) frame = requestAnimationFrame(draw);
    };
    const resume = () => { cancelAnimationFrame(frame); draw(); };
    draw(); window.addEventListener("resize", resume); document.addEventListener("visibilitychange", resume);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("resize", resume); document.removeEventListener("visibilitychange", resume); };
  }, []);
  return <canvas className="ribbon-canvas" ref={canvas} aria-hidden="true" />;
}

export function VoiceOrb({ speaking }: { speaking: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d"); if (!ctx) return;
    let frame = 0, angle = 0;
    const points = Array.from({ length: 760 }, (_, index) => { const theta = Math.PI * 2 * index / ((1 + Math.sqrt(5)) / 2); const phi = Math.acos(1 - 2 * (index + .5) / 760); return { x: Math.cos(theta) * Math.sin(phi), y: Math.sin(theta) * Math.sin(phi), z: Math.cos(phi) }; });
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = () => {
      ctx.clearRect(0, 0, 320, 320);
      for (const p of points) {
        const x = (p.x * Math.cos(angle) - p.z * Math.sin(angle)) * 102;
        const z = (p.z * Math.cos(angle) + p.x * Math.sin(angle)) * 102;
        const scale = 340 / (470 + z);
        ctx.beginPath(); ctx.arc(160 + x * scale, 160 + p.y * 102 * scale, 1.5, 0, Math.PI * 2);
        ctx.fillStyle = speaking ? "rgba(236,72,153,.8)" : "rgba(135,145,235,.8)"; ctx.fill();
      }
      angle += .006; if (!reduced) frame = requestAnimationFrame(draw);
    };
    draw(); return () => cancelAnimationFrame(frame);
  }, [speaking]);
  return <canvas width={320} height={320} ref={canvas} aria-hidden="true" />;
}
