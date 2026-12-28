"use client";

import { useCallback, useRef } from "react";
import { ApiError, apiFetch, isNetworkError } from "./api";

type TtsVoiceName = "Kore" | "Aoede" | "Leda" | "Zephyr";

const LOCALE_VOICE_MAP: Record<string, TtsVoiceName> = {
  "en-IN": "Aoede",
  "en-US": "Zephyr",
  "hi-IN": "Kore",
  "mr-IN": "Leda",
  "bn-IN": "Aoede",
  auto: "Aoede",
};

export function resolveVoiceForLocale(language: string): TtsVoiceName | null {
  if (language in LOCALE_VOICE_MAP) {
    return LOCALE_VOICE_MAP[language];
  }
  const base = language.split("-")[0];
  const matched = Object.entries(LOCALE_VOICE_MAP).find(([k]) =>
    k.startsWith(`${base}-`)
  );
  return matched ? matched[1] : null;
}

interface QueuedClip {
  id: number;
  text: string;
  language: string;
  cacheKeyOverride?: string;
}

export type VoicePlaybackFailureKind = "VOICE_UNAVAILABLE" | "PLAYBACK_ERROR";

type FallbackSpeechResult =
  | { ok: true }
  | {
      ok: false;
      kind: VoicePlaybackFailureKind;
      errorName: string;
    };

interface UseVoiceTtsQueueOptions {
  token: string;
  onFirstAudio?: () => void;
  /** Fires only after server-generated `<audio>` actually starts playing. */
  onServerTtsSuccess?: () => void;
  onAudioStateChange?: (state: "idle" | "loading" | "playing") => void;
  onSegmentStart?: (segmentId: number) => void;
  onSegmentDone?: (segmentId: number) => void;
  onQueueEmpty?: () => void;
  /** Routine 429s fall back to device speech silently; this only reports the cooldown window. */
  onRateLimit?: (language: string, cooldownMs: number) => void;
  /** Fires only when playback genuinely fails (no usable voice, NotAllowedError, playback error). */
  onPlaybackFailure?: (kind: VoicePlaybackFailureKind, language: string) => void;
}

const ttsClientCache = new Map<string, Blob>();
const DEFAULT_COOLDOWN_MS = 20_000;
const MIN_COOLDOWN_MS = 15_000;
const MAX_COOLDOWN_MS = 30_000;

let ttsCooldownUntil = 0;
let ttsConcurrencyTail: Promise<void> = Promise.resolve();

function runWithTtsLock<T>(
  signal: AbortSignal | undefined,
  fn: () => Promise<T>
): Promise<T | null> {
  const result = ttsConcurrencyTail.then(async () => {
    if (signal?.aborted) return null;
    return fn();
  });
  ttsConcurrencyTail = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = window.setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true }
    );
  });
}

function setTtsCooldown(retryAfterMs?: number): number {
  const raw = retryAfterMs ?? DEFAULT_COOLDOWN_MS;
  const clamped = Math.max(MIN_COOLDOWN_MS, Math.min(MAX_COOLDOWN_MS, raw));
  ttsCooldownUntil = Date.now() + clamped;
  return clamped;
}

export function useVoiceTtsQueue({
  token,
  onFirstAudio,
  onServerTtsSuccess,
  onAudioStateChange,
  onSegmentStart,
  onSegmentDone,
  onQueueEmpty,
  onRateLimit,
  onPlaybackFailure,
}: UseVoiceTtsQueueOptions) {
  const nextSegmentIdRef = useRef(1);
  const queueRef = useRef<QueuedClip[]>([]);
  const playingRef = useRef(false);
  const streamDoneRef = useRef(true);
  const pendingFragmentRef = useRef("");
  const abortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const firstAudioFiredRef = useRef(false);
  const recentSpokenRef = useRef("");
  const turnSessionRef = useRef(0);

  const cleanupCurrentAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  const stopAll = useCallback(() => {
    turnSessionRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    queueRef.current = [];
    pendingFragmentRef.current = "";
    playingRef.current = false;
    streamDoneRef.current = true;
    firstAudioFiredRef.current = false;
    cleanupCurrentAudio();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* Ignore */
      }
    }
    onAudioStateChange?.("idle");
  }, [cleanupCurrentAudio, onAudioStateChange]);

  const fetchTtsOnce = useCallback(
    async (
      text: string,
      language: string,
      cacheKeyOverride?: string,
      signal?: AbortSignal
    ): Promise<Blob | null> => {
      const voiceName = resolveVoiceForLocale(language);
      if (!voiceName) {
        console.warn(
          `[voice-tts] No configured TTS voice for locale "${language}"; falling back to device speech.`
        );
        return null;
      }

      const cacheKey = cacheKeyOverride ?? `${language}:${voiceName}:${text}`;
      const cached = ttsClientCache.get(cacheKey);
      if (cached) return cached;

      if (Date.now() < ttsCooldownUntil) {
        onRateLimit?.(language, Math.max(0, ttsCooldownUntil - Date.now()));
        return null;
      }

      return runWithTtsLock(signal, async () => {
        if (signal?.aborted) return null;
        if (Date.now() < ttsCooldownUntil) {
          onRateLimit?.(language, Math.max(0, ttsCooldownUntil - Date.now()));
          return null;
        }

        const attemptFetch = async (): Promise<Blob> => {
          const res = await apiFetch("/api/voice/tts", token, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text,
              voice_name: voiceName,
              language,
            }),
            signal,
          });
          const contentType = res.headers.get("content-type") ?? "";
          if (!contentType.toLowerCase().startsWith("audio/")) {
            console.warn(
              `[voice-tts] TTS returned non-audio content-type "${contentType || "unknown"}" for "${language}"; falling back to device speech.`
            );
            throw new Error(
              `Non-audio TTS response (${contentType || "unknown"})`
            );
          }
          return res.blob();
        };

        try {
          const blob = await attemptFetch();
          if (signal?.aborted) return null;
          if (ttsClientCache.size >= 100) {
            const firstKey = ttsClientCache.keys().next().value;
            if (firstKey) ttsClientCache.delete(firstKey);
          }
          ttsClientCache.set(cacheKey, blob);
          return blob;
        } catch (err) {
          if (signal?.aborted) return null;

          if (err instanceof ApiError && err.status === 429) {
            // Routine 429s fall back to device speech silently.
            // Respect small Retry-After once with jitter; otherwise trip cooldown immediately.
            if (err.retryAfterMs !== undefined && err.retryAfterMs <= 2500) {
              const jitter = 150 + Math.floor(Math.random() * 250);
              await sleep(err.retryAfterMs + jitter, signal).catch(() => {});
              if (signal?.aborted) return null;
              try {
                const retryBlob = await attemptFetch();
                if (signal?.aborted) return null;
                ttsClientCache.set(cacheKey, retryBlob);
                return retryBlob;
              } catch (retryErr) {
                if (signal?.aborted) return null;
                const retryMs =
                  retryErr instanceof ApiError ? retryErr.retryAfterMs : undefined;
                const cooldownMs = setTtsCooldown(retryMs);
                console.warn(
                  `[voice-tts] Rate limited (429) for "${language}"; using device speech for ${cooldownMs}ms.`
                );
                onRateLimit?.(language, cooldownMs);
                return null;
              }
            }
            const cooldownMs = setTtsCooldown(err.retryAfterMs);
            console.warn(
              `[voice-tts] Rate limited (429) for "${language}"; using device speech for ${cooldownMs}ms.`
            );
            onRateLimit?.(language, cooldownMs);
            return null;
          }

          if (isNetworkError(err)) {
            setTtsCooldown(15_000);
            console.warn(
              `[voice-tts] Network error for "${language}"; falling back to device speech.`
            );
            return null;
          }

          console.warn(
            `[voice-tts] TTS error for "${language}"; falling back to device speech.`,
            err
          );
          return null;
        }
      });
    },
    [onRateLimit, token]
  );

  const speakFallback = useCallback(
    (
      text: string,
      language: string,
      signal?: AbortSignal
    ): Promise<FallbackSpeechResult> => {
      return new Promise((resolve) => {
        if (signal?.aborted) {
          resolve({
            ok: false,
            kind: "PLAYBACK_ERROR",
            errorName: "AbortError",
          });
          return;
        }
        if (
          typeof window === "undefined" ||
          !("speechSynthesis" in window) ||
          typeof window.SpeechSynthesisUtterance === "undefined"
        ) {
          console.warn(
            "[voice-tts] speechSynthesis is unavailable on this device."
          );
          resolve({
            ok: false,
            kind: "VOICE_UNAVAILABLE",
            errorName: "NotSupportedError",
          });
          return;
        }

        const synth = window.speechSynthesis;
        const targetLocale = language === "auto" ? "en-IN" : language;
        const lowerLocale = targetLocale.toLowerCase();
        const baseLang = lowerLocale.split("-")[0];

        let voices: SpeechSynthesisVoice[] = [];
        try {
          voices = synth.getVoices();
        } catch {
          /* Keep the empty voice list when the browser refuses to enumerate */
        }

        const exactVoice = voices.find((v) => v.lang.toLowerCase() === lowerLocale);
        const prefixVoice =
          exactVoice ??
          voices.find(
            (v) =>
              v.lang.toLowerCase().startsWith(`${baseLang}-`) ||
              v.lang.toLowerCase() === baseLang
          );
        const fallbackVoice =
          prefixVoice ??
          voices.find((v) => v.lang.toLowerCase().startsWith("hi-")) ??
          voices.find((v) => v.lang.toLowerCase().startsWith("en-in")) ??
          voices.find((v) => v.lang.toLowerCase().startsWith("en"));

        if (voices.length > 0 && !prefixVoice && baseLang !== "en") {
          console.warn(
            `[voice-tts] No exact speechSynthesis voice for "${targetLocale}"; using ${fallbackVoice?.lang ?? "default"} fallback.`
          );
        }

        if (voices.length > 0 && !fallbackVoice) {
          console.warn(
            "[voice-tts] No usable speechSynthesis voices available on device."
          );
          resolve({
            ok: false,
            kind: "VOICE_UNAVAILABLE",
            errorName: "VoiceUnavailable",
          });
          return;
        }

        const utterance = new window.SpeechSynthesisUtterance(text);
        utterance.lang = prefixVoice
          ? targetLocale
          : fallbackVoice?.lang ?? targetLocale;
        if (fallbackVoice) {
          utterance.voice = fallbackVoice;
        }

        let settled = false;
        let started = false;
        const startTimeout = window.setTimeout(() => {
          if (settled || started) return;
          finish({
            ok: false,
            kind: "PLAYBACK_ERROR",
            errorName: "PlaybackTimeout",
          });
          try {
            synth.cancel();
          } catch {
            /* Ignore */
          }
        }, 5000);

        const onAbort = () => {
          finish({
            ok: false,
            kind: "PLAYBACK_ERROR",
            errorName: "AbortError",
          });
          try {
            synth.cancel();
          } catch {
            /* Ignore */
          }
        };

        function finish(result: FallbackSpeechResult) {
          if (settled) return;
          settled = true;
          window.clearTimeout(startTimeout);
          signal?.removeEventListener("abort", onAbort);
          resolve(result);
        }

        signal?.addEventListener("abort", onAbort, { once: true });

        utterance.onstart = () => {
          started = true;
          window.clearTimeout(startTimeout);
        };
        utterance.onend = () => finish({ ok: true });
        utterance.onerror = (event) => {
          const errorName = event.error || "synthesis-failed";
          if (errorName === "canceled" || errorName === "interrupted") {
            finish({
              ok: false,
              kind: "PLAYBACK_ERROR",
              errorName: "AbortError",
            });
            return;
          }
          const missingVoice =
            errorName === "voice-unavailable" ||
            errorName === "language-unavailable" ||
            errorName === "synthesis-unavailable" ||
            errorName === "audio-hardware";
          finish({
            ok: false,
            kind: missingVoice ? "VOICE_UNAVAILABLE" : "PLAYBACK_ERROR",
            errorName,
          });
        };

        try {
          synth.speak(utterance);
        } catch (err) {
          finish({
            ok: false,
            kind: "PLAYBACK_ERROR",
            errorName: err instanceof Error ? err.name : "SpeechSynthesisError",
          });
        }
      });
    },
    []
  );

  const playNext = useCallback(
    async (sessionAtStart: number) => {
      if (playingRef.current || turnSessionRef.current !== sessionAtStart) {
        return;
      }
      const next = queueRef.current.shift();
      if (!next) {
        onAudioStateChange?.("idle");
        if (streamDoneRef.current) {
          onQueueEmpty?.();
        }
        return;
      }

      playingRef.current = true;
      const signal = abortRef.current?.signal;
      onAudioStateChange?.("loading");

      const blob = token
        ? await fetchTtsOnce(
            next.text,
            next.language,
            next.cacheKeyOverride,
            signal
          )
        : null;

      if (signal?.aborted || turnSessionRef.current !== sessionAtStart) {
        playingRef.current = false;
        onAudioStateChange?.("idle");
        return;
      }

      onAudioStateChange?.("playing");
      if (!firstAudioFiredRef.current) {
        firstAudioFiredRef.current = true;
        onFirstAudio?.();
      }
      onSegmentStart?.(next.id);

      const finishSegment = () => {
        onSegmentDone?.(next.id);
        playingRef.current = false;
        if (turnSessionRef.current === sessionAtStart) {
          void playNext(sessionAtStart);
        }
      };

      const fallBackToDeviceSpeech = async () => {
        const result = await speakFallback(next.text, next.language, signal);
        if (signal?.aborted || turnSessionRef.current !== sessionAtStart) {
          playingRef.current = false;
          return;
        }
        if (!result.ok && result.errorName !== "AbortError") {
          console.warn(
            `[voice-tts] Device speech failed for "${next.language}": ${result.errorName} (${result.kind}).`
          );
          onPlaybackFailure?.(result.kind, next.language);
        }
        finishSegment();
      };

      if (!blob) {
        await fallBackToDeviceSpeech();
        return;
      }

      cleanupCurrentAudio();
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;
      const player = new Audio(url);
      audioRef.current = player;
      let handled = false;

      const handleAudioPlaybackError = (errorName: string) => {
        if (handled) return;
        handled = true;
        player.onended = null;
        player.onerror = null;
        cleanupCurrentAudio();
        if (signal?.aborted || turnSessionRef.current !== sessionAtStart) {
          playingRef.current = false;
          return;
        }
        console.warn(
          `[voice-tts] Server audio playback failed for "${next.language}" (${errorName}); falling back to device speech.`
        );
        void fallBackToDeviceSpeech();
      };

      player.onended = () => {
        if (handled) return;
        handled = true;
        cleanupCurrentAudio();
        finishSegment();
      };
      player.onerror = () => {
        handleAudioPlaybackError("media-error");
      };

      try {
        await player.play();
        if (handled) return;
        if (signal?.aborted || turnSessionRef.current !== sessionAtStart) {
          handled = true;
          cleanupCurrentAudio();
          playingRef.current = false;
          return;
        }
        onServerTtsSuccess?.();
      } catch (err) {
        handleAudioPlaybackError(
          err instanceof Error ? err.name : "PlaybackError"
        );
      }
    },
    [
      cleanupCurrentAudio,
      fetchTtsOnce,
      onAudioStateChange,
      onFirstAudio,
      onPlaybackFailure,
      onQueueEmpty,
      onSegmentDone,
      onSegmentStart,
      onServerTtsSuccess,
      speakFallback,
      token,
    ]
  );

  const beginTurn = useCallback(
    (externalSignal?: AbortSignal) => {
      stopAll();
      streamDoneRef.current = false;
      firstAudioFiredRef.current = false;
      recentSpokenRef.current = "";
      const controller = new AbortController();
      if (externalSignal) {
        if (externalSignal.aborted) {
          controller.abort();
        } else {
          externalSignal.addEventListener("abort", () => controller.abort(), {
            once: true,
          });
        }
      }
      abortRef.current = controller;
    },
    [stopAll]
  );

  const enqueueSentence = useCallback(
    (
      rawText: string,
      language = "auto",
      forceFlush = false,
      cacheKeyOverride?: string
    ): { segmentId: number; text: string } | null => {
      const combined = `${pendingFragmentRef.current} ${rawText}`.trim();
      if (!combined) return null;

      if (!forceFlush && combined.length < 24) {
        pendingFragmentRef.current = combined;
        return null;
      }

      pendingFragmentRef.current = "";
      recentSpokenRef.current = `${recentSpokenRef.current} ${combined}`.slice(
        -500
      );

      const segmentId = nextSegmentIdRef.current++;
      queueRef.current.push({
        id: segmentId,
        text: combined,
        language,
        cacheKeyOverride,
      });
      void playNext(turnSessionRef.current);
      return { segmentId, text: combined };
    },
    [playNext]
  );

  const enqueueGreeting = useCallback(
    (text: string, language: string, greetingKey: string) => {
      return enqueueSentence(
        text,
        language,
        true,
        `greeting:${language}:${greetingKey}`
      );
    },
    [enqueueSentence]
  );

  const finishTurn = useCallback(
    (
      remainingText: string,
      language = "auto"
    ): { segmentId: number; text: string } | null => {
      streamDoneRef.current = true;
      const rest = remainingText.trim();
      if (rest || pendingFragmentRef.current) {
        return enqueueSentence(rest, language, true);
      } else if (!playingRef.current && queueRef.current.length === 0) {
        onAudioStateChange?.("idle");
        onQueueEmpty?.();
      }
      return null;
    },
    [enqueueSentence, onAudioStateChange, onQueueEmpty]
  );

  const isEcho = useCallback((transcript: string) => {
    const clean = transcript
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, "")
      .trim();
    if (!clean || clean.length < 4) return false;
    const spoken = recentSpokenRef.current
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, "");
    return spoken.includes(clean);
  }, []);

  return {
    beginTurn,
    enqueueSentence,
    enqueueGreeting,
    finishTurn,
    stopAll,
    isEcho,
  };
}
