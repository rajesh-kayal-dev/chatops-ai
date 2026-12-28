import { MessageSquare } from "lucide-react";
import type { ChatMode, TabSummary } from "../../lib/types";
import { ModeToggle } from "./ModeToggle";

interface HeaderProps {
  mode: ChatMode;
  onModeChange: (mode: ChatMode) => void;
  tab: TabSummary | null;
}

export function Header({ mode, onModeChange, tab }: HeaderProps) {
  return (
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line-subtle bg-panel px-4 py-3">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-line bg-surface text-strong">
          <MessageSquare size={15} strokeWidth={2.2} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h1 className="text-[13px] font-semibold tracking-[-0.01em] text-strong">
              ChatOps
            </h1>
            <span className="h-1 w-1 rounded-full bg-muted" aria-hidden="true" />
            <span className="text-[9.5px] font-medium uppercase tracking-[0.16em] text-muted">
              Side Panel
            </span>
          </div>
          <p className="truncate text-[10.5px] text-muted">
            {tab?.title ?? "Ready for the current page"}
          </p>
        </div>
      </div>
      <ModeToggle mode={mode} onChange={onModeChange} />
    </header>
  );
}
