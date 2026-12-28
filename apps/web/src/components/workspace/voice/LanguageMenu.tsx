"use client";

import { useEffect, useRef, useState } from "react";
import { AudioLines, ChevronDown, Globe, Loader2, VolumeX } from "lucide-react";
import {
  VOICE_LANGUAGES,
  getVoiceLanguage,
  type VoiceLanguageCode,
} from "./types";

export type GreetingPhase = "idle" | "LOADING_GREETING" | "PLAYING";

interface LanguageMenuProps {
  open: boolean;
  value: VoiceLanguageCode;
  greetingPhase: GreetingPhase;
  onToggle: () => void;
  onClose: () => void;
  onSelect: (code: VoiceLanguageCode) => void;
}

export function LanguageMenu({
  open,
  value,
  greetingPhase,
  onToggle,
  onClose,
  onSelect,
}: LanguageMenuProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const activeLang = getVoiceLanguage(value);
  const [activeIndex, setActiveIndex] = useState<number>(() =>
    Math.max(
      0,
      VOICE_LANGUAGES.findIndex((l) => l.code === value)
    )
  );

  useEffect(() => {
    if (!open) return;
    const idx = VOICE_LANGUAGES.findIndex((l) => l.code === value);
    setActiveIndex(idx >= 0 ? idx : 0);
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        onClose();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1) % VOICE_LANGUAGES.length);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex(
          (prev) => (prev - 1 + VOICE_LANGUAGES.length) % VOICE_LANGUAGES.length
        );
      } else if (event.key === "Enter") {
        event.preventDefault();
        const chosen = VOICE_LANGUAGES[activeIndex];
        if (chosen) {
          onSelect(chosen.code);
        }
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };

    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open, activeIndex, onClose, onSelect]);

  return (
    <div ref={containerRef} className="fixed top-6 right-6 z-30">
      <button
        type="button"
        onClick={onToggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select voice language"
        className="flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-slate-100 backdrop-blur-md transition hover:bg-white/[0.11]"
      >
        {greetingPhase === "LOADING_GREETING" ? (
          <Loader2
            className="h-3.5 w-3.5 animate-spin text-sky-400"
            aria-hidden="true"
          />
        ) : greetingPhase === "PLAYING" ? (
          <AudioLines
            className="h-3.5 w-3.5 animate-pulse text-sky-400"
            aria-hidden="true"
          />
        ) : (
          <Globe className="h-3.5 w-3.5 text-slate-300" aria-hidden="true" />
        )}
        <span>{activeLang.label}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Voice languages"
          aria-activedescendant={`voice-lang-opt-${VOICE_LANGUAGES[activeIndex]?.code}`}
          className="mt-2 w-56 overflow-hidden rounded-xl border border-white/12 bg-[#11161d]/90 p-1.5 shadow-2xl backdrop-blur-xl"
        >
          {VOICE_LANGUAGES.map((lang, idx) => {
            const isSelected = lang.code === value;
            const isFocused = idx === activeIndex;
            const isAuto = lang.code === "auto";
            return (
              <button
                key={lang.code}
                id={`voice-lang-opt-${lang.code}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => onSelect(lang.code)}
                className={`flex w-full items-center justify-between rounded-lg border-0 px-3 py-2 text-left text-xs transition ${
                  isSelected
                    ? "bg-white/14 font-medium text-white"
                    : isFocused
                    ? "bg-white/[0.08] text-white"
                    : "bg-transparent text-slate-300 hover:bg-white/[0.07] hover:text-white"
                } ${isFocused ? "ring-1 ring-sky-400/40" : ""}`}
              >
                <span>{lang.label}</span>
                {isAuto ? (
                  <VolumeX
                    className="h-3.5 w-3.5 text-slate-400"
                    aria-hidden="true"
                  />
                ) : isSelected && greetingPhase === "LOADING_GREETING" ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin text-sky-400"
                    aria-hidden="true"
                  />
                ) : isSelected && greetingPhase === "PLAYING" ? (
                  <AudioLines
                    className="h-3.5 w-3.5 animate-pulse text-sky-400"
                    aria-hidden="true"
                  />
                ) : (
                  <AudioLines
                    className={`h-3.5 w-3.5 ${
                      isSelected ? "text-sky-400" : "text-slate-400"
                    }`}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
