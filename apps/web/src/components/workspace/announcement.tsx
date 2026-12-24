"use client";

import { useState } from "react";

export function Announcement() {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;

  return (
    <aside className="announcement" aria-label="ChatOps updates">
      <span>Follow us for the latest in AI news and advancements.</span>
      <div className="announcement-links" aria-label="Social links">
        <a href="https://x.com" target="_blank" rel="noreferrer" aria-label="X">𝕏</a>
        <a href="https://www.linkedin.com" target="_blank" rel="noreferrer" aria-label="LinkedIn">in</a>
        <a href="https://www.youtube.com" target="_blank" rel="noreferrer" aria-label="YouTube">▶</a>
      </div>
      <button type="button" className="announcement-close" aria-label="Dismiss announcement" onClick={() => setVisible(false)}>×</button>
    </aside>
  );
}
