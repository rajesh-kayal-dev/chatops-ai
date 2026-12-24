"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Pause, Play, X } from "lucide-react";
import { AgentDemoStage } from "./AgentDemoStage";
import { AGENT_BENEFITS, type AgentModalProps } from "./types";

/**
 * Centered Agent onboarding modal with a looping animated preview on top
 * and dark editorial copy + actions below. Closes on Esc and overlay click.
 */
export function AgentModal({ isOpen, onClose, onTryAgent }: AgentModalProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isPlaying, setIsPlaying] = useState(true);

  // Reset playback whenever the modal opens
  useEffect(() => {
    if (isOpen) {
      setIsPlaying(!prefersReducedMotion);
    }
  }, [isOpen, prefersReducedMotion]);

  // Close on Escape key while open
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/72 p-4 backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.2 }}
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-labelledby="agent-modal-title"
        >
          <motion.div
            onClick={(event) => event.stopPropagation()}
            initial={
              prefersReducedMotion
                ? false
                : { opacity: 0, scale: 0.96, y: 12 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.97, y: 8 }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 320, damping: 28 }
            }
            className="relative w-full max-w-[660px] overflow-hidden rounded-2xl border border-white/10 bg-[#262624] shadow-[0_28px_80px_rgba(0,0,0,0.55)]"
          >
            {/* Top-right Close button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="absolute right-3.5 top-3.5 z-40 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-[#6b6a65]/80 text-white transition-colors hover:bg-[#52514d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <X className="h-4 w-4 stroke-[2.2]" />
            </button>

            {/* Light animated preview panel */}
            <div className="relative">
              <AgentDemoStage
                isPlaying={isPlaying}
                reducedMotion={prefersReducedMotion}
              />

              {/* Bottom-right Pause / Play button */}
              <button
                type="button"
                onClick={() => setIsPlaying((prev) => !prev)}
                aria-label={isPlaying ? "Pause animation" : "Play animation"}
                title={isPlaying ? "Pause" : "Play"}
                className="absolute bottom-3.5 right-3.5 z-40 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-[#6b6a65]/80 text-white transition-colors hover:bg-[#52514d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f1f1d]"
              >
                {isPlaying ? (
                  <Pause className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current pl-0.5" />
                )}
              </button>
            </div>

            {/* Dark content & action footer */}
            <div className="bg-[#262624] px-6 pb-6 pt-6 text-[#ecebe6] sm:px-7">
              <h2
                id="agent-modal-title"
                className="m-0 font-serif text-[28px] font-normal leading-tight tracking-[-0.02em] text-[#f6f5f0] sm:text-[32px]"
              >
                Let your agent do the work
              </h2>
              <p className="mb-4 mt-2 text-[13.5px] leading-relaxed text-[#b7b5ad]">
                Hand off multi-step tasks and let ChatOps organize files, run workflows, and draft results.
              </p>

              <ul className="m-0 list-none space-y-2 p-0 text-[13px] text-[#e5e4de]">
                {AGENT_BENEFITS.map((item) => (
                  <li key={item} className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#e5e4de]"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer rounded-lg border border-white/10 bg-[#3a3a37] px-4 py-2 text-[13px] font-medium text-[#ecebe6] transition-colors hover:bg-[#464642]"
                >
                  Later
                </button>
                <button
                  type="button"
                  onClick={onTryAgent}
                  className="cursor-pointer rounded-lg border border-transparent bg-[#f4f3ef] px-4 py-2 text-[13px] font-semibold text-[#1a1a18] transition-colors hover:bg-[#e5e3db]"
                >
                  Try Agent
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
