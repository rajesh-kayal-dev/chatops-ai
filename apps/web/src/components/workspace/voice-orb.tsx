"use client";

import { useEffect, useRef } from "react";

export function VoiceOrb({ speaking }: { speaking: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;

    let frame = 0;
    let angle = 0;
    const points = Array.from({ length: 760 }, (_, index) => {
      const theta = Math.PI * 2 * index / ((1 + Math.sqrt(5)) / 2);
      const phi = Math.acos(1 - 2 * (index + 0.5) / 760);
      return { x: Math.cos(theta) * Math.sin(phi), y: Math.sin(theta) * Math.sin(phi), z: Math.cos(phi) };
    });
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const draw = () => {
      context.clearRect(0, 0, 320, 320);
      for (const point of points) {
        const x = (point.x * Math.cos(angle) - point.z * Math.sin(angle)) * 102;
        const z = (point.z * Math.cos(angle) + point.x * Math.sin(angle)) * 102;
        const scale = 340 / (470 + z);
        context.beginPath();
        context.arc(160 + x * scale, 160 + point.y * 102 * scale, 1.5, 0, Math.PI * 2);
        context.fillStyle = speaking ? "rgba(236,72,153,.8)" : "rgba(135,145,235,.8)";
        context.fill();
      }
      angle += 0.006;
      if (!reducedMotion) frame = requestAnimationFrame(draw);
    };

    draw();
    return () => cancelAnimationFrame(frame);
  }, [speaking]);

  return <canvas width={320} height={320} ref={canvas} aria-hidden="true" />;
}
