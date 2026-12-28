import type { FormEvent, KeyboardEvent } from "react";
import { ArrowUp } from "lucide-react";
import type { ChatMode } from "../../lib/types";

interface ComposerProps {
  mode: ChatMode;
  draft: string;
  hasPageContext: boolean;
  onDraftChange: (draft: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

export function Composer({
  mode,
  draft,
  hasPageContext,
  onDraftChange,
  onSubmit,
}: ComposerProps) {
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  return (
    <footer className="shrink-0 border-t border-line-subtle bg-panel p-3">
      <form
        onSubmit={onSubmit}
        className="rounded-2xl border border-line bg-input p-2 transition-colors focus-within:border-line-strong"
      >
        <textarea
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={handleKeyDown}
          rows={2}
          maxLength={4000}
          aria-label="Message"
          placeholder={
            mode === "chat"
              ? "Ask about this page…"
              : "Describe an agent task…"
          }
          className="max-h-32 min-h-[44px] w-full resize-none bg-transparent px-2 py-1 text-[12.5px] leading-relaxed text-ink outline-none placeholder:text-muted"
        />
        <div className="flex items-center justify-between gap-2 px-1 pt-1">
          <span className="truncate text-[10px] text-muted">
            {hasPageContext ? "Page context attached" : "No page context attached"}
          </span>
          <button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Send message"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-light text-on-light transition-colors hover:bg-light-hover disabled:opacity-35"
          >
            <ArrowUp size={15} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
      </form>
      <p className="mt-2 text-center text-[9.5px] tracking-[0.01em] text-muted">
        Local foundation · no agent actions enabled
      </p>
    </footer>
  );
}
