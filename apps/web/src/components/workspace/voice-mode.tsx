"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AudioLines, Loader2, Sparkles } from "lucide-react";
import { useVoiceTtsQueue } from "../../lib/use-voice-tts-queue";
import type { Message as ChatMessage } from "./types";
import { CallControls } from "./voice/CallControls";
import { ComposerBar } from "./voice/ComposerBar";
import { LanguageMenu, type GreetingPhase } from "./voice/LanguageMenu";
import { TranscriptStage } from "./voice/TranscriptStage";
import { VoiceNoticeToast, type VoiceNotice } from "./voice/VoiceNoticeToast";
import { VoiceOrb } from "./voice/VoiceOrb";
import {
  VOICE_LANGUAGES,
  formatVoiceError,
  getVoiceLanguage,
  type VoiceCallState,
  type VoiceErrorKind,
  type VoiceLanguageCode,
} from "./voice/types";

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult:
    | ((ev: {
        results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }>;
      }) => void)
    | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface VoiceModeProps {
  open: boolean;
  token: string;
  resolvedTheme?: "dark" | "light";
  messages?: ChatMessage[];
  lastReply?: string;
  onClose: () => void;
  onSend: (
    text: string,
    onDelta?: (chunk: string) => void,
    regenerate?: boolean,
    options?: { voice?: boolean; language?: string }
  ) => Promise<string>;
  onStop?: () => void;
}

const VOICE_NOTICE_COOLDOWN_MS = 60_000;

function normalizeLanguageCode(raw: string | null): VoiceLanguageCode {
  const found = VOICE_LANGUAGES.find((l) => l.code === raw);
  return found ? found.code : "auto";
}

export function VoiceMode({
  open,
  token,
  onClose,
  onSend,
  onStop,
}: VoiceModeProps) {
  const [callState, setCallState] = useState<VoiceCallState>("LISTENING");
  const [greetingPhase, setGreetingPhase] = useState<GreetingPhase>("idle");
  const [muted, setMuted] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [userTranscript, setUserTranscript] = useState("");
  const [aiResponse, setAiResponse] = useState("");
  const [voiceNotice, setVoiceNotice] = useState<VoiceNotice | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [textDraft, setTextDraft] = useState("");
  const [language, setLanguage] = useState<VoiceLanguageCode>(() => {
    if (typeof window === "undefined") return "auto";
    try {
      return normalizeLanguageCode(localStorage.getItem("chatops_voice_lang"));
    } catch {
      return "auto";
    }
  });

  const stateRef = useRef<VoiceCallState>("LISTENING");
  const mutedRef = useRef(false);
  const openRef = useRef(open);
  openRef.current = open;
  const languageRef = useRef<VoiceLanguageCode>(language);
  languageRef.current = language;

  const onSendRef = useRef(onSend);
  onSendRef.current = onSend;
  const onStopRef = useRef(onStop ?? (() => {}));
  onStopRef.current = onStop ?? (() => {});

  const turnIdRef = useRef(0);
  const recSessionIdRef = useRef(0);
  const langSwitchSessionRef = useRef(0);
  const langSwitchAbortRef = useRef<AbortController | null>(null);
  const greetingDebounceRef = useRef<number | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const restartAttemptsRef = useRef(0);
  const debounceTimerRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const freqDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const streamDoneRef = useRef(true);
  const lastNoticeKeyRef = useRef("");
  const lastNoticeAtRef = useRef(0);
  const manualNoticeDismissedAtRef = useRef(0);
  const ttsCooldownUntilRef = useRef(0);

  const setSafeState = useCallback((next: VoiceCallState) => {
    stateRef.current = next;
    setCallState(next);
  }, []);

  const resetNoticeState = useCallback(() => {
    lastNoticeKeyRef.current = "";
    lastNoticeAtRef.current = 0;
    manualNoticeDismissedAtRef.current = 0;
    setVoiceNotice(null);
  }, []);

  // Single gate for all Voice Mode notices:
  // - only called on real playback/recognition failures, never on routine 429 fallback
  // - suppressed in Auto mode
  // - suppressed for the cooldown window after a manual dismissal
  // - deduped by rendered message for the cooldown window
  const showVoiceNotice = useCallback(
    (
      kind: VoiceErrorKind,
      locale: string,
      options?: { inCooldown?: boolean }
    ) => {
      if (languageRef.current === "auto" || locale === "auto") return;

      const now = Date.now();
      if (
        manualNoticeDismissedAtRef.current > 0 &&
        now - manualNoticeDismissedAtRef.current < VOICE_NOTICE_COOLDOWN_MS
      ) {
        return;
      }

      const message = formatVoiceError(kind, locale);
      if (
        lastNoticeKeyRef.current === message &&
        now - lastNoticeAtRef.current < VOICE_NOTICE_COOLDOWN_MS
      ) {
        return;
      }

      lastNoticeKeyRef.current = message;
      lastNoticeAtRef.current = now;
      setVoiceNotice({
        message,
        inCooldown: options?.inCooldown ?? false,
      });
    },
    []
  );

  const {
    beginTurn,
    enqueueSentence,
    enqueueGreeting,
    finishTurn,
    stopAll: stopTtsQueue,
  } = useVoiceTtsQueue({
      token,
      onAudioStateChange: (audioState) => {
        if (!openRef.current) return;
        if (
          stateRef.current === "LOADING_GREETING" ||
          stateRef.current === "GREETING_PLAYING"
        ) {
          if (audioState === "loading") {
            setGreetingPhase("LOADING_GREETING");
            setSafeState("LOADING_GREETING");
          } else if (audioState === "playing") {
            setGreetingPhase("PLAYING");
            setSafeState("GREETING_PLAYING");
          } else {
            setGreetingPhase("idle");
          }
        } else if (audioState === "idle") {
          setGreetingPhase("idle");
        }
      },
      onFirstAudio: () => {
        if (!openRef.current || mutedRef.current) return;
        if (
          stateRef.current !== "GREETING_PLAYING" &&
          stateRef.current !== "LOADING_GREETING"
        ) {
          setSafeState("SPEAKING");
        }
      },
      onServerTtsSuccess: () => {
        if (!openRef.current) return;
        setVoiceNotice(null);
      },
      onQueueEmpty: () => {
        if (!streamDoneRef.current || !openRef.current) return;
        if (stateRef.current === "ENDED") return;
        setGreetingPhase("idle");
        setSafeState(mutedRef.current ? "MUTED" : "LISTENING");
      },
      onRateLimit: (_locale, cooldownMs) => {
        // Routine 429 -> device speech fallback. Track cooldown only; never toast.
        ttsCooldownUntilRef.current = Date.now() + cooldownMs;
      },
      onPlaybackFailure: (kind, locale) => {
        showVoiceNotice(kind, locale, {
          inCooldown: Date.now() < ttsCooldownUntilRef.current,
        });
      },
    });

  const stopRecognition = useCallback(() => {
    recSessionIdRef.current += 1;
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        /* Ignore */
      }
      recognitionRef.current = null;
    }
  }, []);

  const releaseAllAudio = useCallback(() => {
    if (greetingDebounceRef.current !== null) {
      window.clearTimeout(greetingDebounceRef.current);
      greetingDebounceRef.current = null;
    }
    langSwitchAbortRef.current?.abort();
    langSwitchAbortRef.current = null;
    stopRecognition();
    stopTtsQueue();
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        /* Ignore */
      }
      audioCtxRef.current = null;
      analyserRef.current = null;
      freqDataRef.current = null;
    }
  }, [stopRecognition, stopTtsQueue]);

  const interruptTurn = useCallback(() => {
    turnIdRef.current += 1;
    streamDoneRef.current = true;
    setGreetingPhase("idle");
    onStopRef.current();
    stopTtsQueue();
  }, [stopTtsQueue]);

  const handleEndCall = useCallback(() => {
    langSwitchSessionRef.current += 1;
    resetNoticeState();
    setErrorMessage("");
    setSafeState("ENDED");
    setLangMenuOpen(false);
    interruptTurn();
    releaseAllAudio();
    onClose();
  }, [
    resetNoticeState,
    setSafeState,
    interruptTurn,
    releaseAllAudio,
    onClose,
  ]);

  const sendVoiceTurn = useCallback(
    async (text: string, activeLanguage: VoiceLanguageCode) => {
      const trimmed = text.trim();
      if (!trimmed || !openRef.current) return;

      const myTurnId = ++turnIdRef.current;
      streamDoneRef.current = false;
      setVoiceNotice(null);
      setErrorMessage("");
      setUserTranscript(trimmed);
      setAiResponse("");
      setSafeState("PROCESSING");
      beginTurn();

      let streamedText = "";
      let sentenceBuffer = "";

      try {
        const reply = await onSendRef.current(
          trimmed,
          (chunk) => {
            if (turnIdRef.current !== myTurnId || !openRef.current) return;
            streamedText += chunk;
            setAiResponse(streamedText);

            if (!mutedRef.current) {
              sentenceBuffer += chunk;
              const match = sentenceBuffer.match(
                /^([\s\S]*?[.?!।\n]+)\s*([\s\S]*)$/
              );
              if (match) {
                const complete = match[1].trim();
                sentenceBuffer = match[2];
                enqueueSentence(complete, activeLanguage);
              }
            }
          },
          false,
          { voice: true, language: activeLanguage }
        );

        if (turnIdRef.current !== myTurnId || !openRef.current) return;

        streamDoneRef.current = true;
        const finalReply = (reply ?? streamedText).trim();

        if (!finalReply) {
          setErrorMessage("Could not get a response. Please try again.");
          setSafeState(mutedRef.current ? "MUTED" : "LISTENING");
          return;
        }

        setAiResponse(finalReply);
        if (!mutedRef.current) {
          const flushed = finishTurn(sentenceBuffer, activeLanguage);
          if (!flushed && stateRef.current === "PROCESSING") {
            setSafeState("LISTENING");
          }
        } else {
          setSafeState("MUTED");
        }
      } catch {
        if (turnIdRef.current !== myTurnId || !openRef.current) return;
        streamDoneRef.current = true;
        setErrorMessage("Connection error. Please try again.");
        setSafeState(mutedRef.current ? "MUTED" : "LISTENING");
      }
    },
    [setSafeState, beginTurn, enqueueSentence, finishTurn]
  );

  const startRecognition = useCallback(
    (langCode: VoiceLanguageCode) => {
      stopRecognition();
      if (!openRef.current || mutedRef.current) return;

      const SpeechRec =
        (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

      if (typeof SpeechRec !== "function") return;

      const sessionId = ++recSessionIdRef.current;

      try {
        const rec = new (SpeechRec as new () => SpeechRecognitionInstance)();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = langCode === "auto" ? "en-IN" : langCode;

        rec.onresult = (event) => {
          if (recSessionIdRef.current !== sessionId) return;
          const result = event.results[event.results.length - 1];
          const text = result?.[0]?.transcript?.trim() ?? "";
          if (!text || stateRef.current !== "LISTENING") return;

          setUserTranscript(text);
          if (debounceTimerRef.current !== null) {
            window.clearTimeout(debounceTimerRef.current);
          }

          const sendNow = () => {
            debounceTimerRef.current = null;
            if (
              recSessionIdRef.current !== sessionId ||
              !openRef.current ||
              stateRef.current !== "LISTENING"
            ) {
              return;
            }
            void sendVoiceTurn(text, langCode);
          };

          if (result?.isFinal) {
            sendNow();
          } else {
            debounceTimerRef.current = window.setTimeout(sendNow, 750);
          }
        };

        rec.onerror = (ev) => {
          if (recSessionIdRef.current !== sessionId) return;
          const err = ev?.error ?? "";
          if (err === "language-not-supported" || err === "network") {
            console.warn(`[voice-stt] SpeechRecognition error "${err}" for "${langCode}".`);
            showVoiceNotice("VOICE_UNAVAILABLE", langCode, {
              inCooldown: Date.now() < ttsCooldownUntilRef.current,
            });
            return;
          }
          if (err === "not-allowed" || err === "service-not-allowed") {
            setErrorMessage("Microphone permission denied.");
            setSafeState("MUTED");
            mutedRef.current = true;
            setMuted(true);
          }
        };

        rec.onend = () => {
          if (recSessionIdRef.current !== sessionId) return;
          recognitionRef.current = null;
          if (
            !openRef.current ||
            mutedRef.current ||
            stateRef.current === "ENDED"
          ) {
            return;
          }
          const delay = Math.min(2000, 250 * 2 ** restartAttemptsRef.current);
          restartAttemptsRef.current += 1;
          restartTimerRef.current = window.setTimeout(() => {
            if (
              recSessionIdRef.current === sessionId &&
              openRef.current &&
              !mutedRef.current
            ) {
              startRecognition(langCode);
            }
          }, delay);
        };

        rec.start();
        recognitionRef.current = rec;
        restartAttemptsRef.current = 0;
      } catch {
        recognitionRef.current = null;
      }
    },
    [stopRecognition, sendVoiceTurn, setSafeState, showVoiceNotice]
  );

  const startSession = useCallback(async () => {
    if (!token) {
      setErrorMessage("Sign in to start a voice conversation.");
      return;
    }
    setErrorMessage("");
    mutedRef.current = false;
    setMuted(false);
    setSafeState("LISTENING");

    if (!mediaStreamRef.current && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        if (!openRef.current || mutedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;
          const data = new Uint8Array(
            new ArrayBuffer(analyser.frequencyBinCount)
          );
          source.connect(analyser);
          audioCtxRef.current = ctx;
          analyserRef.current = analyser;
          freqDataRef.current = data;
        }
      } catch {
        /* Ambient fallback when mic unavailable */
      }
    }

    startRecognition(languageRef.current);
  }, [token, setSafeState, startRecognition]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    setVoiceNotice(null);
    setErrorMessage("");

    if (nextMuted) {
      interruptTurn();
      stopRecognition();
      setSafeState("MUTED");
    } else {
      setSafeState("LISTENING");
      void startSession();
    }
  }, [interruptTurn, stopRecognition, setSafeState, startSession]);

  const handleLanguageSelect = useCallback(
    (nextLang: VoiceLanguageCode) => {
      setLangMenuOpen(false);
      setLanguage(nextLang);
      languageRef.current = nextLang;
      setVoiceNotice(null);
      setErrorMessage("");
      setUserTranscript("");
      setAiResponse("");
      try {
        localStorage.setItem("chatops_voice_lang", nextLang);
      } catch {
        /* Ignore */
      }

      if (greetingDebounceRef.current !== null) {
        window.clearTimeout(greetingDebounceRef.current);
        greetingDebounceRef.current = null;
      }
      langSwitchAbortRef.current?.abort();
      const switchController = new AbortController();
      langSwitchAbortRef.current = switchController;
      const switchSessionId = ++langSwitchSessionRef.current;

      interruptTurn();
      stopRecognition();

      if (!mutedRef.current) {
        startRecognition(nextLang);
      }

      const langMeta = getVoiceLanguage(nextLang);
      if (nextLang === "auto" || !langMeta.greeting || mutedRef.current) {
        setGreetingPhase("idle");
        setSafeState(mutedRef.current ? "MUTED" : "LISTENING");
        return;
      }

      setGreetingPhase("LOADING_GREETING");
      setSafeState("LOADING_GREETING");

      greetingDebounceRef.current = window.setTimeout(() => {
        greetingDebounceRef.current = null;
        if (
          langSwitchSessionRef.current !== switchSessionId ||
          switchController.signal.aborted ||
          !openRef.current ||
          mutedRef.current
        ) {
          return;
        }
        streamDoneRef.current = true;
        beginTurn(switchController.signal);
        enqueueGreeting(langMeta.greeting!, nextLang, nextLang);
      }, 300);
    },
    [
      interruptTurn,
      stopRecognition,
      setSafeState,
      beginTurn,
      enqueueGreeting,
      startRecognition,
    ]
  );

  // Keyboard shortcuts: Esc closes popover (or ends call), M toggles mute
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (!langMenuOpen) {
          handleEndCall();
        }
      } else if (
        e.key.toLowerCase() === "m" &&
        !langMenuOpen &&
        document.activeElement?.tagName !== "INPUT"
      ) {
        e.preventDefault();
        handleToggleMute();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, langMenuOpen, handleEndCall, handleToggleMute]);

  const handleManualDismissNotice = useCallback(() => {
    manualNoticeDismissedAtRef.current = Date.now();
    setVoiceNotice(null);
  }, []);

  const handleAutoDismissNotice = useCallback(() => {
    setVoiceNotice(null);
  }, []);

  const handleRetryVoice = useCallback(() => {
    setVoiceNotice(null);
    if (!mutedRef.current) {
      startRecognition(languageRef.current);
    }
  }, [startRecognition]);

  // Lifecycle on open/close
  useEffect(() => {
    if (!open) return;
    setUserTranscript("");
    setAiResponse("");
    setErrorMessage("");
    resetNoticeState();
    void startSession();
    return () => {
      interruptTurn();
      releaseAllAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-between overflow-hidden bg-[#070b0f] px-6 py-8 text-slate-100"
      role="dialog"
      aria-modal="true"
      aria-label="Voice Mode"
    >
      {/* Subtle radial ambient background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(56,189,248,0.09)_0%,rgba(15,23,42,0.22)_35%,rgba(7,11,15,0)_70%)]"
      />

      {/* Top-right language selector */}
      <LanguageMenu
        open={langMenuOpen}
        value={language}
        greetingPhase={greetingPhase}
        onToggle={() => setLangMenuOpen((prev) => !prev)}
        onClose={() => setLangMenuOpen(false)}
        onSelect={handleLanguageSelect}
      />

      {/* Top spacer / transient greeting indicator */}
      <div className="relative z-10 flex h-8 items-center justify-center pt-2">
        {(callState === "LOADING_GREETING" ||
          callState === "GREETING_PLAYING") && (
          <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
            {callState === "LOADING_GREETING" ? (
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-sky-400"
                aria-hidden="true"
              />
            ) : (
              <AudioLines
                className="h-3.5 w-3.5 animate-pulse text-sky-400"
                aria-hidden="true"
              />
            )}
            <span>
              {callState === "LOADING_GREETING"
                ? "Loading greeting..."
                : "Playing greeting..."}
            </span>
          </div>
        )}
      </div>

      {/* Center: Orb + Status + Live Transcript */}
      <main className="relative z-10 flex w-full max-w-2xl flex-1 flex-col items-center justify-center gap-2">
        <VoiceOrb
          callState={callState}
          analyserRef={analyserRef}
          freqDataRef={freqDataRef}
          onTap={() => {
            if (
              callState === "SPEAKING" ||
              callState === "PROCESSING" ||
              callState === "GREETING_PLAYING" ||
              callState === "LOADING_GREETING"
            ) {
              interruptTurn();
              setSafeState(mutedRef.current ? "MUTED" : "LISTENING");
            } else {
              handleToggleMute();
            }
          }}
        />

        <TranscriptStage
          callState={callState}
          userTranscript={userTranscript}
          aiResponse={aiResponse}
          errorMessage={errorMessage}
        />
      </main>

      <VoiceNoticeToast
        notice={voiceNotice}
        activeLanguage={language}
        onDismiss={handleManualDismissNotice}
        onAutoDismiss={handleAutoDismissNotice}
        onSwitchLanguage={handleLanguageSelect}
        onRetryVoice={handleRetryVoice}
      />

      {/* Bottom stack: Composer + Mute / End Call */}
      <footer className="relative z-10 flex w-full max-w-lg flex-col items-center gap-4 pb-2">
        <ComposerBar
          value={textDraft}
          disabled={!token}
          onChange={setTextDraft}
          onSubmit={() => {
            const q = textDraft.trim();
            if (!q) return;
            setTextDraft("");
            void sendVoiceTurn(q, languageRef.current);
          }}
        />

        <CallControls
          muted={muted}
          onToggleMute={handleToggleMute}
          onEndCall={handleEndCall}
        />
      </footer>

      {/* Subtle bottom-right sparkle accent */}
      <Sparkles
        aria-hidden="true"
        className="pointer-events-none fixed right-7 bottom-7 h-5 w-5 text-white/15"
      />
    </div>
  );
}
