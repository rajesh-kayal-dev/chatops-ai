"use client";

import { ArrowUp } from "lucide-react";

interface ComposerBarProps {
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  onSubmit: () => void;
}

export function ComposerBar({
  value,
  disabled,
  onChange,
  onSubmit,
}: ComposerBarProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!value.trim() || disabled) return;
        onSubmit();
      }}
      className="flex w-full max-w-md items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] p-1.5 pl-4 backdrop-blur-md transition focus-within:border-white/25"
    >
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Type a message..."
        aria-label="Type a message in voice mode"
        disabled={disabled}
        className="min-w-0 flex-1 border-0 bg-transparent px-0 py-1.5 text-sm text-white placeholder:text-slate-500 focus:outline-none"
      />
      <button
        type="submit"
        disabled={disabled || !value.trim()}
        className="flex items-center gap-1.5 rounded-full border-0 bg-white/12 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-white/20 disabled:opacity-40"
      >
        <span>Send</span>
        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </form>
  );
}
