"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Download,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Share2,
  X,
} from "lucide-react";

export type ImageModelChoice = "auto" | "gemini" | "cloudflare";

import type { GeneratedImageItem } from "./types";
export type { GeneratedImageItem } from "./types";

export function ImageLoader({
  progress,
  prompt,
}: {
  progress: number;
  prompt: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));
  return (
    <div className="img-gen-progress-card" role="status" aria-live="polite">
      <div className="img-gen-progress-stage">
        <div className="img-gen-progress-head">
          <span className="img-gen-progress-label"><LoaderCircle className="img-gen-spinner" size={18} aria-hidden="true" /> Creating image</span>
          <span className="img-gen-progress-pill">{clamped}%</span>
        </div>
        <div className="img-gen-progress-space" aria-hidden="true" />
        <div className="img-gen-progress-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={clamped}>
          <div className="img-gen-progress-fill" style={{ width: `${clamped}%` }} />
        </div>
      </div>
      <div className="img-gen-thumb-info"><p className="img-gen-prompt" title={prompt}>{prompt}</p><div className="img-gen-thumb-footer" aria-hidden="true" /></div>
    </div>
  );
}

export function imageDownloadName(image: GeneratedImageItem): string {
  const slug = image.prompt.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40).replace(/-$/, "") || "image";
  return `${slug}-${image.id.slice(0, 8)}.png`;
}

async function downloadImage(image: GeneratedImageItem) {
  const response = await fetch(image.url);
  if (!response.ok) throw new Error("Image download failed.");
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = imageDownloadName(image);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
        <p className="img-gen-thumb-caption">{image.prompt}</p>
        <div className="img-gen-thumb-footer">
        <span className="img-gen-thumb-meta">
          {image.provider === "cloudflare" ? "Cloudflare" : "Gemini"} · {image.model.split("/").at(-1)}
        </span>
        <a href={image.url} download={imageDownloadName(image)} className="img-gen-icon-pill" aria-label="Download image"
          onClick={(event) => { event.preventDefault(); void downloadImage(image).catch(() => window.open(image.url, "_blank", "noopener,noreferrer")); }}>
          <Download size={14} aria-hidden="true" />
        </a>
        <button
          type="button"
          className="img-gen-icon-pill"
          aria-label="Share image"
          onClick={(e) => {
            e.stopPropagation();
            onShare(image);
          }}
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, [onClose]);

  async function handleDownload() {
    try {
      await downloadImage(image);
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
          <div className="img-zoom-wrap">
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
