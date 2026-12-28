"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import type { VoiceLanguageCode } from "./types";

export interface VoiceNotice {
  message: string;
  inCooldown?: boolean;
}

const VOICE_NOTICE_AUTO_DISMISS_MS = 5500;

interface VoiceNoticeToastProps {
  notice: VoiceNotice | null;
  activeLanguage: VoiceLanguageCode;
  /** Called when the user explicitly dismisses the toast. */
  onDismiss: () => void;
  /** Called when the auto-dismiss timer elapses. Defaults to `onDismiss`. */
  onAutoDismiss?: () => void;
  onSwitchLanguage: (code: VoiceLanguageCode) => void;
  onRetryVoice?: () => void;
}

export function VoiceNoticeToast({
  notice,
  activeLanguage,
  onDismiss,
  onAutoDismiss,
  onSwitchLanguage,
  onRetryVoice,
}: VoiceNoticeToastProps) {
  const [paused, setPaused] = useState(false);
  const autoDismiss = onAutoDismiss ?? onDismiss;

  useEffect(() => {
    if (!notice) {
      setPaused(false);
      return;
    }
    if (paused) return;
    const timer = window.setTimeout(
      autoDismiss,
      VOICE_NOTICE_AUTO_DISMISS_MS
    );
    return () => window.clearTimeout(timer);
  }, [notice, paused, autoDismiss]);

  if (!notice) return null;

  const showEnglish = activeLanguage !== "en-IN" && activeLanguage !== "en-US";
  const showHindi = activeLanguage !== "hi-IN";
  const showAuto = activeLanguage !== "auto";
  const showRetry = !notice.inCooldown && Boolean(onRetryVoice);

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="fixed top-20 right-6 z-20 w-[min(360px,calc(100vw-3rem))] rounded-xl border border-white/12 bg-[#11161d]/92 p-3 text-xs text-slate-200 shadow-2xl backdrop-blur-xl"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="m-0 leading-relaxed text-slate-300">{notice.message}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notice"
          className="shrink-0 rounded-md border-0 bg-transparent p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {showEnglish && (
          <button
            type="button"
            onClick={() => onSwitchLanguage("en-IN")}
            className="shrink-0 whitespace-nowrap rounded-full border border-white/15 bg-white/[0.07] px-2.5 py-1 text-[11px] font-medium text-slate-100 transition hover:bg-white/[0.14]"
          >
            Use English
          </button>
        )}
        {showHindi && (
          <button
            type="button"
            onClick={() => onSwitchLanguage("hi-IN")}
            className="shrink-0 whitespace-nowrap rounded-full border border-white/15 bg-white/[0.07] px-2.5 py-1 text-[11px] font-medium text-slate-100 transition hover:bg-white/[0.14]"
          >
            Use Hindi
          </button>
        )}
        {showAuto && (
          <button
            type="button"
            onClick={() => onSwitchLanguage("auto")}
            className="shrink-0 whitespace-nowrap rounded-full border border-white/15 bg-white/[0.07] px-2.5 py-1 text-[11px] font-medium text-slate-100 transition hover:bg-white/[0.14]"
          >
            Auto Mode
          </button>
        )}
        {showRetry && (
          <button
            type="button"
            onClick={onRetryVoice}
            className="shrink-0 whitespace-nowrap rounded-full border border-sky-400/30 bg-sky-500/15 px-2.5 py-1 text-[11px] font-medium text-sky-200 transition hover:bg-sky-500/25"
          >
            Retry Voice
          </button>
        )}
      </div>
    </div>
  );
}
