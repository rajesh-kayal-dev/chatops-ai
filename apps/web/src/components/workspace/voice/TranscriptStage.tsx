"use client";

import type { VoiceCallState } from "./types";

interface TranscriptStageProps {
  callState: VoiceCallState;
  userTranscript: string;
  aiResponse: string;
  errorMessage?: string;
}

const STATE_LABELS: Record<VoiceCallState, string> = {
  LISTENING: "Listening...",
  LOADING_GREETING: "Listening...",
  GREETING_PLAYING: "Listening...",
  PROCESSING: "Thinking...",
  SPEAKING: "Speaking...",
  MUTED: "Muted",
  ENDED: "Call ended",
};

export function TranscriptStage({
  callState,
  userTranscript,
  aiResponse,
  errorMessage,
}: TranscriptStageProps) {
  const dotClass =
    callState === "LISTENING" ||
    callState === "LOADING_GREETING" ||
    callState === "GREETING_PLAYING"
      ? "bg-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.85)] animate-pulse"
      : callState === "SPEAKING"
      ? "bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.85)] animate-pulse"
      : callState === "PROCESSING"
      ? "bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.75)] animate-pulse"
      : "bg-slate-500";

  return (
    <div className="flex w-full max-w-xl flex-col items-center text-center">
      <div className="mt-2 flex items-center justify-center gap-2.5">
        <h2 className="m-0 text-2xl font-medium tracking-tight text-white sm:text-[26px]">
          {STATE_LABELS[callState]}
        </h2>
        <span
          className={`h-2.5 w-2.5 rounded-full ${dotClass}`}
          aria-hidden="true"
        />
      </div>

      <div className="mt-4 flex min-h-[60px] w-full flex-col items-center justify-start gap-2 px-2">
        {userTranscript && (
          <p
            aria-live="polite"
            className="m-0 max-w-lg text-sm font-normal text-slate-400"
          >
            {userTranscript}
          </p>
        )}

        {errorMessage ? (
          <p role="alert" className="m-0 max-w-lg text-sm text-rose-400">
            {errorMessage}
          </p>
        ) : (
          aiResponse && (
            <p
              aria-live="polite"
              className="m-0 max-w-lg text-base font-medium leading-relaxed text-white sm:text-lg"
            >
              {aiResponse}
            </p>
          )
        )}
      </div>
    </div>
  );
}
