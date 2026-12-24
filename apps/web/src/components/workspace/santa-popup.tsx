"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import {
  SANTA_CONFIG,
  type SantaSide,
  getSantaMessagesForSide,
  pickRandomFromPool,
} from "./santa.config";

export interface SantaSize {
  desktop: number;
  mobile: number;
  unit: "width" | "height";
}

export interface SantaPopupProps {
  side: SantaSide;
  image: string;
  size: SantaSize;
  messages: readonly string[];
  active?: boolean;
  leftOffsetPx?: number;
  timings?: Partial<typeof SANTA_CONFIG.timings>;
  onDismissAll?: () => void;
  onExitComplete?: () => void;
}

const SMOKE_PUFFS = [
  { x: "-48px", y: "-42px", size: "52px", delay: "0ms" },
  { x: "18px", y: "-58px", size: "46px", delay: "30ms" },
  { x: "-64px", y: "4px", size: "56px", delay: "50ms" },
  { x: "-20px", y: "18px", size: "48px", delay: "20ms" },
  { x: "24px", y: "-14px", size: "44px", delay: "60ms" },
  { x: "-38px", y: "-78px", size: "40px", delay: "75ms" },
  { x: "-8px", y: "-32px", size: "60px", delay: "10ms" },
  { x: "42px", y: "-26px", size: "42px", delay: "85ms" },
] as const;

export function SantaPopup({
  side,
  image,
  size,
  messages,
  active = true,
  leftOffsetPx = 0,
  timings,
  onDismissAll,
  onExitComplete,
}: SantaPopupProps) {
  const cfg = { ...SANTA_CONFIG.timings, ...timings };

  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<
    "hidden" | "entering" | "visible" | "exiting"
  >("hidden");
  const [showBubble, setShowBubble] = useState(false);
  const [fullMessage, setFullMessage] = useState("");
  const [streamedText, setStreamedText] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [bubbleKey, setBubbleKey] = useState(0);

  const bubbleTimerRef = useRef<number | null>(null);
  const streamTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const enterTimerRef = useRef<number | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const clearTimer = (ref: React.MutableRefObject<number | null>) => {
    if (ref.current !== null) {
      window.clearTimeout(ref.current);
      ref.current = null;
    }
  };

  const clearAllTimers = useCallback(() => {
    clearTimer(bubbleTimerRef);
    clearTimer(streamTimerRef);
    clearTimer(holdTimerRef);
    clearTimer(exitTimerRef);
    clearTimer(enterTimerRef);
  }, []);

  const startSmokeExit = useCallback(
    (dismissAll: boolean) => {
      clearTimer(bubbleTimerRef);
      clearTimer(streamTimerRef);
      clearTimer(holdTimerRef);
      clearTimer(enterTimerRef);

      setIsStreaming(false);
      setPhase("exiting");

      clearTimer(exitTimerRef);
      exitTimerRef.current = window.setTimeout(() => {
        setShowBubble(false);
        setPhase("hidden");
        if (dismissAll) {
          onDismissAll?.();
        } else {
          onExitComplete?.();
        }
      }, cfg.smokeExitMs);
    },
    [cfg.smokeExitMs, onDismissAll, onExitComplete]
  );

  useEffect(() => {
    setMounted(true);
    return () => clearAllTimers();
  }, [clearAllTimers]);

  useEffect(() => {
    if (!active) {
      if (phaseRef.current !== "hidden") {
        clearAllTimers();
        setShowBubble(false);
        setIsStreaming(false);
        setPhase("hidden");
      }
      return;
    }

    const nextMsg = pickRandomFromPool(messages, fullMessage);
    setFullMessage(nextMsg);
    setStreamedText("");
    setIsStreaming(false);
    setShowBubble(false);
    setBubbleKey((k) => k + 1);
    setPhase("entering");

    enterTimerRef.current = window.setTimeout(() => {
      if (phaseRef.current === "entering") setPhase("visible");
    }, 560);

    bubbleTimerRef.current = window.setTimeout(() => {
      if (phaseRef.current !== "exiting") {
        setShowBubble(true);
        setIsStreaming(true);
      }
    }, cfg.bubbleDelayMs);

    return () => clearAllTimers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useEffect(() => {
    if (!showBubble || !fullMessage || phase === "exiting" || phase === "hidden") {
      return;
    }

    const words = fullMessage.split(" ");
    let index = 0;
    setStreamedText("");
    setIsStreaming(true);

    const step = () => {
      if (phaseRef.current === "exiting") return;
      index += 1;
      setStreamedText(words.slice(0, index).join(" "));

      if (index < words.length) {
        streamTimerRef.current = window.setTimeout(step, cfg.streamWordMs);
      } else {
        setIsStreaming(false);
        clearTimer(holdTimerRef);
        holdTimerRef.current = window.setTimeout(() => {
          startSmokeExit(false);
        }, cfg.postStreamHoldMs);
      }
    };

    streamTimerRef.current = window.setTimeout(step, 90);

    return () => {
      clearTimer(streamTimerRef);
      clearTimer(holdTimerRef);
    };
  }, [bubbleKey, cfg.postStreamHoldMs, cfg.streamWordMs, fullMessage, phase, showBubble, startSmokeExit]);

  const handleSantaClick = () => {
    if (phase === "exiting") return;
    clearTimer(holdTimerRef);
    clearTimer(streamTimerRef);
    const nextMsg = pickRandomFromPool(messages, fullMessage);
    setFullMessage(nextMsg);
    setShowBubble(true);
    setBubbleKey((k) => k + 1);
  };

  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (phase === "exiting") return;
    startSmokeExit(true);
  };

  if (!mounted || !active || phase === "hidden") return null;

  const sizeVars = {
    "--santa-desktop-size": `${size.desktop}px`,
    "--santa-mobile-size": `${size.mobile}px`,
    "--santa-left-offset": `${leftOffsetPx}px`,
  } as React.CSSProperties;

  const sizeClass =
    size.unit === "height" ? "santa-size-height" : "santa-size-width";

  return createPortal(
    <aside
      className={`santa-popup santa-side-${side} ${sizeClass} santa-phase-${phase}`}
      style={sizeVars}
      aria-live="polite"
      aria-label="Seasonal greeting from Santa"
    >
      {showBubble && (
        <div
          key={bubbleKey}
          className={`santa-bubble ${phase === "exiting" ? "is-exiting" : ""}`}
          role="status"
        >
          <span className="santa-bubble-text">
            {streamedText}
            {isStreaming && <span className="santa-cursor" aria-hidden="true" />}
          </span>
          <button
            type="button"
            className="santa-close-btn"
            aria-label="Hide Santas for this session"
            onClick={handleClose}
          >
            <X size={12} strokeWidth={2.2} />
          </button>
        </div>
      )}

      <div className="santa-figure-wrap">
        {phase === "exiting" && (
          <div className="santa-smoke-layer" aria-hidden="true">
            {SMOKE_PUFFS.map((puff, i) => (
              <span
                key={i}
                className="santa-smoke-puff"
                style={
                  {
                    "--puff-x": puff.x,
                    "--puff-y": puff.y,
                    "--puff-size": puff.size,
                    "--puff-delay": puff.delay,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        )}

        <button
          type="button"
          className="santa-figure-btn"
          onClick={handleSantaClick}
          title="Click Santa for another wish"
          aria-label="Click Santa for another festive message"
        >
          <img
            src={image}
            alt={side === "left" ? "Dancing Santa Claus" : "Peeking Santa Claus"}
            className="santa-img"
            draggable={false}
          />
        </button>
      </div>
    </aside>,
    document.body
  );
}

export interface SantaShowcaseProps {
  /** Whether the desktop left sidebar is expanded (offsets left Santa). */
  sidebarOpen?: boolean;
  timings?: Partial<typeof SANTA_CONFIG.timings>;
}

/** Coordinates both Santas with ONE shared timer (0s right, 30s left, 60s right). */
export function SantaShowcase({ sidebarOpen = true, timings }: SantaShowcaseProps) {
  const cfg = { ...SANTA_CONFIG.timings, ...timings };
  const [dismissed, setDismissed] = useState(true);
  const [activeSide, setActiveSide] = useState<SantaSide | null>(null);
  const [isDesktop, setIsDesktop] = useState(true);

  const nextSideRef = useRef<SantaSide>("right");
  const lastTypedAtRef = useRef<number>(0);
  const turnTimerRef = useRef<number | null>(null);
  const dismissedRef = useRef(false);

  const scheduleTurn = useCallback(
    (delayMs: number) => {
      if (turnTimerRef.current !== null) {
        window.clearTimeout(turnTimerRef.current);
      }
      turnTimerRef.current = window.setTimeout(() => {
        if (dismissedRef.current) return;

        const sinceTyped = Date.now() - lastTypedAtRef.current;
        if (lastTypedAtRef.current > 0 && sinceTyped < cfg.typingPauseMs) {
          scheduleTurn(cfg.typingPauseMs - sinceTyped + 150);
          return;
        }

        const current = nextSideRef.current;
        nextSideRef.current = current === "right" ? "left" : "right";
        setActiveSide(current);
      }, delayMs);
    },
    [cfg.typingPauseMs]
  );

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 901px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(SANTA_CONFIG.sessionStorageKey) === "1") {
        dismissedRef.current = true;
        setDismissed(true);
        return;
      }
    } catch {
      /* Ignore storage errors. */
    }

    dismissedRef.current = false;
    setDismissed(false);

    const onUserTyping = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const tag = target.tagName;
      if (tag === "TEXTAREA" || tag === "INPUT" || target.isContentEditable) {
        lastTypedAtRef.current = Date.now();
      }
    };

    document.addEventListener("input", onUserTyping, true);
    document.addEventListener("keydown", onUserTyping, true);

    scheduleTurn(cfg.initialDelayMs);

    return () => {
      document.removeEventListener("input", onUserTyping, true);
      document.removeEventListener("keydown", onUserTyping, true);
      if (turnTimerRef.current !== null) {
        window.clearTimeout(turnTimerRef.current);
      }
    };
  }, [cfg.initialDelayMs, scheduleTurn]);

  const handleExitComplete = useCallback(() => {
    setActiveSide(null);
    if (!dismissedRef.current) {
      scheduleTurn(cfg.turnIntervalMs);
    }
  }, [cfg.turnIntervalMs, scheduleTurn]);

  const handleDismissAll = useCallback(() => {
    dismissedRef.current = true;
    if (turnTimerRef.current !== null) {
      window.clearTimeout(turnTimerRef.current);
      turnTimerRef.current = null;
    }
    try {
      sessionStorage.setItem(SANTA_CONFIG.sessionStorageKey, "1");
    } catch {
      /* Ignore storage errors. */
    }
    setActiveSide(null);
    setDismissed(true);
  }, []);

  if (dismissed || !activeSide) return null;

  const leftOffsetPx = isDesktop ? (sidebarOpen ? 248 : 60) : 0;

  return (
    <>
      {activeSide === "right" && (
        <SantaPopup
          side="right"
          image={SANTA_CONFIG.rightImageSrc}
          size={{ desktop: 220, mobile: 120, unit: "width" }}
          messages={getSantaMessagesForSide("right")}
          active
          timings={timings}
          onDismissAll={handleDismissAll}
          onExitComplete={handleExitComplete}
        />
      )}
      {activeSide === "left" && (
        <SantaPopup
          side="left"
          image={SANTA_CONFIG.leftImageSrc}
          size={{ desktop: 240, mobile: 140, unit: "height" }}
          messages={getSantaMessagesForSide("left")}
          active
          leftOffsetPx={leftOffsetPx}
          timings={timings}
          onDismissAll={handleDismissAll}
          onExitComplete={handleExitComplete}
        />
      )}
    </>
  );
}
