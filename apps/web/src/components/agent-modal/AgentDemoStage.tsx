"use client";
import { useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { DEMO_SCENES } from "./types";
import { ToggleDemoScene } from "./ToggleDemoScene";
import { OrganizeFilesScene } from "./OrganizeFilesScene";
import { AgentWorkingScene } from "./AgentWorkingScene";
import { ProgressDemoScene } from "./ProgressDemoScene";

interface AgentDemoStageProps {
  isPlaying: boolean;
  reducedMotion: boolean;
}

/**
 * Orchestrates the looping light-background demo sequence:
 * 1) Toggle cursor click ("Chat" -> "Agent")
 * 2) Files getting organized into folders
 * 3) Agent briefly thinking & asking a clarifying question
 * 4) Progress tasks getting ticked off
 */
export function AgentDemoStage({
  isPlaying,
  reducedMotion,
}: AgentDemoStageProps) {
  const [sceneIndex, setSceneIndex] = useState(0);
  const currentScene = DEMO_SCENES[sceneIndex].id;

  useEffect(() => {
    if (!isPlaying || reducedMotion) return;

    const timer = window.setTimeout(() => {
      setSceneIndex((prev) => (prev + 1) % DEMO_SCENES.length);
    }, DEMO_SCENES[sceneIndex].durationMs);

    return () => window.clearTimeout(timer);
  }, [sceneIndex, isPlaying, reducedMotion]);

  const showGrid = currentScene !== "toggle";

  return (
    <div
      className="relative h-[340px] w-full overflow-hidden bg-[#faf9f5] sm:h-[388px]"
      style={
        showGrid
          ? {
              backgroundImage:
                "linear-gradient(to right, rgba(24,24,22,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(24,24,22,0.045) 1px, transparent 1px)",
              backgroundSize: "34px 34px",
            }
          : undefined
      }
    >
      <AnimatePresence mode="wait">
        {currentScene === "toggle" && (
          <ToggleDemoScene
            key="toggle"
            isPlaying={isPlaying}
            reducedMotion={reducedMotion}
          />
        )}
        {currentScene === "files" && (
          <OrganizeFilesScene
            key="files"
            isPlaying={isPlaying}
            reducedMotion={reducedMotion}
          />
        )}
        {currentScene === "working" && (
          <AgentWorkingScene
            key="working"
            isPlaying={isPlaying}
            reducedMotion={reducedMotion}
          />
        )}
        {currentScene === "progress" && (
          <ProgressDemoScene
            key="progress"
            isPlaying={isPlaying}
            reducedMotion={reducedMotion}
          />
        )}
      </AnimatePresence>

      {/* Subtle progress dots showing which step of the loop is active */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5"
      >
        {DEMO_SCENES.map((scene, idx) => (
          <span
            key={scene.id}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              idx === sceneIndex ? "w-4 bg-[#1f1f1d]/45" : "w-1.5 bg-[#1f1f1d]/15"
            }`}
          />
        ))}
      </div>
    </div>
  );
}
