"use client";

import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  AudioLines,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { SourcesDrawer } from "./SourcesDrawer";
import type { SourceCategory, WebSearchSource, WebSearchState } from "./types";

const CATEGORIES: SourceCategory[] = ["All", "News", "Official", "Wiki"];

function StatusBadge({ status }: { status: WebSearchSource["status"] }) {
  if (status === "Reading") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300">
        <AudioLines className="h-2.5 w-2.5 animate-pulse" aria-hidden="true" />
        Reading
      </span>
    );
  }
  if (status === "Verified") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-teal-500/15 px-2 py-0.5 text-[10px] font-medium text-teal-300">
        <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
        Verified
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-300">
      Indexed
    </span>
  );
}

interface WebSearchPanelProps {
  messageId: number;
  webSearch: WebSearchState;
  highlightedSourceId?: number | null;
}

export function WebSearchPanel({
  messageId,
  webSearch,
  highlightedSourceId,
}: WebSearchPanelProps) {
  const [isSourcesOpen, setIsSourcesOpen] = useState(false);
  const [filter, setFilter] = useState<SourceCategory>("All");
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (highlightedSourceId != null) {
      setIsSourcesOpen(true);
    }
  }, [highlightedSourceId]);

  const visibleSources =
    filter === "All"
      ? webSearch.sources
      : webSearch.sources.filter((s) => s.category === filter);

  return (
    <div className="mb-3 w-full">
      {/* Compact toggle row (collapsed by default) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsSourcesOpen((prev) => !prev)}
          aria-expanded={isSourcesOpen}
          className="inline-flex items-center gap-2 border-0 bg-transparent px-0 py-1 text-xs font-medium text-neutral-300 hover:bg-transparent hover:text-white"
        >
          <span className="flex items-center gap-1" aria-hidden="true">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                webSearch.done
                  ? "bg-teal-400"
                  : "animate-pulse bg-orange-400"
              }`}
            />
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                webSearch.done
                  ? "bg-teal-400/50"
                  : "animate-pulse bg-orange-400/50"
              }`}
            />
          </span>
          <span>
            {webSearch.done ? "Searched the web" : "Searching the web"} ·{" "}
            {webSearch.sources.length}{" "}
            {webSearch.sources.length === 1 ? "source" : "sources"}
          </span>
          {isSourcesOpen ? (
            <ChevronDown className="h-3.5 w-3.5 text-neutral-400" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-neutral-400" />
          )}
        </button>

        {webSearch.sources.length > 0 && (
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-white/10 bg-[#171717] px-2.5 py-1 text-[11px] font-medium text-neutral-300 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
          >
            <span>Open Sources Drawer</span>
            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
          </button>
        )}
      </div>

      {isSourcesOpen && webSearch.sources.length > 0 && (
        <div className="mt-2 space-y-2.5">
          {/* Filter pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => {
              const active = filter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilter(cat)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? "border-white/25 bg-white/14 text-white"
                      : "border-white/10 bg-[#171717] text-neutral-400 hover:bg-white/[0.07] hover:text-neutral-200"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Horizontal snap-x rail so 5+ sources never leave orphan grid slots */}
          <div className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-1">
            {visibleSources.map((src) => {
              const isHighlighted = highlightedSourceId === src.id;
              return (
                <a
                  key={src.id}
                  id={`source-card-${messageId}-${src.id}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex w-[240px] shrink-0 snap-start flex-col justify-between rounded-xl border bg-[#171717] p-3 no-underline transition sm:w-[260px] ${
                    isHighlighted
                      ? "border-sky-400/70 ring-1 ring-sky-400/40"
                      : "border-white/10 hover:border-white/20 hover:bg-[#1e1e1e]"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <img
                          src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(
                            src.domain
                          )}&sz=32`}
                          alt=""
                          width={14}
                          height={14}
                          className="h-3.5 w-3.5 shrink-0 rounded-xs"
                        />
                        <span className="truncate text-xs font-medium text-neutral-200">
                          {src.title}
                        </span>
                      </div>
                      <StatusBadge status={src.status} />
                    </div>
                    {src.snippet && (
                      <p className="m-0 mt-1.5 line-clamp-2 text-[11px] leading-snug text-neutral-400">
                        {src.snippet}
                      </p>
                    )}
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-neutral-500">
                    <span className="min-w-0 truncate">{src.domain}</span>
                    <span className="shrink-0">[{src.id}]</span>
                  </div>
                </a>
              );
            })}
          </div>
        </div>
      )}

      <SourcesDrawer
        open={drawerOpen}
        sources={webSearch.sources}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}
