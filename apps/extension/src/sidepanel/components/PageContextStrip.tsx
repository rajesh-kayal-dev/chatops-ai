import { Check, Globe, X } from "lucide-react";
import type { PageContext, TabSummary } from "../../lib/types";

interface PageContextStripProps {
  tab: TabSummary | null;
  pageContext: PageContext | null;
  readingPage: boolean;
  error: string;
  onReadPage: () => void;
  onClearPageContext: () => void;
}

export function PageContextStrip({
  tab,
  pageContext,
  readingPage,
  error,
  onReadPage,
  onClearPageContext,
}: PageContextStripProps) {
  return (
    <section
      aria-label="Page context"
      className="shrink-0 border-b border-line-subtle bg-panel/70 px-4 py-3"
    >
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-line-subtle bg-surface text-subtle">
          <Globe size={13} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11.5px] font-medium text-ink">
            {tab?.title ?? "No active tab"}
          </p>
          <p className="truncate text-[10.5px] text-muted">
            {tab?.url || "Open a webpage to capture context."}
          </p>
        </div>
        <button
          type="button"
          onClick={onReadPage}
          disabled={readingPage || !tab}
          className="shrink-0 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[10.5px] font-medium text-ink transition-colors hover:bg-surface-hover disabled:opacity-45"
        >
          {readingPage ? "Reading…" : pageContext ? "Refresh" : "Read page"}
        </button>
      </div>

      {pageContext && (
        <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-line-subtle bg-canvas/70 px-2.5 py-2">
          <Check size={12} className="shrink-0 text-[#a9c7ad]" aria-hidden="true" />
          <p className="min-w-0 flex-1 truncate text-[10.5px] text-subtle">
            <span className="font-medium text-ink">
              {pageContext.title || "Untitled page"}
            </span>
            <span className="text-muted">
              {" "}
              · {pageContext.elements.length} elements ·{" "}
              {pageContext.text.length.toLocaleString()} chars
            </span>
          </p>
          <button
            type="button"
            onClick={onClearPageContext}
            aria-label="Clear page context"
            className="rounded p-0.5 text-muted transition-colors hover:text-ink"
          >
            <X size={12} aria-hidden="true" />
          </button>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="mt-2 rounded-lg border border-danger/25 bg-danger/10 px-2.5 py-2 text-[10.5px] leading-relaxed text-danger"
        >
          {error}
        </p>
      )}
    </section>
  );
}
