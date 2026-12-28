"use client";

import { Mic, MicOff, PhoneOff } from "lucide-react";

interface CallControlsProps {
  muted: boolean;
  onToggleMute: () => void;
  onEndCall: () => void;
}

export function CallControls({
  muted,
  onToggleMute,
  onEndCall,
}: CallControlsProps) {
  return (
    <div
      role="toolbar"
      aria-label="Voice mode controls"
      className="flex items-center justify-center gap-3"
    >
      <button
        type="button"
        id="voice-mute-btn"
        onClick={onToggleMute}
        aria-pressed={muted}
        aria-label={muted ? "Unmute microphone" : "Mute microphone"}
        className={`flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition ${
          muted
            ? "border-amber-400/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
            : "border-white/12 bg-white/[0.06] text-slate-200 hover:bg-white/[0.12]"
        }`}
      >
        {muted ? (
          <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Mic className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>{muted ? "Unmute" : "Mute"}</span>
      </button>

      <button
        type="button"
        id="voice-end-btn"
        onClick={onEndCall}
        aria-label="End Call"
        className="flex items-center gap-2 rounded-full border-0 bg-[#dc2626] px-4 py-2 text-xs font-medium text-white shadow-lg shadow-red-950/40 transition hover:bg-[#ef4444]"
      >
        <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
        <span>End Call</span>
      </button>
    </div>
  );
}
