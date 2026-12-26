"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Download,
  Maximize2,
  Minimize2,
  Share2,
  X,
} from "lucide-react";
import { useClickOutside } from "../../lib/use-click-outside";
import { imageDownloadFilename } from "../../lib/image-filename";
import { useSmoothProgress } from "../../lib/use-smooth-progress";

export type ImageModelChoice = "auto" | "gemini" | "cloudflare";

export interface ImageModelsConfig {
  auto: string;
  gemini: string;
  cloudflare: string;
}

export interface GeneratedImageItem {
  id: string;
  prompt: string;
  provider: "gemini" | "cloudflare";
  model: string;
  url: string;
  width: number;
  height: number;
  createdAt: string;
}

export function ImageDotGrid({
  progress,
  label = "Creating image",
  prompt,
}: {
  progress: number;
  label?: string;
  prompt?: string;
}) {
  const isDone = progress >= 100;
  const clamped = useSmoothProgress(progress, isDone);
  const cols = 24;
  const rows = 14;
  const activeCount = Math.floor(((clamped + 4) / 100) * cols * rows);

  return (
    <div className="img-gen-progress-card" role="status" aria-live="polite">
      <div className="img-gen-progress-head">
        <span className="img-gen-progress-label">{label}</span>
        <span className="img-gen-progress-pill">{clamped}%</span>
      </div>
      <div
        className="img-gen-dot-grid"
        style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}
        aria-hidden="true"
      >
        {Array.from({ length: cols * rows }).map((_, i) => {
          const isLit = i < activeCount;
          const waveDelay = `${(i % cols) * 35 + Math.floor(i / cols) * 20}ms`;
          return (
            <span
              key={i}
              className={`img-gen-dot ${isLit ? "is-lit" : ""}`}
              style={{ animationDelay: waveDelay }}
            />
          );
        })}
      </div>
      <div
        className="img-gen-progress-bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
      >
        <div
          className="img-gen-progress-fill"
          style={{ width: `${clamped}%` }}
        />
      </div>
      {prompt && (
        <p
          className="img-gen-progress-caption"
          title={prompt}
          style={{
            margin: "8px 0 0",
            fontSize: "12px",
            color: "var(--muted-foreground)",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {prompt}
        </p>
      )}
    </div>
  );
}

export function ImageThumbnailCard({
  image,
  onOpen,
  onShare,
}: {
  image: GeneratedImageItem;
  onOpen: (image: GeneratedImageItem) => void;
  onShare: (image: GeneratedImageItem) => void;
}) {
  return (
    <figure className="img-gen-thumb-wrap">
      <button
        type="button"
        className="img-gen-thumb-btn"
        onClick={() => onOpen(image)}
        aria-label={`Open generated image: ${image.prompt}`}
      >
        <img src={image.url} alt={image.prompt} className="img-gen-thumb-img" />
      </button>
      <figcaption className="img-gen-thumb-info">
        <p className="img-gen-thumb-caption" title={image.prompt}>
          {image.prompt}
        </p>
        <div className="img-gen-thumb-footer">
          <span className="img-gen-thumb-meta">
            {image.provider} · {image.model}
          </span>
          <button
            type="button"
            className="img-gen-icon-pill"
            aria-label="Share image"
            onClick={() => onShare(image)}
          >
            <Share2 size={14} aria-hidden="true" />
          </button>
        </div>
      </figcaption>
    </figure>
  );
}

type ZoomOption = 25 | 50 | 100 | 150 | 200 | "fit";
const ZOOM_OPTIONS: ZoomOption[] = [25, 50, 100, 150, 200, "fit"];

export function ImagePreviewPanel({
  image,
  onClose,
  onToast,
}: {
  image: GeneratedImageItem;
  onClose: () => void;
  onToast: (message: string) => void;
}) {
  const [zoom, setZoom] = useState<ZoomOption>("fit");
  const [zoomOpen, setZoomOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<HTMLDivElement>(null);
  const closeZoom = useCallback(() => setZoomOpen(false), []);

  useClickOutside(zoomRef, zoomOpen, closeZoom);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !zoomOpen) onClose();
    };
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, [onClose, zoomOpen]);

  async function handleDownload() {
    try {
      const res = await fetch(image.url);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = imageDownloadFilename(image.prompt);
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      onToast("Image downloaded");
    } catch {
      window.open(image.url, "_blank", "noopener,noreferrer");
    }
  }

  async function handleShare() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "ChatOps Generated Image",
          text: image.prompt,
          url: image.url,
        });
        return;
      } catch {
        /* Fallback to clipboard below. */
      }
    }
    try {
      await navigator.clipboard.writeText(image.url);
      onToast("Image link copied to clipboard");
    } catch {
      onToast("Unable to copy image link");
    }
  }

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement && panelRef.current) {
        await panelRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      /* Ignore fullscreen errors. */
    }
  }

  return (
    <aside
      ref={panelRef}
      className="img-preview-panel"
      aria-label="Image viewer"
    >
      <header className="img-preview-header">
        <div className="img-preview-title">
          <strong>Image</strong>
          <span>
            {image.provider} · {image.model}
          </span>
        </div>

        <div className="img-preview-controls">
          <div className="img-zoom-wrap" ref={zoomRef}>
            <button
              type="button"
              className="img-preview-btn"
              onClick={() => setZoomOpen((o) => !o)}
              aria-expanded={zoomOpen}
            >
              <span>{zoom === "fit" ? "Fit" : `${zoom}%`}</span>
              <ChevronDown size={13} aria-hidden="true" />
            </button>
            {zoomOpen && (
              <div className="img-zoom-menu" role="menu">
                {ZOOM_OPTIONS.map((opt) => (
                  <button
                    key={String(opt)}
                    type="button"
                    role="menuitemradio"
                    aria-checked={zoom === opt}
                    className={`img-zoom-item ${zoom === opt ? "is-selected" : ""}`}
                    onClick={() => {
                      setZoom(opt);
                      setZoomOpen(false);
                    }}
                  >
                    <span>{opt === "fit" ? "Zoom to fit" : `${opt}%`}</span>
                    {zoom === opt && <Check size={13} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            className="img-preview-btn img-preview-icon-btn"
            aria-label="Download image"
            title="Download"
            onClick={() => void handleDownload()}
          >
            <Download size={15} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="img-preview-btn"
            onClick={() => void handleShare()}
          >
            <Share2 size={14} aria-hidden="true" />
            <span>Share</span>
          </button>

          <button
            type="button"
            className="img-preview-btn img-preview-icon-btn"
            aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
            onClick={() => void toggleFullscreen()}
          >
            {fullscreen ? (
              <Minimize2 size={15} aria-hidden="true" />
            ) : (
              <Maximize2 size={15} aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            className="img-preview-btn img-preview-icon-btn"
            aria-label="Close image viewer"
            title="Close"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="img-preview-stage">
        <img
          src={image.url}
          alt={image.prompt}
          className={`img-preview-img ${zoom === "fit" ? "is-fit" : ""}`}
          style={
            zoom === "fit"
              ? undefined
              : { width: `${zoom}%`, maxWidth: "none", maxHeight: "none" }
          }
        />
      </div>
    </aside>
  );
}
