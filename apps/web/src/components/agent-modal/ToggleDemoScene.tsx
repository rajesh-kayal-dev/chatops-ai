"use client";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AnimatedCursor } from "./AnimatedCursor";
import type { AgentMode } from "./types";

interface ToggleDemoSceneProps {
  isPlaying: boolean;
  reducedMotion: boolean;
}

/**
 * Scene 1: Shows the "Chat | Agent" pill toggle while a cursor glides
 * from "Chat" to "Agent", clicks, and slides the white pill across.
 */
export function ToggleDemoScene({
  isPlaying,
  reducedMotion,
}: ToggleDemoSceneProps) {
  const [mode, setMode] = useState<AgentMode>("chat");
  const [cursorStep, setCursorStep] = useState<0 | 1 | 2>(0);
  const [clicking, setClicking] = useState(false);

  useEffect(() => {
    if (reducedMotion) {
      setMode("agent");
      setCursorStep(2);
      setClicking(false);
      return;
    }
    if (!isPlaying) return;

    const t1 = window.setTimeout(() => setCursorStep(1), 520);
    const t2 = window.setTimeout(() => {
      setClicking(true);
      setMode("agent");
    }, 1250);
    const t3 = window.setTimeout(() => {
      setClicking(false);
      setCursorStep(2);
    }, 1520);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [isPlaying, reducedMotion]);

  // Cursor coords relative to the 300px toggle wrapper.
  const cursorX = cursorStep === 0 ? 78 : 228;
  const cursorY = cursorStep === 0 ? 44 : 42;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={reducedMotion ? { duration: 0 } : { duration: 0.35, ease: "easeOut" }}
      className="flex h-full w-full items-center justify-center px-4"
    >
      <div className="relative flex w-[300px] max-w-full justify-center">
        <div className="relative grid w-full grid-cols-2 rounded-2xl border border-[#e3dfd6] bg-[#eceae2] p-1.5 shadow-[0_18px_42px_rgba(24,24,22,0.08)]">
          {/* Sliding white active pill */}
          <motion.span
            aria-hidden="true"
            animate={{ x: mode === "chat" ? "0%" : "100%" }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 360, damping: 29 }
            }
            className="absolute inset-y-1.5 left-1.5 w-[calc(50%-6px)] rounded-xl bg-white shadow-[0_2px_10px_rgba(0,0,0,0.09)]"
          />

          <span
            className={`relative z-10 py-3.5 text-center text-[19px] font-medium tracking-[-0.01em] transition-colors ${
              mode === "chat" ? "text-[#191917]" : "text-[#6d6a63]"
            }`}
          >
            Chat
          </span>
          <span
            className={`relative z-10 py-3.5 text-center text-[19px] font-medium tracking-[-0.01em] transition-colors ${
              mode === "agent" ? "text-[#191917]" : "text-[#6d6a63]"
            }`}
          >
            Agent
          </span>
        </div>

        <AnimatedCursor
          x={cursorX}
          y={cursorY}
          clicking={clicking}
          reducedMotion={reducedMotion}
        />
      </div>
    </motion.div>
  );
}
