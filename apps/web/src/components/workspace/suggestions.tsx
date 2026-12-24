"use client";

import { useState } from "react";
import {
  BarChart3,
  Box,
  ChevronDown,
  ChevronUp,
  Code2,
  FileText,
  Gamepad2,
  LayoutTemplate,
  type LucideIcon,
} from "lucide-react";

interface SuggestionItem {
  Icon: LucideIcon;
  title: string;
  description: string;
  prompt: string;
}

const DEFAULT_SUGGESTIONS: SuggestionItem[] = [
  {
    Icon: Gamepad2,
    title: "Make a game",
    description: "Build a playable browser game",
    prompt:
      "Make a playable browser game with keyboard controls and a high score tracker.",
  },
  {
    Icon: Box,
    title: "Build a 3D scene",
    description: "An interactive world in the browser",
    prompt:
      "Build an interactive 3D scene in the browser with lighting and orbit controls.",
  },
  {
    Icon: LayoutTemplate,
    title: "Build a fullstack app",
    description: "Create a templated full-stack app",
    prompt:
      "Create a templated full-stack app with clean routing and form validation.",
  },
];

const EXTRA_SUGGESTIONS: SuggestionItem[] = [
  {
    Icon: BarChart3,
    title: "Analyze data",
    description: "Summarize trends and key metrics",
    prompt: "Analyze this dataset, highlight key trends, and summarize actionable metrics.",
  },
  {
    Icon: Code2,
    title: "Refactor code",
    description: "Clean up structure and performance",
    prompt: "Review this code and refactor it for clarity, modularity, and performance.",
  },
  {
    Icon: FileText,
    title: "Write docs",
    description: "Draft clear guides and API notes",
    prompt: "Draft clear developer documentation with usage examples and edge cases.",
  },
];

export function Suggestions({ onSelect }: { onSelect: (prompt: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const items = expanded
    ? [...DEFAULT_SUGGESTIONS, ...EXTRA_SUGGESTIONS]
    : DEFAULT_SUGGESTIONS;

  return (
    <div className="suggestions" aria-label="Suggested prompts">
      {items.map(({ Icon, title, description, prompt }) => (
        <button
          className="suggestion-row"
          key={title}
          onClick={() => onSelect(prompt)}
          type="button"
        >
          <Icon className="suggestion-icon" size={15} aria-hidden="true" />
          <span className="suggestion-copy">
            <strong>{title}</strong>
            <span className="suggestion-description">{description}</span>
          </span>
        </button>
      ))}
      <button
        className="suggestions-more"
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
      >
        {expanded ? (
          <ChevronUp size={13} aria-hidden="true" />
        ) : (
          <ChevronDown size={13} aria-hidden="true" />
        )}
        <span>{expanded ? "View less" : "View more"}</span>
      </button>
    </div>
  );
}
