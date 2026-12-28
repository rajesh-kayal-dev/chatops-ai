import { MessageSquare, Sparkles } from "lucide-react";
import type { ChatMode } from "../../lib/types";

interface ModeToggleProps {
  mode: ChatMode;
  onChange: (mode: ChatMode) => void;
}

const MODES = [
  { value: "chat", label: "Chat", icon: MessageSquare },
  { value: "agent", label: "Agent", icon: Sparkles },
] as const;

export function ModeToggle({ mode, onChange }: ModeToggleProps) {
  return (
    <div
      role="tablist"
      aria-label="ChatOps mode"
      className="flex shrink-0 items-center gap-0.5 rounded-full border border-line bg-canvas p-0.5"
    >
      {MODES.map((option) => {
        const Icon = option.icon;
        const active = mode === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
              active
                ? "bg-surface text-strong"
                : "text-muted hover:text-subtle"
            }`}
          >
            <Icon size={12} strokeWidth={2} aria-hidden="true" />
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
