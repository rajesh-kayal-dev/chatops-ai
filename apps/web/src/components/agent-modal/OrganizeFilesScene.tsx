"use client";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Check, FileText, Folder, FolderOpen, BarChart3, Sparkles, Calendar, Mail } from "lucide-react";
import { AnimatedCursor } from "./AnimatedCursor";

interface OrganizeFilesSceneProps {
  isPlaying: boolean;
  reducedMotion: boolean;
}

const ACTION_CARDS = [
  { id: "create", label: "Create a file", Icon: FileText },
  { id: "data", label: "Crunch data", Icon: BarChart3 },
  { id: "proto", label: "Make a prototype", Icon: Sparkles },
  { id: "prep", label: "Prep for the day", Icon: Calendar },
  { id: "organize", label: "Organize files", Icon: Folder },
  { id: "msg", label: "Send a message", Icon: Mail },
];

const FOLDERS = [
  { name: "Projects", count: "12 files", targetX: 0 },
  { name: "Meeting notes", count: "8 files", targetX: 0 },
  { name: "Expenses", count: "15 files", targetX: 0 },
];

/**
 * Scene 2: Shows the task grid where the cursor selects "Organize files",
 * followed by a crisp folder view as loose files sort cleanly into folders.
 */
export function OrganizeFilesScene({
  isPlaying,
  reducedMotion,
}: OrganizeFilesSceneProps) {
  const [phase, setPhase] = useState<"grid" | "sorting" | "done">("grid");
  const [clicking, setClicking] = useState(false);

  useEffect(() => {
    if (reducedMotion) {
      setPhase("done");
      setClicking(false);
      return;
    }
    if (!isPlaying) return;

    const t1 = window.setTimeout(() => setClicking(true), 880);
    const t2 = window.setTimeout(() => {
      setClicking(false);
      setPhase("sorting");
    }, 1180);
    const t3 = window.setTimeout(() => setPhase("done"), 2500);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [isPlaying, reducedMotion]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={reducedMotion ? { duration: 0 } : { duration: 0.32, ease: "easeOut" }}
      className="flex h-full w-full flex-col items-center justify-center px-5"
    >
      {phase === "grid" ? (
        <div className="relative w-full max-w-[490px]">
          <p className="mb-3.5 text-center font-serif text-[21px] tracking-[-0.015em] text-[#1a1a18]">
            Let&apos;s knock something off your list
          </p>
          <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#e6e2d9] bg-white/90 p-2.5 shadow-[0_12px_30px_rgba(24,24,22,0.06)] sm:grid-cols-3">
            {ACTION_CARDS.map(({ id, label, Icon }) => {
              const highlighted = id === "organize";
              return (
                <div
                  key={id}
                  className={[
                    "flex items-center gap-2 rounded-xl border px-2.5 py-2.5 text-[11.5px] font-medium transition-colors",
                    highlighted
                      ? "border-[#c7c2b6] bg-[#f1efe9] text-[#181817]"
                      : "border-[#ebe8e0] bg-white text-[#4f4d47]",
                  ].join(" ")}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#f5f3ee] text-[#7a766e]">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="truncate">{label}</span>
                </div>
              );
            })}
          </div>

          <AnimatedCursor
            x={260}
            y={128}
            clicking={clicking}
            reducedMotion={reducedMotion}
          />
        </div>
      ) : (
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.34, ease: "easeOut" }}
          className="w-full max-w-[430px] rounded-2xl border border-[#e4e0d7] bg-white/95 p-4 shadow-[0_18px_42px_rgba(24,24,22,0.09)]"
        >
          {/* Mini window header */}
          <div className="mb-3 flex items-center justify-between border-b border-[#efede7] pb-2.5">
            <div className="flex items-center gap-2 text-[12px] font-semibold text-[#1c1c1a]">
              <FolderOpen className="h-4 w-4 text-[#4a90d9]" />
              <span>Documents</span>
            </div>
            <span
              className={[
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium transition-colors",
                phase === "done"
                  ? "bg-[#e7f4ec] text-[#1e7e45]"
                  : "bg-[#f3f1ec] text-[#6d6a63]",
              ].join(" ")}
            >
              {phase === "done" ? (
                <>
                  <Check className="h-3 w-3" />
                  Organized
                </>
              ) : (
                "Organizing…"
              )}
            </span>
          </div>

          {/* 3 folders with files gently sliding in */}
          <div className="grid grid-cols-3 gap-2.5">
            {FOLDERS.map((folder, index) => (
              <motion.div
                key={folder.name}
                initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : { delay: index * 0.12, type: "spring", stiffness: 280, damping: 24 }
                }
                className="relative flex flex-col items-center rounded-xl border border-[#eeece6] bg-[#faf9f6] px-2 py-3 text-center"
              >
                <div className="relative mb-1.5">
                  <Folder className="h-9 w-9 fill-[#72b8f7]/80 text-[#4a90d9]" />
                  {phase === "done" && (
                    <motion.span
                      initial={reducedMotion ? false : { scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={
                        reducedMotion
                          ? { duration: 0 }
                          : { delay: index * 0.08, type: "spring", stiffness: 420, damping: 20 }
                      }
                      className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#2f80ed] text-white shadow-sm"
                    >
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </motion.span>
                  )}
                </div>
                <span className="text-[11px] font-medium text-[#1e1e1c]">
                  {folder.name}
                </span>
                <span className="text-[10px] text-[#7c7972]">{folder.count}</span>
              </motion.div>
            ))}
          </div>

          {/* Loose file chips tucking away as sorting completes */}
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            {["Q4-notes.pdf", "budget.xlsx", "roadmap.md"].map((file, i) => (
              <motion.span
                key={file}
                initial={reducedMotion ? false : { opacity: 1, y: 0, scale: 1 }}
                animate={
                  phase === "done"
                    ? { opacity: 0.35, y: -12, scale: 0.88 }
                    : { opacity: 1, y: 0, scale: 1 }
                }
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : { delay: i * 0.14, duration: 0.45, ease: "easeInOut" }
                }
                className="inline-flex items-center gap-1 rounded-md border border-[#e7e4dc] bg-white px-2 py-0.5 text-[10px] text-[#5e5b54]"
              >
                <FileText className="h-2.5 w-2.5 text-[#8c887f]" />
                {file}
              </motion.span>
            ))}
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}
