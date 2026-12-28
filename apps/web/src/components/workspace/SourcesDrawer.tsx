"use client";

import { useEffect } from "react";
import { ExternalLink, X } from "lucide-react";
import type { WebSearchSource } from "./types";

interface SourcesDrawerProps {
  open: boolean;
  sources: WebSearchSource[];
  onClose: () => void;
}

export function SourcesDrawer({ open, sources, onClose }: SourcesDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Web search sources"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#141414] text-neutral-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h3 className="m-0 text-sm font-semibold text-white">
              Sources ({sources.length})
            </h3>
            <p className="m-0 mt-0.5 text-xs text-neutral-400">
              Verified references and excerpts
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sources drawer"
            className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-neutral-300 transition hover:bg-white/[0.09] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {sources.map((src) => (
            <a
              key={src.id}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-xl border border-white/10 bg-[#171717] p-3.5 no-underline transition hover:border-white/20 hover:bg-[#1e1e1e]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[11px] font-medium text-neutral-200">
                    {src.id}
                  </span>
                  <img
                    src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(
                      src.domain
                    )}&sz=32`}
                    alt=""
                    width={14}
                    height={14}
                    className="h-3.5 w-3.5 shrink-0 rounded-xs"
                  />
                  <span className="truncate text-xs text-neutral-400">
                    {src.domain}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-neutral-300">
                    {src.category}
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 text-neutral-400" />
                </div>
              </div>
              <h4 className="m-0 mt-2 text-sm font-medium text-white">
                {src.title}
              </h4>
              {src.snippet && (
                <p className="m-0 mt-1.5 text-xs leading-relaxed text-neutral-400">
                  {src.snippet}
                </p>
              )}
            </a>
          ))}
        </div>
      </aside>
    </div>
  );
}
