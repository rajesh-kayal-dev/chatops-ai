import { useEffect, useRef } from "react";
import { Check, MessageSquare, Sparkles } from "lucide-react";
import type { ChatMessage, ChatMode } from "../../lib/types";

interface MessageListProps {
  messages: ChatMessage[];
  mode: ChatMode;
  hasPageContext: boolean;
}

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
});

export function MessageList({
  messages,
  mode,
  hasPageContext,
}: MessageListProps) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  if (!messages.length) {
    const EmptyIcon = mode === "chat" ? MessageSquare : Sparkles;
    return (
      <div className="flex h-full flex-col items-center justify-center px-7 py-10 text-center">
        <div className="grid h-11 w-11 place-items-center rounded-2xl border border-line bg-surface text-strong">
          <EmptyIcon size={19} aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-[14px] font-semibold tracking-[-0.01em] text-strong">
          {mode === "chat" ? "Start a conversation" : "Agent workspace"}
        </h2>
        <p className="mt-1.5 max-w-[260px] text-[11.5px] leading-relaxed text-muted">
          {mode === "chat"
            ? "Read the current page as context, then send a message from the composer below."
            : "The agent mode shell is ready. Page context is read-only in this foundation step."}
        </p>
        {hasPageContext && (
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-line bg-panel px-2.5 py-1 text-[10px] font-medium text-subtle">
            <Check size={11} aria-hidden="true" />
            Current page attached
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      role="log"
      aria-live="polite"
      aria-label="Conversation"
      className="flex flex-col gap-4 px-4 py-5"
    >
      {messages.map((message) => {
        const isUser = message.role === "user";
        return (
          <article
            key={message.id}
            className={`flex ${isUser ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl border px-3.5 py-2.5 ${
                isUser
                  ? "rounded-br-md border-line bg-surface"
                  : "rounded-bl-md border-line-subtle bg-panel"
              }`}
            >
              <div className="mb-1 flex items-center gap-2">
                <span className="text-[9.5px] font-medium uppercase tracking-[0.14em] text-muted">
                  {isUser ? "You" : "Assistant"}
                </span>
                <time
                  dateTime={new Date(message.createdAt).toISOString()}
                  className="text-[9.5px] text-muted"
                >
                  {timeFormatter.format(message.createdAt)}
                </time>
              </div>
              <p className="whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-ink">
                {message.content}
              </p>
            </div>
          </article>
        );
      })}
      <div ref={endRef} />
    </div>
  );
}
