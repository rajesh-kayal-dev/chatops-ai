"use client";
import { motion } from "framer-motion";
import type { AgentMode } from "./types";

interface ChatAgentToggleProps {
  mode: AgentMode;
  onChange: (mode: AgentMode) => void;
  size?: "sm" | "lg";
  reducedMotion?: boolean;
  /** Unique layoutId prefix so multiple toggles never clash. */
  layoutPrefix?: string;
}

/**
 * Reusable "Chat | Agent" segmented toggle with a sliding white pill.
 */
export function ChatAgentToggle({
  mode,
  onChange,
  size = "sm",
  reducedMotion = false,
  layoutPrefix = "chat-agent",
}: ChatAgentToggleProps) {
  const isLarge = size === "lg";
  const options: { value: AgentMode; label: string }[] = [
    { value: "chat", label: "Chat" },
    { value: "agent", label: "Agent" },
  ];

  return (
    <div
      role="radiogroup"
      aria-label="Workspace mode"
      className={
        isLarge
          ? "relative inline-grid grid-cols-2 rounded-2xl border border-[#e3dfd6] bg-[#efede6] p-1.5 shadow-[0_14px_38px_rgba(24,24,22,0.08)]"
          : "relative inline-grid grid-cols-2 rounded-xl border border-white/10 bg-[#2c2c29] p-1"
      }
    >
      {options.map((opt) => {
        const active = mode === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={[
              "relative z-10 cursor-pointer select-none whitespace-nowrap transition-colors",
              isLarge
                ? "min-w-[118px] px-7 py-3 text-[19px] font-medium tracking-[-0.01em] sm:min-w-[144px] sm:px-9 sm:py-3.5 sm:text-[21px]"
                : "px-4 py-1.5 text-sm font-medium",
              isLarge
                ? active
                  ? "text-[#1a1a18]"
                  : "text-[#6d6a63]"
                : active
                  ? "text-[#1a1a18]"
                  : "text-[#a8a7a1] hover:text-[#ecebe6]",
            ].join(" ")}
          >
            {active && (
              <motion.span
                layoutId={`${layoutPrefix}-pill`}
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 360, damping: 30 }
                }
                className={
                  isLarge
                    ? "absolute inset-0 -z-10 rounded-xl bg-white shadow-[0_2px_10px_rgba(0,0,0,0.08)]"
                    : "absolute inset-0 -z-10 rounded-lg bg-[#f4f3ef] shadow-sm"
                }
              />
            )}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
