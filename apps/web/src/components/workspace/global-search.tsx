"use client";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { Conversation } from "./types";

export function GlobalSearch({
  open,
  conversations,
  onClose,
  onSelect,
}: {
  open: boolean;
  conversations: Conversation[];
  onClose: () => void;
  onSelect: (id: number) => void;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelected(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  const normalized = query.trim().toLowerCase();
  const results = normalized
    ? conversations.filter((chat) => chat.title.toLowerCase().includes(normalized))
    : conversations;

  useEffect(() => {
    setSelected(0);
  }, [query]);

  const choose = (chat: Conversation) => {
    onSelect(chat.id);
    onClose();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelected((index) => Math.min(index + 1, Math.max(results.length - 1, 0)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelected((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && results[selected]) {
      event.preventDefault();
      choose(results[selected]);
    }
  };

  return (
    <div
      className={`global-search-overlay ${open ? "open" : ""}`}
      aria-hidden={!open}
      inert={open ? undefined : true}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="global-search-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Search chats"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="global-search-input-row">
          <svg
            width={18}
            height={18}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="global-search-input-icon"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={inputRef}
            className="global-search-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Search…"
            aria-label="Search chats"
            autoComplete="off"
          />
          <button
            type="button"
            className="global-search-close"
            aria-label="Close search"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="global-search-results">
          <p className="global-search-heading">Recent chats</p>
          {results.length ? (
            <div className="global-search-list" role="listbox" aria-label="Recent chats">
              {results.map((chat, index) => (
                <button
                  key={chat.id}
                  type="button"
                  role="option"
                  aria-selected={index === selected}
                  className={`global-search-item ${index === selected ? "selected" : ""}`}
                  onMouseEnter={() => setSelected(index)}
                  onClick={() => choose(chat)}
                >
                  <svg
                    width={16}
                    height={16}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="global-search-item-icon"
                    aria-hidden="true"
                  >
                    <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5a8.4 8.4 0 0 1-.9-3.7 8.4 8.4 0 0 1 8.4-8.8 8.4 8.4 0 0 1 8.6 8Z" />
                  </svg>
                  <span>{chat.title}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="global-search-empty">No chats found</p>
          )}
        </div>
      </section>
    </div>
  );
}
