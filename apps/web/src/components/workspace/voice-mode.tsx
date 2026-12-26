"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "../../lib/api";

type VoiceState = "idle" | "listening" | "thinking" | "speaking" | "muted";

const VOICE_LANGUAGES = [
  { code: "auto", label: "Auto" },
  { code: "en-IN", label: "English (India)" },
  { code: "en-US", label: "English (US)" },
  { code: "hi-IN", label: "Hindi" },
  { code: "bn-IN", label: "Bengali" },
  { code: "mr-IN", label: "Marathi" },
  { code: "gu-IN", label: "Gujarati" },
  { code: "te-IN", label: "Telugu" },
  { code: "ta-IN", label: "Tamil" },
  { code: "kn-IN", label: "Kannada" },
  { code: "as-IN", label: "Assamese" },
  { code: "ne-NP", label: "Nepali" },
  { code: "bho-IN", label: "Bhojpuri" },
] as const;

interface GlobePoint {
  x: number;
  y: number;
  z: number;
  lat: number;
  lon: number;
}

const VOICE_REPLIES = [
  "I'm listening. Tell me what you'd like to build or explore today.",
  "Got it. I can break that down into steps and draft the implementation for you.",
  "Here's a quick summary: everything is aligned and ready whenever you want to proceed.",
];

function createGlobePoints(count = 420): GlobePoint[] {
  const pts: GlobePoint[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i += 1) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    pts.push({
      x,
      y,
      z,
      lat: Math.asin(Math.max(-1, Math.min(1, y))),
      lon: Math.atan2(z, x),
    });
  }
  return pts;
}

interface VoiceModeProps {
  open: boolean;
  token: string;
  resolvedTheme: "dark" | "light";
  lastReply: string;
  onClose: () => void;
  onSend: (text: string) => Promise<string>;
}

export function VoiceMode({
  open,
  token,
  resolvedTheme,
  lastReply,
  onClose,
  onSend,
}: VoiceModeProps) {
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [muted, setMuted] = useState(false);
  const [conversationActive, setConversationActive] = useState(false);
  const [title, setTitle] = useState("Ready to talk");
  const [subtitle, setSubtitle] = useState("Tap the orb or microphone to begin");
  const [authAlert, setAuthAlert] = useState("");
  const [textDraft, setTextDraft] = useState("");
  const [language, setLanguage] = useState<string>(() => {
    if (typeof window === "undefined") return "auto";
    try {
      return localStorage.getItem("chatops_voice_lang") ?? "auto";
    } catch {
      return "auto";
    }
  });

  const globePoints = useMemo(() => createGlobePoints(420), []);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const talkBtnRef = useRef<HTMLButtonElement>(null);

  const stateRef = useRef<VoiceState>("idle");
  stateRef.current = voiceState;
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const activeRef = useRef(false);
  activeRef.current = conversationActive;
  const openRef = useRef(open);
  openRef.current = open;

  const visualRef = useRef({
    spin: 0.24,
    wave: 0.014,
    speak: 0,
    energy: 0,
    tintBlue: 0,
    dim: 0,
    scale: 1,
  });
  const clockRef = useRef(0);
  const rotYRef = useRef(0);
  const frameIdRef = useRef<number | null>(null);
  const lastFrameRef = useRef(0);
  const speakTimerRef = useRef<number | null>(null);
  const replyIndexRef = useRef(0);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const freqDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const debounceTimerRef = useRef<number | null>(null);

  const releaseAudio = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        /* Ignore */
      }
      recognitionRef.current = null;
    }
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
  }, []);

  const stopSpeech = useCallback(() => {
    if (speakTimerRef.current !== null) {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* Ignore */
      }
    }
  }, []);

  const renderVoiceGlobeFrame = useCallback(
    (dt: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = canvas.clientWidth || 300;
      const pixelSize = Math.round(size * dpr);
      if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
        canvas.width = pixelSize;
        canvas.height = pixelSize;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const cx = size * 0.5;
      const cy = size * 0.5;
      const baseRadius = size * 0.34;
      const curState = stateRef.current;

      let targetSpin = 0.24;
      let targetWave = 0.014;
      let targetSpeak = 0;
      let targetBlue = 0;
      let targetDim = 0;
      let targetScale = 1;

      if (curState === "listening") {
        targetSpin = 0.52;
        targetWave = 0.055;
        targetBlue = 0.65;
        targetScale = 1.03;
      } else if (curState === "thinking") {
        targetSpin = 1.05;
        targetWave = 0.04;
        targetBlue = 0.28;
        targetScale = 0.98;
      } else if (curState === "speaking") {
        targetSpin = 0.72;
        targetWave = 0.05;
        targetSpeak = 1;
        targetBlue = 0.08;
        targetScale = 1.06;
      } else if (curState === "muted") {
        targetSpin = 0.1;
        targetWave = 0.005;
        targetDim = 0.58;
        targetScale = 0.94;
      }

      let realEnergy = 0;
      if (analyserRef.current && freqDataRef.current && curState === "listening") {
        analyserRef.current.getByteFrequencyData(freqDataRef.current);
        let sum = 0;
        const bins = Math.min(24, freqDataRef.current.length);
        for (let i = 1; i < bins; i += 1) sum += freqDataRef.current[i];
        realEnergy = Math.min(1, (sum / Math.max(1, bins - 1) / 255) * 2.2);
      }

      let targetEnergy = realEnergy;
      const clock = clockRef.current;
      if (curState === "listening" && realEnergy < 0.02) {
        targetEnergy =
          0.24 + Math.sin(clock * 2.1) * 0.12 + Math.sin(clock * 4.7) * 0.08;
      } else if (curState === "speaking") {
        const syllable = Math.abs(Math.sin(clock * 5.6)) * 0.55;
        const cadence = Math.abs(Math.sin(clock * 2.4 + 0.7)) * 0.35;
        const micro = (Math.sin(clock * 11.3) * 0.5 + 0.5) * 0.22;
        targetEnergy = Math.min(1, 0.25 + syllable + cadence + micro);
      }

      const v = visualRef.current;
      const lerp = Math.min(1, dt * 6.5);
      v.spin += (targetSpin - v.spin) * lerp;
      v.wave += (targetWave - v.wave) * lerp;
      v.speak += (targetSpeak - v.speak) * lerp;
      v.energy += (targetEnergy - v.energy) * Math.min(1, dt * 11);
      v.tintBlue += (targetBlue - v.tintBlue) * lerp;
      v.dim += (targetDim - v.dim) * lerp;
      v.scale += (targetScale - v.scale) * lerp;

      clockRef.current += dt;
      rotYRef.current += dt * v.spin;
      const rotX = 0.22 + Math.sin(clockRef.current * 0.55) * 0.12;

      const cosY = Math.cos(rotYRef.current);
      const sinY = Math.sin(rotYRef.current);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      const isLightTheme = document.documentElement.dataset.theme === "light";

      const glowRadius = baseRadius * (1.28 + v.energy * 0.24);
      const coreGlow = ctx.createRadialGradient(
        cx,
        cy,
        baseRadius * 0.1,
        cx,
        cy,
        glowRadius
      );
      const glowAlpha =
        (isLightTheme ? 0.08 : 0.07 + v.energy * 0.09) * (1 - v.dim * 0.7);
      const gr = isLightTheme ? 28 : Math.round(244 - v.tintBlue * 130);
      const gg = isLightTheme
        ? Math.round(28 + v.tintBlue * 81)
        : Math.round(243 - v.tintBlue * 58);
      const gb = isLightTheme
        ? Math.round(26 + v.tintBlue * 170)
        : Math.round(239 + v.tintBlue * 14);
      coreGlow.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, ${glowAlpha.toFixed(3)})`);
      coreGlow.addColorStop(
        1,
        isLightTheme ? "rgba(247, 246, 242, 0)" : "rgba(37, 37, 35, 0)"
      );
      ctx.fillStyle = coreGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      const breathe = 1 + Math.sin(clockRef.current * 1.45) * 0.018;
      const radiusBase = baseRadius * v.scale * breathe;

      const baseR = isLightTheme ? 28 : Math.round(238 - v.tintBlue * 124);
      const baseG = isLightTheme
        ? Math.round(28 + v.tintBlue * 81)
        : Math.round(237 - v.tintBlue * 53);
      const baseB = isLightTheme
        ? Math.round(26 + v.tintBlue * 170)
        : Math.round(231 + v.tintBlue * 18);

      const projected = new Array(globePoints.length);
      for (let i = 0; i < globePoints.length; i += 1) {
        const p = globePoints[i];
        const ripple =
          Math.sin(p.lat * 5 - clockRef.current * 3.6 + p.lon * 2) *
          v.wave *
          (0.55 + v.energy * 1.65);

        const speakMorph =
          v.speak *
          (Math.sin(p.lat * 4 + clockRef.current * 7.2) * 0.065 +
            Math.cos(p.lon * 3 - clockRef.current * 5.8) * 0.05) *
          (0.35 + v.energy * 1.25);

        const radialPush =
          1 + ripple + speakMorph + v.energy * (v.speak * 0.08 + 0.025);

        const px = p.x * radialPush;
        const py = p.y * radialPush;
        const pz = p.z * radialPush;

        const rx = px * cosY + pz * sinY;
        const rz1 = -px * sinY + pz * cosY;
        const ry = py * cosX - rz1 * sinX;
        const rz = py * sinX + rz1 * cosX;

        const perspective = 2.6 / (2.6 - rz);
        const sx = cx + rx * radiusBase * perspective;
        const sy = cy + ry * radiusBase * perspective;
        const depthNorm = (rz + 1.15) / 2.3;

        projected[i] = { sx, sy, rz, depthNorm, perspective };
      }

      projected.sort((a, b) => a.rz - b.rz);

      for (let i = 0; i < projected.length; i += 1) {
        const pt = projected[i];
        const clampedDepth = Math.max(0, Math.min(1, pt.depthNorm));
        const dotSize =
          (0.95 + clampedDepth * 1.85) *
          (1 + v.energy * v.speak * 0.24) *
          (0.88 + pt.perspective * 0.14);

        const alpha =
          (0.14 + Math.pow(clampedDepth, 1.35) * 0.84) *
          (1 - v.dim * 0.62) *
          (0.92 + v.energy * 0.12);

        ctx.fillStyle = `rgba(${baseR}, ${baseG}, ${baseB}, ${Math.min(1, alpha).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, dotSize, 0, Math.PI * 2);
        ctx.fill();
      }

      if (v.speak > 0.08) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.sin(clockRef.current * 1.2) * 0.12);
        ctx.scale(1, 0.34 + Math.sin(clockRef.current * 2.5) * 0.05);
        ctx.beginPath();
        ctx.arc(0, 0, radiusBase * (1.16 + v.energy * 0.12), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${baseR}, ${baseG}, ${baseB}, ${(
          v.speak *
          0.22 *
          (0.5 + v.energy)
        ).toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();
      }
    },
    [globePoints]
  );

  // Re-render globe immediately when theme switches while open
  useEffect(() => {
    if (open) {
      renderVoiceGlobeFrame(0.016);
    }
  }, [open, resolvedTheme, renderVoiceGlobeFrame]);

  // Reset & start animation loop on open
  useEffect(() => {
    if (!open) {
      setConversationActive(false);
      setMuted(false);
      setVoiceState("idle");
      setAuthAlert("");
      stopSpeech();
      releaseAudio();
      if (frameIdRef.current !== null) {
        window.cancelAnimationFrame(frameIdRef.current);
        frameIdRef.current = null;
      }
      return;
    }

    clockRef.current = 0;
    rotYRef.current = 0;
    setVoiceState("idle");
    setTitle("Ready to talk");
    setSubtitle("Tap the orb or microphone to begin");
    setAuthAlert("");
    window.setTimeout(() => talkBtnRef.current?.focus(), 20);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderVoiceGlobeFrame(0.016);
    if (reduced) return;

    lastFrameRef.current = performance.now();
    const tick = (now: number) => {
      if (!openRef.current) {
        frameIdRef.current = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.004, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;
      renderVoiceGlobeFrame(dt);
      frameIdRef.current = window.requestAnimationFrame(tick);
    };
    frameIdRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (frameIdRef.current !== null) {
        window.cancelAnimationFrame(frameIdRef.current);
        frameIdRef.current = null;
      }
    };
  }, [open, renderVoiceGlobeFrame, releaseAudio, stopSpeech]);

  const closeVoiceMode = useCallback(() => {
    setConversationActive(false);
    setMuted(false);
    stopSpeech();
    releaseAudio();
    onClose();
  }, [onClose, releaseAudio, stopSpeech]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        closeVoiceMode();
      } else if (e.key.toLowerCase() === "m") {
        setMuted((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, closeVoiceMode]);

  useEffect(() => {
    if (open && !mutedRef.current) {
      void startListeningSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function speakVoiceReply(customLine?: string) {
    if (voiceState === "speaking" && !customLine) {
      stopSpeech();
      if (activeRef.current && !mutedRef.current) {
        setVoiceState("listening");
        setTitle("Listening…");
        setSubtitle("Speak naturally — tap the orb or pause anytime");
      } else {
        setVoiceState(mutedRef.current ? "muted" : "idle");
        setTitle(mutedRef.current ? "Microphone muted" : "Ready to talk");
        setSubtitle(
          mutedRef.current
            ? "Tap mute to resume listening"
            : "Tap the orb or microphone to begin"
        );
      }
      return;
    }

    stopSpeech();
    const line =
      customLine ||
      lastReply ||
      VOICE_REPLIES[replyIndexRef.current % VOICE_REPLIES.length];
    if (!customLine) replyIndexRef.current += 1;

    setVoiceState("speaking");
    setTitle("Speaking…");
    setSubtitle(line);

    const finishSpeaking = () => {
      if (!openRef.current || stateRef.current !== "speaking") return;
      if (activeRef.current && !mutedRef.current) {
        setVoiceState("listening");
        setTitle("Listening…");
        setSubtitle("Speak naturally — tap the orb or pause anytime");
      } else if (mutedRef.current) {
        setVoiceState("muted");
        setTitle("Microphone muted");
        setSubtitle("Tap mute to resume listening");
      } else {
        setVoiceState("idle");
        setTitle("Ready to talk");
        setSubtitle("Tap the orb or microphone to begin");
      }
    };

    if (token) {
      void apiFetch("/api/voice/tts", token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: line.slice(0, 500), voice_name: "Aoede" }),
      })
        .then((res) => res.blob())
        .then((blob) => {
          if (!openRef.current || stateRef.current !== "speaking") return;
          const url = URL.createObjectURL(blob);
          const player = new Audio(url);
          player.onended = () => {
            URL.revokeObjectURL(url);
            finishSpeaking();
          };
          player.onerror = () => {
            URL.revokeObjectURL(url);
            finishSpeaking();
          };
          void player.play().catch(finishSpeaking);
        })
        .catch(() => {
          if ("speechSynthesis" in window && typeof window.SpeechSynthesisUtterance !== "undefined") {
            const utterance = new window.SpeechSynthesisUtterance(line);
            utterance.onend = finishSpeaking;
            utterance.onerror = finishSpeaking;
            window.speechSynthesis.speak(utterance);
          } else {
            finishSpeaking();
          }
        });
      return;
    }

    if ("speechSynthesis" in window && typeof window.SpeechSynthesisUtterance !== "undefined") {
      try {
        const utterance = new window.SpeechSynthesisUtterance(line);
        utterance.rate = 1.02;
        utterance.pitch = 1.0;
        utterance.onend = finishSpeaking;
        utterance.onerror = finishSpeaking;
        window.speechSynthesis.speak(utterance);
        speakTimerRef.current = window.setTimeout(finishSpeaking, 9000);
        return;
      } catch {
        /* Fallback timer */
      }
    }
    speakTimerRef.current = window.setTimeout(finishSpeaking, 4200);
  }

  async function startListeningSession() {
    if (!token) {
      setAuthAlert("Sign in to start a voice conversation.");
      return;
    }
    setAuthAlert("");
    stopSpeech();
    activeRef.current = true;
    mutedRef.current = false;
    setConversationActive(true);
    setMuted(false);
    setVoiceState("listening");
    setTitle("Listening…");
    setSubtitle("Speak naturally — tap the orb or pause anytime");

    if (!mediaStreamRef.current && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!openRef.current || !activeRef.current || mutedRef.current) {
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
          const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
          source.connect(analyser);
          audioCtxRef.current = ctx;
          analyserRef.current = analyser;
          freqDataRef.current = data;
        }
      } catch {
        /* Ambient listening fallback */
      }
    }

    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    if (typeof SpeechRec === "function" && !recognitionRef.current && openRef.current) {
      try {
        const rec = new (SpeechRec as new () => {
          continuous: boolean;
          interimResults: boolean;
          lang: string;
          onresult: ((ev: { results: ArrayLike<{ isFinal?: boolean; 0: { transcript: string } }> }) => void) | null;
          onerror: (() => void) | null;
          start: () => void;
          stop: () => void;
        })();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = language === "auto" ? "en-IN" : language;
        rec.onresult = (event) => {
          const result = event.results[event.results.length - 1];
          const text = result?.[0]?.transcript?.trim() ?? "";
          if (!text || stateRef.current !== "listening") return;
          setSubtitle(text);
          if (debounceTimerRef.current !== null) {
            window.clearTimeout(debounceTimerRef.current);
          }
          const sendNow = () => {
            debounceTimerRef.current = null;
            if (!openRef.current || stateRef.current !== "listening") return;
            setVoiceState("thinking");
            setTitle("Thinking…");
            setSubtitle(text);
            void onSend(text).then((reply) => {
              if (openRef.current && activeRef.current) {
                speakVoiceReply(
                  reply || `I heard "${text}". How would you like to proceed?`
                );
              }
            });
          };
          if (result?.isFinal) {
            sendNow();
          } else {
            debounceTimerRef.current = window.setTimeout(sendNow, 1000);
          }
        };
        rec.onerror = () => {
          /* Keep ambient listening */
        };
        rec.start();
        recognitionRef.current = rec;
      } catch {
        recognitionRef.current = null;
      }
    }
  }

  function pauseListeningSession() {
    setConversationActive(false);
    stopSpeech();
    releaseAudio();
    if (muted) {
      setVoiceState("muted");
      setTitle("Microphone muted");
      setSubtitle("Tap mute to resume listening");
    } else {
      setVoiceState("idle");
      setTitle("Ready to talk");
      setSubtitle("Tap the orb or microphone to begin");
    }
  }

  if (!open) return null;

  return (
    <div
      className="voice-screen"
      id="voice-mode-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-dialog-title"
      data-state={voiceState}
    >
      <div className="voice-screen-ambient" aria-hidden="true" />
      <div className="bottom-grid voice-screen-grid" aria-hidden="true" />

      <header className="voice-topbar">
        <div className="voice-brand">
          <img
            src={
              resolvedTheme === "light"
                ? "/assets/chatops-logo-light.svg"
                : "/assets/chatops-logo.svg"
            }
            alt=""
            className="voice-brand-logo"
            width={18}
            height={18}
          />
          <span className="voice-brand-name">ChatOps</span>
          <span className="voice-brand-sep" aria-hidden="true" />
          <span className="voice-brand-tag">Voice Mode</span>
        </div>

        <button
          type="button"
          className="voice-close-btn"
          id="voice-close-btn"
          aria-label="Close voice mode"
          data-tooltip="Close (Esc)"
          onClick={closeVoiceMode}
        >
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <line x1="6.5" y1="6.5" x2="17.5" y2="17.5" />
            <line x1="17.5" y1="6.5" x2="6.5" y2="17.5" />
          </svg>
        </button>
      </header>

      <main className="voice-stage" id="voice-dialog">
        <button
          type="button"
          className="voice-globe-wrap"
          id="voice-globe-trigger"
          aria-label="Toggle voice conversation"
          onClick={() => {
            if (voiceState === "speaking") speakVoiceReply();
            else if (conversationActive || voiceState === "listening") {
              pauseListeningSession();
            } else {
              void startListeningSession();
            }
          }}
        >
          <span className="voice-globe-halo" id="voice-globe-halo" aria-hidden="true" />
          <canvas
            ref={canvasRef}
            className="voice-globe-canvas"
            id="voice-globe-canvas"
            width={360}
            height={360}
            aria-hidden="true"
          />
        </button>

        <div className="voice-copy" aria-live="polite">
          <h2 className="voice-title" id="voice-dialog-title">
            {title}
          </h2>
          <p className="voice-subtitle" id="voice-status-text">
            {subtitle}
          </p>
          {authAlert && (
            <p className="voice-auth-alert" role="alert">
              {authAlert}
            </p>
          )}
        </div>

        <div
          style={{
            position: "absolute",
            top: "18px",
            right: "20px",
            zIndex: 10,
          }}
        >
          <select
            aria-label="Voice language"
            value={language}
            onChange={(e) => {
              const next = e.target.value;
              setLanguage(next);
              try {
                localStorage.setItem("chatops_voice_lang", next);
                const prev = JSON.parse(localStorage.getItem("chatops_languages") ?? "{}") as Record<string, string>;
                localStorage.setItem("chatops_languages", JSON.stringify({ ...prev, chat: next }));
              } catch {
                /* Ignore */
              }
            }}
            style={{
              background: "var(--surface, #1a1d28)",
              color: "var(--text-primary, #f5f5f5)",
              border: "1px solid var(--border, #2b2f3c)",
              borderRadius: "8px",
              padding: "6px 10px",
              fontSize: "12.5px",
              cursor: "pointer",
            }}
          >
            {VOICE_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label}
              </option>
            ))}
          </select>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const q = textDraft.trim();
            if (!q) return;
            setTextDraft("");
            setVoiceState("thinking");
            setTitle("Thinking…");
            const reply = await onSend(q);
            if (reply) {
              speakVoiceReply(reply);
            } else {
              setVoiceState("listening");
            }
          }}
          style={{
            display: "flex",
            gap: "8px",
            width: "min(420px, 90vw)",
            marginBottom: "14px",
          }}
        >
          <input
            type="text"
            value={textDraft}
            onChange={(e) => setTextDraft(e.target.value)}
            placeholder="Type a message…"
            aria-label="Type a message in voice mode"
            style={{
              flex: 1,
              background: "var(--surface, #1a1d28)",
              color: "var(--text-primary, #f5f5f5)",
              border: "1px solid var(--border, #2b2f3c)",
              borderRadius: "10px",
              padding: "9px 12px",
              fontSize: "13.5px",
            }}
          />
          <button
            type="submit"
            className="topbar-login"
            style={{ borderRadius: "10px", padding: "0 14px" }}
          >
            Send
          </button>
        </form>

        <div className="voice-dock" role="toolbar" aria-label="Voice mode controls">
          <button
            type="button"
            className="voice-dock-btn"
            id="voice-mute-btn"
            aria-label={muted ? "Unmute microphone" : "Mute microphone"}
            aria-pressed={muted}
            data-tooltip={muted ? "Unmute (M)" : "Mute (M)"}
            onClick={() => {
              const nextMuted = !muted;
              setMuted(nextMuted);
              if (nextMuted) {
                stopSpeech();
                releaseAudio();
                setVoiceState("muted");
                setTitle("Microphone muted");
                setSubtitle("Tap mute to resume listening");
              } else if (conversationActive) {
                void startListeningSession();
              } else {
                setVoiceState("idle");
                setTitle("Ready to talk");
                setSubtitle("Tap the orb or microphone to begin");
              }
            }}
          >
            <svg
              className="voice-icon voice-icon-mic"
              viewBox="0 0 24 24"
              width="19"
              height="19"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 10v1a7 7 0 0 0 14 0v-1" />
              <line x1="12" y1="18" x2="12" y2="21" />
              <line x1="9" y1="21" x2="15" y2="21" />
            </svg>
            <svg
              className="voice-icon voice-icon-mic-off"
              viewBox="0 0 24 24"
              width="19"
              height="19"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="4" y1="4" x2="20" y2="20" />
              <path d="M9 9v2a3 3 0 0 0 5.12 2.12" />
              <path d="M15 9.34V6a3 3 0 0 0-5.94-.6" />
              <path d="M17 16.95A7 7 0 0 1 5 11v-1m14 0v1a7 7 0 0 1-.11 1.23" />
              <line x1="12" y1="18" x2="12" y2="21" />
              <line x1="9" y1="21" x2="15" y2="21" />
            </svg>
          </button>

          <button
            type="button"
            className="voice-dock-btn voice-dock-end"
            id="voice-end-btn"
            aria-label="End voice mode"
            data-tooltip="End"
            onClick={closeVoiceMode}
          >
            <svg
              viewBox="0 0 24 24"
              width="19"
              height="19"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91" />
              <line x1="22" y1="2" x2="2" y2="22" />
            </svg>
          </button>
        </div>

        <p className="voice-caption">CHATOPS VOICE</p>
      </main>
    </div>
  );
}
