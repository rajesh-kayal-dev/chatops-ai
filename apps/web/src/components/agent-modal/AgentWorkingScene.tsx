"use client";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AnimatedCursor } from "./AnimatedCursor";

interface AgentWorkingSceneProps {
  isPlaying: boolean;
  reducedMotion: boolean;
}

const CHOICES = [
  { id: "quick", title: "Quick summary", desc: "Key points and action items", key: "1" },
  { id: "detailed", title: "Detailed notes", desc: "Full breakdown with context", key: "2" },
  { id: "actions", title: "Just the action items", desc: "To-dos only, nothing else", key: "3" },
];

/**
 * Scene 3: Shows the agent briefly working, then asking a quick
 * clarifying question so the user stays in control.
 */
export function AgentWorkingScene({
  isPlaying,
  reducedMotion,
}: AgentWorkingSceneProps) {
  const [step, setStep] = useState<"thinking" | "ask">("thinking");
  const [selected, setSelected] = useState(false);

  useEffect(() => {
    if (reducedMotion) {
      setStep("ask");
      setSelected(true);
      return;
    }
    if (!isPlaying) return;

    const t1 = window.setTimeout(() => setStep("ask"), 1150);
    const t2 = window.setTimeout(() => setSelected(true), 2350);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isPlaying, reducedMotion]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={reducedMotion ? { duration: 0 } : { duration: 0.3, ease: "easeOut" }}
      className="flex h-full w-full items-center justify-center px-5"
    >
      {step === "thinking" ? (
        <div className="flex flex-col items-start gap-3">
          <p className="font-serif text-[22px] tracking-[-0.015em] text-[#1b1b19] sm:text-[25px]">
            I&apos;ll take a look through these now.
          </p>
          {/* Rotating starburst indicator */}
          <motion.svg
            viewBox="0 0 36 36"
            className="h-9 w-9 text-[#c96442]"
            animate={reducedMotion ? undefined : { rotate: 360 }}
            transition={{ repeat: Infinity, duration: 4.5, ease: "linear" }}
          >
            {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((deg) => (
              <line
                key={deg}
                x1="18"
                y1="18"
                x2="18"
                y2="4"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                transform={`rotate(${deg} 18 18)`}
              />
            ))}
          </motion.svg>
        </div>
      ) : (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.3, ease: "easeOut" }}
          className="relative w-full max-w-[356px] rounded-2xl border border-[#e3dfd6] bg-white p-4 shadow-[0_18px_42px_rgba(24,24,22,0.09)]"
        >
          <h4 className="mb-3 text-[13.5px] font-semibold text-[#1b1b19]">
            How detailed do you want this?
          </h4>
          <div className="overflow-hidden rounded-xl border border-[#ece9e2]">
            {CHOICES.map((item, idx) => {
              const active = item.id === "detailed";
              return (
                <div
                  key={item.id}
                  className={[
                    "flex items-center justify-between px-3 py-2.5 transition-colors",
                    idx > 0 ? "border-t border-[#efede7]" : "",
                    active && selected ? "bg-[#f1efe8]" : "bg-white",
                  ].join(" ")}
                >
                  <div>
                    <div className="text-[12px] font-medium text-[#1c1c1a]">
                      {item.title}
                    </div>
                    <div className="text-[10.5px] text-[#78756e]">{item.desc}</div>
                  </div>
                  <span className="flex h-5 w-5 items-center justify-center rounded border border-[#e4e1d9] bg-[#faf9f6] text-[10px] font-medium text-[#706d66]">
                    {item.key}
                  </span>
                </div>
              );
            })}
          </div>

          <AnimatedCursor
            x={selected ? 236 : 258}
            y={selected ? 116 : 92}
            clicking={selected}
            reducedMotion={reducedMotion}
          />
        </motion.div>
      )}
    </motion.div>
  );
}
