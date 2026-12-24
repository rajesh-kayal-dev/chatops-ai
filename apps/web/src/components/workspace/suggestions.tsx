import { useState } from "react";

const suggestions = [
  { icon: "♧", title: "Make a game", description: "Build a playable browser game", prompt: "Help me build a playable browser game" },
  { icon: "⬡", title: "Build a 3D scene", description: "An interactive world in the browser", prompt: "Help me create an interactive 3D scene in the browser" },
  { icon: "▤", title: "Build a fullstack app", description: "Create a templated full-stack app", prompt: "Help me plan and build a full-stack app" },
  { icon: "✦", title: "Explore an idea", description: "Turn a rough idea into a clear plan", prompt: "Help me turn an idea into a clear project plan" },
  { icon: "⌕", title: "Research a topic", description: "Find useful context and next steps", prompt: "Research a topic and summarize useful next steps" },
];

export function Suggestions({ onSelect }: { onSelect: (prompt: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="suggestions" aria-label="Suggested prompts">
      {suggestions.slice(0, expanded ? suggestions.length : 3).map((item) => (
        <button className="suggestion-row" key={item.title} onClick={() => onSelect(item.prompt)} type="button">
          <span className="suggestion-icon" aria-hidden="true">{item.icon}</span>
          <strong>{item.title}</strong>
          <span className="suggestion-description">{item.description}</span>
        </button>
      ))}
      <button className="suggestions-more" type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
        <span aria-hidden="true">⌄</span>{expanded ? "View less" : "View more"}
      </button>
    </div>
  );
}

