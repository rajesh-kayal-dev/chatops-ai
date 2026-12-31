"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronRight, Plus, Search } from "lucide-react";
import type { AgentMode } from "../agent-modal";
import type { CustomModelRecord } from "./add-model-modal";
import type { ImageModelChoice, ImageModelsConfig } from "./image-generation";
import { ConnectPluginModal } from "./connect-plugin-modal";
import { PLUGIN_CATALOG, type PluginCatalogItem } from "./plugin-catalog";
import { useClickOutside } from "../../lib/use-click-outside";
import type { Mode } from "./types";

export type PresetOption = "Auto" | "Deep think" | "Quick answer" | "Balanced" | "Research";
export type ModelName =
  | "Model"
  | "Auto: reasoning"
  | "Auto: best free for coding"
  | "Gemini 2.5 Flash"
  | "GPT-4o mini"
  | "Gemini 2.0 Flash"
  | "Auto: fast"
  | "nemotron-3.5-lightning-free"
  | "glyph-cluster"
  | "beam-contributor"
  | "flint-v1.1";

const PRESET_OPTIONS: PresetOption[] = [
  "Auto",
  "Deep think",
  "Quick answer",
  "Balanced",
  "Research",
];

const PRESET_TO_MODE: Record<PresetOption, Mode> = {
  Auto: "DeepThink",
  "Deep think": "DeepThink",
  "Quick answer": "Quick Answer",
  Balanced: "Balanced",
  Research: "DeepThink",
};

interface ModelOption {
  name: ModelName;
  meta: string;
  freeAiModelId?: string;
}

const MODEL_OPTIONS: ModelOption[] = [
  // Free models: best to worst capability.
  {
    name: "Auto: reasoning",
    meta: "Reasoning",
    freeAiModelId: "auto/reasoning:free",
  },
  {
    name: "Auto: best free for coding",
    meta: "Coding",
    freeAiModelId: "auto/coding:free",
  },
  { name: "Gemini 2.5 Flash", meta: "Fast" },
  { name: "GPT-4o mini", meta: "Quick Start" },
  { name: "Gemini 2.0 Flash", meta: "Light" },
  {
    name: "Auto: fast",
    meta: "Fast",
    freeAiModelId: "auto/chat:free",
  },
  {
    name: "nemotron-3.5-lightning-free",
    meta: "Fast",
    freeAiModelId: "cheaperinference/nemotron-3.5-lightning-free",
  },
  {
    name: "glyph-cluster",
    meta: "General",
    freeAiModelId: "cheaperinference/glyph-cluster",
  },
  {
    name: "beam-contributor",
    meta: "General",
    freeAiModelId: "cheaperinference/beam-contributor",
  },
  {
    name: "flint-v1.1",
    meta: "General",
    freeAiModelId: "cheaperinference/flint-v1.1",
  },
];

const FREE_AI_MODEL_IDS = new Set(
  MODEL_OPTIONS.flatMap((option) =>
    option.freeAiModelId ? [option.freeAiModelId] : [],
  ),
);

function resolveModelChoiceId(
  option: ModelOption,
  customModels: CustomModelRecord[],
): string | null {
  if (!option.freeAiModelId) return null;
  const matched = customModels.find(
    (model) =>
      model.provider === "freeai" &&
      model.model_id === option.freeAiModelId,
  );
  return matched?.id ?? `freeai:${option.freeAiModelId}`;
}

const CHECK_SVG = (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

export interface PromptComposerProps {
  draft: string;
  setDraft: (value: string) => void;
  sending: boolean;
  loading: boolean;
  setMode: (mode: Mode) => void;
  webTools: boolean;
  setWebTools: (value: boolean) => void;
  generateImage: boolean;
  setGenerateImage: (value: boolean) => void;
  imageModelChoice: ImageModelChoice;
  setImageModelChoice: (choice: ImageModelChoice) => void;
  imageModels: ImageModelsConfig | null;
  documents: { filename: string; chunks: number }[];
  onUpload: (file: File) => Promise<void>;
  onClearDocument: (filename: string) => Promise<void>;
  onSend: (text?: string) => Promise<string>;
  onStop: () => void;
  chatAgentMode: AgentMode;
  onSelectChatMode: () => void;
  onOpenVoiceMode: () => void;
  onToast: (message: string) => void;
  onOpenPlugins?: () => void;
  openModelMenuSignal?: number;
  customModels?: CustomModelRecord[];
  selectedCustomModelId?: string | null;
  onSelectCustomModel?: (id: string | null) => void;
  onOpenAddModel?: () => void;
}

export function PromptComposer({
  draft,
  setDraft,
  sending,
  loading,
  setMode,
  webTools,
  setWebTools,
  generateImage,
  setGenerateImage,
  imageModelChoice,
  setImageModelChoice,
  imageModels,
  documents,
  onUpload,
  onClearDocument,
  onSend,
  onStop,
  chatAgentMode,
  onSelectChatMode,
  onOpenVoiceMode,
  onToast,
  onOpenPlugins,
  openModelMenuSignal,
  customModels = [],
  selectedCustomModelId = null,
  onSelectCustomModel,
  onOpenAddModel,
}: PromptComposerProps) {
  const [openMenu, setOpenMenu] = useState<"attach" | "action" | "model" | null>(null);
  const [modelMenuPos, setModelMenuPos] = useState<{
    top?: number;
    bottom?: number;
    right: number;
    maxHeight: number;
  } | null>(null);
  const [pluginsSubmenuOpen, setPluginsSubmenuOpen] = useState(false);
  const [pluginsFlyoutPlacement, setPluginsFlyoutPlacement] = useState<{
    align: "top" | "bottom";
    maxHeight: number;
  } | null>(null);
  const [pluginSearch, setPluginSearch] = useState("");
  const [connectingPlugin, setConnectingPlugin] = useState<PluginCatalogItem | null>(null);
  const [preset, setPreset] = useState<PresetOption>("Auto");
  const [selectedModel, setSelectedModel] = useState<string>("Model");
  const [isListening, setIsListening] = useState(false);

  const rootRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const attachBtnRef = useRef<HTMLButtonElement>(null);
  const actionBtnRef = useRef<HTMLButtonElement>(null);
  const modelBtnRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const recognitionRef = useRef<{ stop: () => void; onresult: unknown; onerror: unknown; onend: unknown } | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const freqDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const waveFrameRef = useRef<number | null>(null);
  const wavePhaseRef = useRef(0);
  const levelsRef = useRef<number[]>(new Array(46).fill(0.08));
  const draftRef = useRef(draft);
  draftRef.current = draft;

  // Open #model-menu externally (e.g. from "Explore models" capability card)
  useEffect(() => {
    if (openModelMenuSignal && openModelMenuSignal > 0) {
      setOpenMenu("model");
    }
  }, [openModelMenuSignal]);

  // Auto-grow textarea up to 180px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [draft]);

  const closeMenu = useCallback(() => {
    setOpenMenu(null);
    setPluginsSubmenuOpen(false);
    setPluginSearch("");
  }, []);

  const handleEscapeMenu = useCallback(() => {
    const prev = openMenu;
    setOpenMenu(null);
    setPluginsSubmenuOpen(false);
    setPluginSearch("");
    if (prev === "attach") attachBtnRef.current?.focus();
    else if (prev === "action") actionBtnRef.current?.focus();
    else if (prev === "model") modelBtnRef.current?.focus();
  }, [openMenu]);

  // Close menus on outside click or Escape via shared hook
  useClickOutside(rootRef, openMenu !== null, closeMenu, handleEscapeMenu);

  // Reset the plugin flyout whenever the "+" menu closes.
  useEffect(() => {
    if (openMenu !== "attach") {
      setPluginsSubmenuOpen(false);
      setPluginSearch("");
    }
  }, [openMenu]);

  // Ctrl+U / Cmd+U opens the hidden file picker instead of View Source.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "u") {
        return;
      }
      event.preventDefault();
      if (event.repeat) return;
      uploadRef.current?.click();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Reset selected model to Auto when switching between chat and image modes
  useEffect(() => {
    if (generateImage) {
      if (isListening) stopInlineVoiceTyping(false);
      if (openMenu === "action") setOpenMenu(null);
      if (!["auto", "gemini", "cloudflare"].includes(imageModelChoice)) {
        setImageModelChoice("auto");
      }
    } else {
      const validChatModel =
        selectedModel === "Model" ||
        MODEL_OPTIONS.some((m) => m.name === selectedModel) ||
        customModels.some((cm) => cm.display_name === selectedModel);
      if (!validChatModel) {
        setSelectedModel("Model");
        setPreset("Auto");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generateImage]);

  function releaseInlineAudio() {
    if (fallbackTimerRef.current !== null) {
      window.clearInterval(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (waveFrameRef.current !== null) {
      window.cancelAnimationFrame(waveFrameRef.current);
      waveFrameRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        void audioCtxRef.current.close();
      } catch {
        /* Ignore close errors */
      }
      audioCtxRef.current = null;
      analyserRef.current = null;
      freqDataRef.current = null;
    }
  }

  function stopInlineVoiceTyping(sendAfter = false) {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        /* Ignore stop errors */
      }
      recognitionRef.current = null;
    }
    releaseInlineAudio();
    setIsListening(false);
    if (sendAfter && draftRef.current.trim()) {
      void onSend(draftRef.current);
    } else if (!sendAfter) {
      textareaRef.current?.focus();
    }
  }

  // Inline voice typing waveform & speech recognition
  useEffect(() => {
    if (!isListening) return;

    levelsRef.current = new Array(46).fill(0.08);
    const drawInlineWave = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth || 300;
      const height = canvas.clientHeight || 28;
      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const barCount = Math.max(24, Math.min(54, Math.floor(width / 7.2)));
      if (levelsRef.current.length !== barCount) {
        levelsRef.current = new Array(barCount).fill(0.08);
      }

      let sample: number;
      if (analyserRef.current && freqDataRef.current) {
        analyserRef.current.getByteFrequencyData(freqDataRef.current);
        let sum = 0;
        const bins = Math.min(26, freqDataRef.current.length);
        for (let i = 1; i < bins; i += 1) sum += freqDataRef.current[i];
        sample = Math.min(1, (sum / Math.max(1, bins - 1) / 255) * 2.5);
      } else {
        wavePhaseRef.current += 0.14;
        const speechPulse =
          Math.max(0, Math.sin(wavePhaseRef.current * 0.9)) *
          (0.32 + 0.45 * Math.abs(Math.sin(wavePhaseRef.current * 0.47)));
        sample = speechPulse * (0.45 + 0.55 * Math.random());
      }

      levelsRef.current.shift();
      levelsRef.current.push(Math.max(0.06, sample));

      const isLight = document.documentElement.dataset.theme === "light";
      const step = width / barCount;
      const midY = height / 2;
      const maxHalf = height * 0.36;

      for (let i = 0; i < barCount; i += 1) {
        const level = levelsRef.current[i];
        const barH = Math.max(2.4, level * maxHalf * 2);
        const x = i * step + step * 0.5;
        const alpha = level < 0.14 ? 0.36 : Math.min(0.95, 0.45 + level * 0.55);
        ctx.fillStyle = isLight
          ? `rgba(28, 28, 26, ${alpha.toFixed(2)})`
          : `rgba(232, 231, 224, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.roundRect(x - 1.15, midY - barH / 2, 2.3, barH, 1.2);
        ctx.fill();
      }
    };

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    drawInlineWave();
    if (!reduced) {
      const tick = () => {
        drawInlineWave();
        waveFrameRef.current = window.requestAnimationFrame(tick);
      };
      waveFrameRef.current = window.requestAnimationFrame(tick);
    }

    let cancelled = false;
    if (navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream) => {
          if (cancelled) {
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
        })
        .catch(() => {
          /* Fallback to animated wave */
        });
    }

    const baseText = draftRef.current.trim();
    const SpeechRec =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    if (typeof SpeechRec === "function") {
      try {
        const rec = new (SpeechRec as new () => {
          continuous: boolean;
          interimResults: boolean;
          lang: string;
          onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
          onerror: (() => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        })();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = "en-US";
        rec.onresult = (event) => {
          let transcript = "";
          for (let i = 0; i < event.results.length; i += 1) {
            transcript += event.results[i][0].transcript;
          }
          const combined = baseText ? `${baseText} ${transcript}` : transcript;
          setDraft(combined.slice(0, 10_000));
        };
        rec.onerror = () => {
          /* Keep waveform active */
        };
        rec.start();
        recognitionRef.current = rec;
      } catch {
        /* Fallback below */
      }
    } else {
      const sample = "Hi, can you help me organize today's tasks?";
      let idx = 0;
      fallbackTimerRef.current = window.setInterval(() => {
        idx += 2;
        const partial = sample.slice(0, idx);
        setDraft(baseText ? `${baseText} ${partial}` : partial);
        if (idx >= sample.length && fallbackTimerRef.current !== null) {
          window.clearInterval(fallbackTimerRef.current);
          fallbackTimerRef.current = null;
        }
      }, 95);
    }

    return () => {
      cancelled = true;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          /* Ignore */
        }
        recognitionRef.current = null;
      }
      releaseInlineAudio();
    };
  }, [isListening, setDraft]);

  const hasContent = draft.trim().length > 0 || documents.length > 0;
  const normalizedPluginSearch = pluginSearch.trim().toLowerCase();
  const filteredPlugins = PLUGIN_CATALOG.filter((plugin) => {
    if (!normalizedPluginSearch) return true;
    return (
      plugin.name.toLowerCase().includes(normalizedPluginSearch) ||
      plugin.description.toLowerCase().includes(normalizedPluginSearch)
    );
  });
  const extraCustomModels = customModels.filter(
    (model) =>
      !(model.provider === "freeai" && FREE_AI_MODEL_IDS.has(model.model_id)),
  );

  function notifyPluginNotConnected(plugin: PluginCatalogItem) {
    onToast(
      `${plugin.name} is not connected. Please try again after sometime.`
    );
  }

  const showEffortBadge = generateImage ? imageModelChoice === "auto" : selectedModel === "Model";
  const imageModelLabel =
    imageModelChoice === "auto"
      ? "Model"
      : imageModelChoice === "gemini"
        ? "Gemini"
        : "Cloudflare";
  const imageModelOptions: { id: ImageModelChoice; label: string; meta: string }[] = [
    {
      id: "auto",
      label: "Auto",
      meta: imageModels?.auto || "Gemini → Cloudflare",
    },
    {
      id: "gemini",
      label: "Gemini",
      meta: imageModels?.gemini || "GEMINI_IMAGE_MODEL",
    },
    {
      id: "cloudflare",
      label: "Cloudflare",
      meta: imageModels?.cloudflare || "CLOUDFLARE_IMAGE_MODEL",
    },
  ];

  return (
    <form
      ref={rootRef}
      className="workspace-composer"
      onSubmit={(event) => {
        event.preventDefault();
        if (!hasContent || sending || loading) return;
        void onSend();
      }}
    >
      <input
        ref={uploadRef}
        className="hidden-input"
        type="file"
        multiple
        accept=".pdf,.txt,.csv,.md,.json,.log"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          files.forEach((file) => void onUpload(file));
          event.target.value = "";
        }}
      />

      {(documents.length > 0 || generateImage || webTools) && (
        <div className="composer-attachments">
          {webTools && (
            <span className="attachment-chip web-search-chip" id="web-search-chip">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <line x1="2" y1="12" x2="22" y2="12" />
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
              </svg>
              <span>Web search</span>
              <button
                type="button"
                disabled={sending}
                aria-label="Turn off web search"
                onClick={() => setWebTools(false)}
              >
                ×
              </button>
            </span>
          )}
          {generateImage && (
            <span className="attachment-chip image-mode-chip" id="image-mode-chip">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <circle cx="8.5" cy="9.5" r="1.5" />
                <polyline points="21 15 16 10 5 20" />
              </svg>
              <span>Generate image</span>
              <button
                type="button"
                disabled={sending}
                aria-label="Turn off image mode"
                onClick={() => setGenerateImage(false)}
              >
                ×
              </button>
            </span>
          )}
          {documents.map((file) => (
            <span key={file.filename} className="attachment-chip">
              <span>{file.filename}</span>
              <button
                type="button"
                disabled={sending}
                aria-label={`Remove ${file.filename}`}
                onClick={() => void onClearDocument(file.filename)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <textarea
        ref={textareaRef}
        aria-label="Message"
        placeholder={
          generateImage
            ? "Describe the image you want to create"
            : "Get something done..."
        }
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        rows={2}
        maxLength={10_000}
        disabled={sending || loading}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();
            if (hasContent && !sending && !loading) {
              event.currentTarget.form?.requestSubmit();
            }
          }
        }}
      />

      <div className={`composer-toolbar${isListening ? " is-voice-typing" : ""}`}>
        <div className="toolbar-left">
          {/* 1. Plus (+) Add Button & Popover */}
          <div className="menu-anchor">
            <button
              ref={attachBtnRef}
              type="button"
              className="tool-btn tool-icon-only"
              id="attach-btn"
              aria-label="Add"
              aria-haspopup="menu"
              aria-expanded={openMenu === "attach"}
              aria-controls="attach-menu"
              title="Add"
              disabled={sending || loading}
              onClick={() =>
                setOpenMenu((cur) => (cur === "attach" ? null : "attach"))
              }
            >
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>

            <div
              className="popover-menu add-popover w-56 rounded-xl border"
              id="attach-menu"
              role="menu"
              hidden={openMenu !== "attach"}
            >
              <button
                type="button"
                className="menu-option add-option flex items-center gap-2.5 px-2.5 py-1.5 text-[13px]"
                role="menuitem"
                id="menu-upload-btn"
                onClick={() => {
                  setOpenMenu(null);
                  uploadRef.current?.click();
                }}
              >
                <span className="menu-option-left flex items-center gap-2.5">
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 16V4" />
                    <polyline points="7 9 12 4 17 9" />
                    <line x1="5" y1="20" x2="19" y2="20" />
                  </svg>
                  <span>Upload</span>
                </span>
              </button>

              <div className="menu-separator" role="separator" />

              <div className="plugins-flyout-anchor">
                <button
                  type="button"
                  className="menu-option add-option flex items-center gap-2.5 px-2.5 py-1.5 text-[13px]"
                  role="menuitem"
                  id="menu-plugins-btn"
                  aria-expanded={pluginsSubmenuOpen}
                  aria-controls="plugins-submenu"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!pluginsSubmenuOpen) {
                      if (window.innerWidth <= 640) {
                        setPluginsFlyoutPlacement(null);
                      } else {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const spaceAbove = rect.bottom - 12;
                        const spaceBelow = window.innerHeight - rect.top - 12;
                        const placeBelow = spaceAbove < 380 && spaceBelow > spaceAbove;
                        setPluginsFlyoutPlacement({
                          align: placeBelow ? "top" : "bottom",
                          maxHeight: Math.max(
                            160,
                            Math.min(380, placeBelow ? spaceBelow : spaceAbove)
                          ),
                        });
                      }
                    }
                    setPluginsSubmenuOpen((v) => !v);
                    setPluginSearch("");
                  }}
                >
                  <span className="menu-option-left flex items-center gap-2.5">
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M12 22v-5" />
                      <path d="M9 8V2" />
                      <path d="M15 8V2" />
                      <path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z" />
                    </svg>
                    <span>Plugins</span>
                  </span>
                  <span className="menu-option-right">
                    <svg className="submenu-chevron" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </span>
                </button>

                <div
                  className="plugins-submenu w-72 max-h-[380px] overflow-y-auto"
                  id="plugins-submenu"
                  role="menu"
                  aria-label="Plugins"
                  hidden={!pluginsSubmenuOpen}
                  style={
                    pluginsFlyoutPlacement
                      ? pluginsFlyoutPlacement.align === "top"
                        ? {
                            top: 0,
                            bottom: "auto",
                            maxHeight: pluginsFlyoutPlacement.maxHeight,
                          }
                        : {
                            bottom: 0,
                            top: "auto",
                            maxHeight: pluginsFlyoutPlacement.maxHeight,
                          }
                      : undefined
                  }
                >
                  <div className="plugins-flyout-search sticky top-0 z-10">
                    <div className="plugins-flyout-search-field">
                      <Search size={14} aria-hidden="true" />
                      <input
                        type="search"
                        aria-label="Search plugins"
                        placeholder="Search plugins"
                        value={pluginSearch}
                        onChange={(event) => setPluginSearch(event.target.value)}
                        autoComplete="off"
                      />
                    </div>
                  </div>

                  <div className="plugins-flyout-list">
                    {filteredPlugins.length > 0 && (
                      <>
                        <div className="plugins-flyout-section-label">Plugins</div>
                        {filteredPlugins.map((plugin) => (
                          <div key={plugin.id} className="plugin-row-wrap">
                            <button
                              type="button"
                              className="plugin-flyout-row menu-option flex items-center gap-2.5 px-2.5 py-1.5 text-[13px]"
                              data-plugin={plugin.name}
                              onClick={(e) => {
                                e.stopPropagation();
                                notifyPluginNotConnected(plugin);
                              }}
                            >
                              <span
                                className="plugin-flyout-icon"
                                style={{ background: plugin.badgeBg }}
                                aria-hidden="true"
                              >
                                {plugin.icon}
                              </span>
                              <span className="plugin-row-name">{plugin.name}</span>
                            </button>
                            <button
                              type="button"
                              className="plugin-flyout-plus"
                              aria-label={`Connect ${plugin.name}`}
                              title={`Connect ${plugin.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                closeMenu();
                                setConnectingPlugin(plugin);
                              }}
                            >
                              <Plus size={14} aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </>
                    )}

                    {filteredPlugins.length === 0 && (
                      <div className="plugins-flyout-empty">No plugins found</div>
                    )}
                  </div>

                  <a
                    href="/"
                    className="plugins-flyout-manage sticky bottom-0 z-10"
                    onClick={(event) => {
                      event.preventDefault();
                      closeMenu();
                      onOpenPlugins?.();
                    }}
                  >
                    <span>Add or manage plugins</span>
                    <ChevronRight size={13} aria-hidden="true" />
                  </a>
                </div>
              </div>

              <button
                type="button"
                className={`menu-option add-option flex items-center gap-2.5 px-2.5 py-1.5 text-[13px]${generateImage ? " is-checked" : ""}`}
                role="menuitemcheckbox"
                id="menu-image-btn"
                aria-checked={generateImage}
                data-toggle-tool="Generate image"
                onClick={() => {
                  const next = !generateImage;
                  setGenerateImage(next);
                  setOpenMenu(null);
                  onToast(`Generate image ${next ? "enabled" : "disabled"}`);
                }}
              >
                <span className="menu-option-left flex items-center gap-2.5">
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="4" width="18" height="16" rx="2" />
                    <circle cx="8.5" cy="9.5" r="1.5" />
                    <polyline points="21 15 16 10 5 20" />
                  </svg>
                  <span>Generate image</span>
                </span>
                <span className="menu-check" aria-hidden="true">
                  {generateImage ? CHECK_SVG : null}
                </span>
              </button>

              <button
                type="button"
                className={`menu-option add-option flex items-center gap-2.5 px-2.5 py-1.5 text-[13px]${webTools ? " is-checked" : ""}`}
                role="menuitemcheckbox"
                id="menu-web-btn"
                aria-checked={webTools}
                data-toggle-tool="Web search"
                onClick={(e) => {
                  e.stopPropagation();
                  const next = !webTools;
                  setWebTools(next);
                  onToast(`Web search ${next ? "enabled" : "disabled"}`);
                }}
              >
                <span className="menu-option-left flex items-center gap-2.5">
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <line x1="3" y1="12" x2="21" y2="12" />
                    <path d="M12 3a13 13 0 0 1 0 18" />
                    <path d="M12 3a13 13 0 0 0 0 18" />
                  </svg>
                  <span>Web search</span>
                </span>
                <span className="menu-check" aria-hidden="true">
                  {webTools ? CHECK_SVG : null}
                </span>
              </button>
            </div>
          </div>

          {/* 2. Chat | Agent Segmented Pill Toggle */}
          <div className="mode-segmented" role="radiogroup" aria-label="Chat mode">
            <button
              type="button"
              className={`mode-segment${chatAgentMode === "chat" ? " is-active" : ""}`}
              role="radio"
              aria-checked={chatAgentMode === "chat"}
              data-mode="Chat"
              onClick={onSelectChatMode}
            >
              Chat
            </button>
            <button
              type="button"
              className={`mode-segment${chatAgentMode === "agent" ? " is-active" : ""}`}
              role="radio"
              aria-checked={chatAgentMode === "agent"}
              data-mode="Agent"
              onClick={() => {
                if (chatAgentMode !== "agent") {
                  window.dispatchEvent(new CustomEvent("chatops:open-agent-modal"));
                }
              }}
            >
              Agent
            </button>
          </div>

          {/* 3. Thunder (⚡) Response Mode */}
          {!generateImage && (
          <div className="menu-anchor">
            <button
              ref={actionBtnRef}
              type="button"
              className="tool-btn tool-icon-only"
              id="action-btn"
              aria-label="Response mode"
              aria-haspopup="menu"
              aria-expanded={openMenu === "action"}
              aria-controls="action-menu"
              title="Response mode"
              disabled={sending}
              onClick={() =>
                setOpenMenu((cur) => (cur === "action" ? null : "action"))
              }
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polygon points="13 2 4 14 12 14 11 22 20 10 12 10 13 2" />
              </svg>
            </button>

            <div
              className="popover-menu"
              id="action-menu"
              role="menu"
              hidden={openMenu !== "action"}
            >
              {PRESET_OPTIONS.map((opt) => {
                const selected = preset === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    className={`menu-option${selected ? " is-selected" : ""}`}
                    role="menuitemradio"
                    aria-checked={selected}
                    data-preset={opt}
                    onClick={() => {
                      setPreset(opt);
                      setMode(PRESET_TO_MODE[opt]);
                      setOpenMenu(null);
                      actionBtnRef.current?.focus();
                    }}
                  >
                    <span>{opt}</span>
                    <span className="menu-check" aria-hidden="true">
                      {selected ? CHECK_SVG : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          )}
        </div>

        <div className="toolbar-right">
          {/* 4. Model Selector */}
          <div className="menu-anchor">
            <button
              ref={modelBtnRef}
              type="button"
              className="tool-btn model-summary-btn"
              id="model-btn"
              aria-label="Select model"
              aria-haspopup="menu"
              aria-expanded={openMenu === "model"}
              aria-controls="model-menu"
              disabled={sending}
              onClick={(e) => {
                if (openMenu === "model") {
                  setOpenMenu(null);
                  return;
                }
                const rect = e.currentTarget.getBoundingClientRect();
                const spaceBelow = window.innerHeight - rect.bottom - 16;
                const spaceAbove = rect.top - 16;
                const flipUp = spaceBelow < 340 && spaceAbove > spaceBelow;
                setModelMenuPos({
                  right: Math.max(12, window.innerWidth - rect.right),
                  ...(flipUp
                    ? { bottom: window.innerHeight - rect.top + 8, maxHeight: Math.min(340, Math.max(160, spaceAbove - 8)) }
                    : { top: rect.bottom + 8, maxHeight: Math.min(340, Math.max(160, spaceBelow - 8)) }),
                });
                setOpenMenu("model");
              }}
            >
              <span className="model-name" id="model-label">
                {generateImage ? imageModelLabel : selectedModel}
              </span>
              <span
                className="model-effort"
                id="preset-label"
                hidden={!showEffortBadge}
              >
                {generateImage ? "Auto" : preset}
              </span>
            </button>

            <div
              className="popover-menu model-popover"
              id="model-menu"
              role="menu"
              hidden={openMenu !== "model"}
              style={
                modelMenuPos
                  ? {
                      position: "fixed",
                      left: "auto",
                      right: modelMenuPos.right,
                      top: modelMenuPos.top ?? "auto",
                      bottom: modelMenuPos.bottom ?? "auto",
                      maxHeight: modelMenuPos.maxHeight,
                      zIndex: 140,
                    }
                  : undefined
              }
            >
              <div className="model-popover-scroll">
                {generateImage ? (
                  imageModelOptions.map((im) => {
                    const selected = imageModelChoice === im.id;
                    return (
                      <button
                        key={im.id}
                        type="button"
                        className={`menu-option${selected ? " is-selected" : ""}`}
                        role="menuitemradio"
                        aria-checked={selected}
                        data-image-model={im.id}
                        onClick={() => {
                          setImageModelChoice(im.id);
                          setOpenMenu(null);
                          modelBtnRef.current?.focus();
                        }}
                      >
                        <span className="model-option-name">
                          <span>{im.label}</span>
                        </span>
                        <span className="menu-meta">{im.meta}</span>
                      </button>
                    );
                  })
                ) : (
                  <>
                    {MODEL_OPTIONS.map((m) => {
                      const customModelId = resolveModelChoiceId(m, customModels);
                      const selected = customModelId
                        ? selectedCustomModelId === customModelId
                        : !selectedCustomModelId && selectedModel === m.name;
                      return (
                        <button
                          key={m.name}
                          type="button"
                          className={`menu-option model-option${selected ? " is-selected" : ""}`}
                          role="menuitemradio"
                          aria-checked={selected}
                          data-model={m.name}
                          data-model-group="free"
                          onClick={() => {
                            setSelectedModel(m.name);
                            onSelectCustomModel?.(customModelId);
                            setOpenMenu(null);
                            modelBtnRef.current?.focus();
                          }}
                        >
                          <span className="model-option-name">
                            <span>{m.name}</span>
                          </span>
                          <span className="menu-meta">{m.meta}</span>
                        </button>
                      );
                    })}

                    {extraCustomModels.length > 0 && (
                      <>
                        <div
                          className="model-section-divider"
                          role="separator"
                          aria-label="Custom models"
                        >
                          <span aria-hidden="true">Custom</span>
                        </div>
                        {extraCustomModels.map((cm) => {
                          const selected =
                            selectedCustomModelId === cm.id ||
                            (!selectedCustomModelId && selectedModel === cm.display_name);
                          return (
                            <button
                              key={cm.id}
                              type="button"
                              className={`menu-option model-option${selected ? " is-selected" : ""}`}
                              role="menuitemradio"
                              aria-checked={selected}
                              data-model-group="custom"
                              onClick={() => {
                                setSelectedModel(cm.display_name);
                                onSelectCustomModel?.(cm.id);
                                setOpenMenu(null);
                                modelBtnRef.current?.focus();
                              }}
                            >
                              <span className="model-option-name">
                                <span>{cm.display_name}</span>
                              </span>
                              <span className="menu-meta">{cm.provider}</span>
                            </button>
                          );
                        })}
                      </>
                    )}
                  </>
                )}
              </div>

              {!generateImage && (
                <div className="model-popover-footer">
                  <div className="menu-separator" role="separator" />
                  <button
                    type="button"
                    className="menu-option add-model-trigger"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenAddModel?.();
                    }}
                  >
                    <span className="model-option-name">
                      <span>+ Add Model</span>
                    </span>
                    <span className="menu-meta">API Key</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 5. Inline Voice Typing Mic Button */}
          {!generateImage && (
          <button
            type="button"
            className={`tool-btn tool-icon-only voice-btn${isListening ? " is-listening" : ""}`}
            id="voice-type-btn"
            aria-label={isListening ? "Stop voice typing" : "Voice typing"}
            aria-pressed={isListening}
            title="Voice typing"
            disabled={sending || loading}
            onClick={() => {
              setOpenMenu(null);
              setIsListening(true);
            }}
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 10.5a7 7 0 0 0 14 0" />
              <line x1="12" y1="17.5" x2="12" y2="21" />
              <line x1="9" y1="21" x2="15" y2="21" />
            </svg>
          </button>
          )}

          {/* 6. Full-screen Voice Mode Waveform Button */}
          {!generateImage && (
          <button
            type="button"
            className="tool-btn tool-icon-only voice-btn"
            id="voice-mode-btn"
            aria-label="Use voice mode"
            title="Use voice mode"
            disabled={sending}
            onClick={() => {
              setOpenMenu(null);
              onOpenVoiceMode();
            }}
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
              <line x1="4" y1="12" x2="4" y2="12.01" />
              <line x1="8" y1="8.5" x2="8" y2="15.5" />
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="16" y1="8.5" x2="16" y2="15.5" />
              <line x1="20" y1="12" x2="20" y2="12.01" />
            </svg>
          </button>
          )}

          {/* 7. Send / Stop Button */}
          {sending ? (
            <button
              type="button"
              className="submit-btn"
              id="stop-btn"
              aria-label="Stop generating"
              onClick={onStop}
            >
              <span className="voice-stop-square" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              className="submit-btn"
              id="submit-btn"
              aria-label="Send"
              hidden={!hasContent}
              disabled={!hasContent || loading}
            >
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="12" y1="19" x2="12" y2="5" />
                <polyline points="6 11 12 5 18 11" />
              </svg>
            </button>
          )}
        </div>

        {/* Inline Voice Typing Waveform Bar */}
        <div
          className="voice-inline-bar"
          id="voice-inline-bar"
          hidden={!isListening}
        >
          <canvas
            ref={canvasRef}
            className="voice-inline-wave"
            id="voice-inline-wave"
            width={320}
            height={28}
            aria-hidden="true"
          />
          <div className="voice-inline-actions">
            <button
              type="button"
              className="voice-inline-stop"
              id="voice-inline-stop"
              aria-label="Stop recording"
              title="Stop"
              onClick={() => stopInlineVoiceTyping(false)}
            >
              <span className="voice-stop-square" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="voice-inline-send"
              id="voice-inline-send"
              aria-label="Send transcript"
              title="Send"
              onClick={() => stopInlineVoiceTyping(true)}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="12" y1="19" x2="12" y2="5" />
                <polyline points="6 11 12 5 18 11" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      {connectingPlugin && (
        <ConnectPluginModal
          key={connectingPlugin.id}
          plugin={connectingPlugin}
          onClose={() => setConnectingPlugin(null)}
          onToast={onToast}
        />
      )}
    </form>
  );
}
