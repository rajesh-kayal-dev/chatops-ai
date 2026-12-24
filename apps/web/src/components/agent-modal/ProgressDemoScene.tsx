"use client";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";
import { PROGRESS_TASKS } from "./types";

interface ProgressDemoSceneProps {
  isPlaying: boolean;
  reducedMotion: boolean;
}

/**
 * Scene 4: Clean progress checklist where tasks get ticked off
 * one by one with animated checkmarks and strikethrough text.
 */
export function ProgressDemoScene({
  isPlaying,
  reducedMotion,
}: ProgressDemoSceneProps) {
  const [completedCount, setCompletedCount] = useState(0);

  useEffect(() => {
    if (reducedMotion) {
      setCompletedCount(PROGRESS_TASKS.length);
      return;
    }
    if (!isPlaying) return;

    const timers = PROGRESS_TASKS.map((_, idx) =>
      window.setTimeout(() => setCompletedCount(idx + 1), 420 + idx * 580)
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [isPlaying, reducedMotion]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={reducedMotion ? { duration: 0 } : { duration: 0.32, ease: "easeOut" }}
      className="flex h-full w-full items-center justify-center px-5"
    >
      <div className="w-full max-w-[336px] rounded-2xl border border-[#e3dfd6] bg-white p-5 shadow-[0_18px_42px_rgba(24,24,22,0.09)]">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-[14.5px] font-semibold text-[#1a1a18]">
            Progress
          </span>
          <ChevronDown className="h-4 w-4 text-[#7c7972]" />
        </div>

        <ul className="space-y-3">
          {PROGRESS_TASKS.map((task, idx) => {
            const done = idx < completedCount;
            return (
              <li key={task} className="flex items-center gap-3">
                <motion.span
                  animate={
                    done
                      ? { scale: reducedMotion ? 1 : [1, 1.15, 1] }
                      : { scale: 1 }
                  }
                  transition={{ duration: 0.28 }}
                  className={[
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold transition-colors",
                    done
                      ? "border-[#2f80ed] bg-[#2f80ed] text-white"
                      : "border-[#d8d4ca] bg-white text-[#7b7870]",
                  ].join(" ")}
                >
                  {done ? <Check className="h-3.5 w-3.5 stroke-[2.6]" /> : idx + 1}
                </motion.span>
                <span
                  className={[
                    "text-[13.5px] transition-colors",
                    done
                      ? "text-[#807d75] line-through decoration-[#807d75]/70"
                      : "text-[#3a3833]",
                  ].join(" ")}
                >
                  {task}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </motion.div>
  );
}
