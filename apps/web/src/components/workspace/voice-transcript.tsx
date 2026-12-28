"use client";

import { useEffect, useRef, useState } from "react";

export type VoiceSegmentStatus = "queued" | "speaking" | "spoken" | "unspoken";

export interface VoiceSegment {
  id: number;
  text: string;
  status: VoiceSegmentStatus;
}

export interface VoiceTurn {
  id: number;
  userText: string;
  segments: VoiceSegment[];
  finalText?: string;
  interrupted?: boolean;
  error?: string;
}

interface VoiceTranscriptProps {
  turns: VoiceTurn[];
  liveInterim: string;
  isStreaming: boolean;
}

export function VoiceTranscript({
  turns,
  liveInterim,
  isStreaming,
}: VoiceTranscriptProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [userScrolledUp, setUserScrolledUp] = useState(false);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setUserScrolledUp(distanceFromBottom > 48);
  };

  useEffect(() => {
    if (userScrolledUp) return;
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [turns, liveInterim, isStreaming, userScrolledUp]);

  const jumpToLatest = () => {
    setUserScrolledUp(false);
    const el = scrollRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
  };

  if (turns.length === 0 && !liveInterim) {
    return null;
  }

  return (
    <div className="voice-transcript-wrap">
      <div
        ref={scrollRef}
        className="voice-transcript-panel"
        onScroll={handleScroll}
        role="log"
        aria-label="Voice conversation transcript"
      >
        {turns.map((turn) => {
          const spokenSegments = turn.segments.filter((s) => s.status === "spoken");
          const unspokenSegments = turn.segments.filter(
            (s) => s.status === "unspoken"
          );
          const showReconciled = Boolean(turn.finalText && !turn.interrupted);

          return (
            <div key={turn.id} className="voice-turn">
              <p className="voice-turn-user">
                <span className="voice-turn-label">You:</span> {turn.userText}
              </p>
              <div className="voice-turn-assistant">
                {turn.error ? (
                  <p className="voice-turn-error" role="alert">
                    {turn.error}
                  </p>
                ) : showReconciled ? (
                  <p className="voice-turn-final" aria-live="polite">
                    <span className="voice-turn-label">ChatOps:</span> {turn.finalText}
                  </p>
                ) : (
                  <p className="voice-turn-segments">
                    <span className="voice-turn-label">ChatOps:</span>{" "}
                    {turn.segments.map((seg) => (
                      <span
                        key={seg.id}
                        className={`voice-seg voice-seg-${seg.status}`}
                        aria-live={seg.status === "spoken" ? "polite" : "off"}
                      >
                        {seg.text}{" "}
                      </span>
                    ))}
                    {turn.interrupted &&
                      spokenSegments.length >= 0 &&
                      unspokenSegments.length > 0 && (
                        <span className="voice-seg-not-spoken-tag">
                          (not spoken)
                        </span>
                      )}
                  </p>
                )}
              </div>
            </div>
          );
        })}

        {liveInterim && (
          <div className="voice-turn">
            <div className="voice-turn-user voice-turn-interim">
              {liveInterim}
            </div>
          </div>
        )}
      </div>

      {userScrolledUp && (
        <button
          type="button"
          className="voice-jump-latest"
          onClick={jumpToLatest}
        >
          Jump to latest
        </button>
      )}
    </div>
  );
}
