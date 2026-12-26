"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Check,
  Code,
  Copy,
  Globe,
  Link2,
  RotateCcw,
  Send,
  Share,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  WrapText,
} from "lucide-react";
import { apiFetch, apiRequest, requestError } from "../../lib/api";
import type { Action, Message as ChatMessage } from "./types";
import {
  ImageDotGrid,
  ImageThumbnailCard,
  type GeneratedImageItem,
} from "./image-generation";

export function Message({
  message,
  token,
  last,
  regenerate,
  pending,
  onOpenImage,
  onShareImage,
  onRetryImage,
}: {
  message: ChatMessage;
  token: string;
  last: boolean;
  regenerate: () => void;
  pending: boolean;
  onOpenImage?: (image: GeneratedImageItem) => void;
  onShareImage?: (image: GeneratedImageItem) => void;
  onRetryImage?: (messageId: number, prompt: string, modelOverride?: "cloudflare") => void;
}) {
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [feedback, setFeedback] = useState<"up" | "down" | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const audioUrl = useRef<string | null>(null);
  const shareRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pending) setRegenerating(false);
  }, [pending]);

  useEffect(() => {
    if (!shareOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (shareRef.current && !shareRef.current.contains(e.target as Node)) {
        setShareOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShareOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [shareOpen]);

  useEffect(
    () => () => {
      audio.current?.pause();
      if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    },
    []
  );

  async function speak() {
    if (audio.current) {
      audio.current.pause();
      audio.current = null;
      setSpeaking(false);
      return;
    }
    try {
      let url = audioUrl.current;
      if (!url) {
        const response = await apiFetch("/api/voice/tts", token, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: message.content.slice(0, 4000),
            voice_name: "Aoede",
          }),
        });
        url = URL.createObjectURL(await response.blob());
        audioUrl.current = url;
      }
      const player = new Audio(url);
      audio.current = player;
      setSpeaking(true);
      player.onended = () => {
        audio.current = null;
        setSpeaking(false);
      };
      player.onerror = () => {
        setSpeaking(false);
        setStatus("Audio playback failed.");
      };
      await player.play();
      setStatus("");
    } catch (error) {
      setSpeaking(false);
      setStatus(requestError(error));
    }
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setStatus("Copied to clipboard");
      window.setTimeout(() => {
        setCopied(false);
        setStatus("");
      }, 1800);
    } catch {
      setStatus("Clipboard access is unavailable.");
    }
  }

  async function toggleFeedback(target: "up" | "down") {
    const next = feedback === target ? null : target;
    setFeedback(next);
    if (!token || message.id <= 0) return;
    try {
      await apiRequest(`/api/workspace/messages/${message.id}/feedback`, token, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating: next }),
      });
    } catch {
      /* Keep optimistic UI state */
    }
  }

  function getShareUrl(): string {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}/?msg=${message.id}`;
  }

  async function copyShareLink() {
    try {
      await navigator.clipboard.writeText(getShareUrl());
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      setStatus("Clipboard access is unavailable.");
    }
  }

  const isStreaming = message.role === "assistant" && pending && last;

  if (message.kind === "image-loading") {
    return (
      <article className="chat-message assistant">
        <ImageDotGrid
          progress={message.progress ?? 10}
          label={message.stage ?? "Creating image"}
          prompt={message.metadata?.prompt ?? (message.content || undefined)}
        />
      </article>
    );
  }

  if (message.kind === "image" && message.image) {
    return (
      <article className="chat-message assistant">
        <ImageThumbnailCard
          image={message.image}
          onOpen={(item) => onOpenImage?.(item)}
          onShare={(item) => onShareImage?.(item)}
        />
      </article>
    );
  }

  if (message.kind === "error") {
    const retryPrompt = message.metadata?.prompt;
    const showRetryButtons = Boolean(retryPrompt && !message.metadata?.retried && onRetryImage);
    return (
      <article className="chat-message assistant is-error">
        <div className="markdown">
          <p>{message.content}</p>
        </div>
        {showRetryButtons && (
          <div className="image-error-actions" style={{ display: "flex", gap: "8px", marginTop: "10px" }}>
            <button
              type="button"
              className="topbar-login"
              onClick={() => onRetryImage!(message.id, retryPrompt!)}
            >
              Retry
            </button>
            <button
              type="button"
              className="topbar-signup"
              onClick={() => onRetryImage!(message.id, retryPrompt!, "cloudflare")}
            >
              Use Cloudflare
            </button>
          </div>
        )}
      </article>
    );
  }

  return (
    <article
      className={`chat-message ${message.role}${isStreaming ? " is-streaming" : ""}`}
    >
      <div className="markdown">
        {!message.content && isStreaming ? (
          <span className="streaming-dots" aria-label="Thinking">
            <span />
            <span />
            <span />
          </span>
        ) : (
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              a: ({ children, ...props }) => (
                <a {...props} target="_blank" rel="noopener noreferrer">
                  {children}
                </a>
              ),
              pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
            }}
          >
            {message.content}
          </ReactMarkdown>
        )}
      </div>

      {message.content && message.role === "assistant" && (
        <div className="message-icon-actions" aria-label="Message actions">
          <button
            type="button"
            className="msg-icon-btn"
            aria-label="Copy response"
            title={copied ? "Copied to clipboard" : "Copy"}
            onClick={() => void copyText()}
          >
            {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
          </button>

          <button
            type="button"
            className={`msg-icon-btn${feedback === "up" ? " is-active" : ""}`}
            aria-label="Good response"
            aria-pressed={feedback === "up"}
            title="Good response"
            onClick={() => void toggleFeedback("up")}
          >
            <ThumbsUp
              size={15}
              fill={feedback === "up" ? "currentColor" : "none"}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            className={`msg-icon-btn${feedback === "down" ? " is-active" : ""}`}
            aria-label="Bad response"
            aria-pressed={feedback === "down"}
            title="Bad response"
            onClick={() => void toggleFeedback("down")}
          >
            <ThumbsDown
              size={15}
              fill={feedback === "down" ? "currentColor" : "none"}
              aria-hidden="true"
            />
          </button>

          {message.id > 0 && (
            <button
              type="button"
              className={`msg-icon-btn${speaking ? " msg-stop-speaking-btn" : ""}`}
              aria-label={speaking ? "Stop reading" : "Read aloud"}
              title={speaking ? "Stop" : "Read aloud"}
              onClick={() => void speak()}
            >
              {speaking ? (
                <span className="msg-stop-circle" aria-hidden="true">
                  <span className="msg-stop-square" />
                </span>
              ) : (
                <Volume2 size={15} aria-hidden="true" />
              )}
            </button>
          )}

          <div className="msg-share-anchor" ref={shareRef}>
            <button
              type="button"
              className="msg-icon-btn"
              aria-label="Share response"
              aria-expanded={shareOpen}
              title="Share"
              onClick={() => setShareOpen((v) => !v)}
            >
              <Share size={15} aria-hidden="true" />
            </button>
            {shareOpen && (
              <div className="msg-share-popover" role="dialog" aria-label="Share message link">
                <div className="msg-share-head">
                  <Globe size={15} aria-hidden="true" />
                  <strong>Share a public link to this message</strong>
                </div>
                <p>Anyone with this link can access this message.</p>
                <div className="msg-share-actions">
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(getShareUrl())}`}
                    target="_blank"
                    rel="noreferrer"
                    className="msg-share-circle"
                    aria-label="Share on WhatsApp"
                  >
                    W
                  </a>
                  <a
                    href={`https://t.me/share/url?url=${encodeURIComponent(getShareUrl())}`}
                    target="_blank"
                    rel="noreferrer"
                    className="msg-share-circle"
                    aria-label="Share on Telegram"
                  >
                    <Send size={13} aria-hidden="true" />
                  </a>
                  <a
                    href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(getShareUrl())}`}
                    target="_blank"
                    rel="noreferrer"
                    className="msg-share-circle"
                    aria-label="Share on Facebook"
                  >
                    f
                  </a>
                  <button
                    type="button"
                    className="msg-share-copy-btn"
                    onClick={() => void copyShareLink()}
                  >
                    {linkCopied ? <Check size={14} aria-hidden="true" /> : <Link2 size={14} aria-hidden="true" />}
                    <span>{linkCopied ? "Copied" : "Copy link"}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {message.id > 0 && last && (
            <button
              type="button"
              className="msg-icon-btn"
              aria-label="Regenerate response"
              title="Regenerate"
              disabled={pending}
              onClick={() => {
                setRegenerating(true);
                regenerate();
              }}
            >
              <RotateCcw
                size={15}
                className={regenerating || pending ? "tpl-spin" : ""}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      )}

      {message.content && message.role === "user" && (
        <div className="message-user-actions">
          <button
            type="button"
            className="msg-icon-btn"
            aria-label="Copy message"
            title={copied ? "Copied to clipboard" : "Copy"}
            onClick={() => void copyText()}
          >
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          </button>
        </div>
      )}

      {status && (
        <small className="msg-status" role="status">
          {status}
        </small>
      )}
    </article>
  );
}

function formatLangLabel(lang: string): string {
  const map: Record<string, string> = {
    js: "JavaScript",
    javascript: "JavaScript",
    ts: "TypeScript",
    typescript: "TypeScript",
    py: "Python",
    python: "Python",
    java: "Java",
    json: "JSON",
    html: "HTML",
    css: "CSS",
    sql: "SQL",
    bash: "Bash",
    sh: "Shell",
    shell: "Shell",
    cpp: "C++",
    c: "C",
    go: "Go",
    rust: "Rust",
  };
  return map[lang.toLowerCase()] ?? (lang ? lang.charAt(0).toUpperCase() + lang.slice(1) : "Code");
}

const TOKEN_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\b(function|const|let|var|return|if|else|for|while|new|class|import|export|from|async|await|try|catch|throw|def|elif|True|False|None|public|private|static|void|int|boolean|string|interface|type|extends|implements|true|false|null|undefined)\b|\b(\d+(?:\.\d+)?)\b|\b([a-zA-Z_$][\w$]*)(?=\s*\()/g;

function highlightCode(source: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN_RE.exec(source)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(source.slice(lastIndex, match.index));
    }
    const [full, comment, str, kw, num, fn] = match;
    if (comment) nodes.push(<span key={key++} className="tok-comment">{full}</span>);
    else if (str) nodes.push(<span key={key++} className="tok-string">{full}</span>);
    else if (kw) nodes.push(<span key={key++} className="tok-keyword">{full}</span>);
    else if (num) nodes.push(<span key={key++} className="tok-number">{full}</span>);
    else if (fn) nodes.push(<span key={key++} className="tok-fn">{full}</span>);
    else nodes.push(full);
    lastIndex = match.index + full.length;
  }
  if (lastIndex < source.length) {
    nodes.push(source.slice(lastIndex));
  }
  return nodes;
}

function CodeBlock({ children }: { children: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const [wrap, setWrap] = useState(false);

  const codeEl =
    children && typeof children === "object" && "props" in children
      ? (children as { props?: { className?: string; children?: ReactNode } })
      : null;
  const className = codeEl?.props?.className ?? "";
  const langMatch = className.match(/language-([\w-]+)/);
  const langLabel = formatLangLabel(langMatch?.[1] ?? "");
  const rawCode = String(codeEl?.props?.children ?? "").replace(/\n$/, "");

  return (
    <div className="tpl-code-block">
      <div className="tpl-code-header">
        <span className="tpl-code-lang">
          <Code size={14} aria-hidden="true" />
          <span>{langLabel}</span>
        </span>
        <div className="tpl-code-actions">
          <button
            type="button"
            className="tpl-code-icon-btn"
            aria-label={wrap ? "Disable word wrap" : "Enable word wrap"}
            title={wrap ? "Unwrap" : "Wrap"}
            onClick={() => setWrap((v) => !v)}
          >
            <WrapText size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="tpl-code-icon-btn"
            aria-label={copied ? "Copied code" : "Copy code"}
            title={copied ? "Copied" : "Copy"}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(rawCode);
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1800);
              } catch {
                setCopied(false);
              }
            }}
          >
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
          </button>
        </div>
      </div>
      <pre className={`tpl-code-pre${wrap ? " is-wrap" : ""}`} tabIndex={0}>
        <code>{highlightCode(rawCode)}</code>
      </pre>
    </div>
  );
}

export function ActionCard({ action, token }: { action: Action; token: string }) {
  const [result, setResult] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const attempted = useRef(false);
  return (
    <section className="action-card">
      <h3>Review {action.name.replace(/_/g, " ")}</h3>
      <p>{action.description}</p>
      <pre>{JSON.stringify(action.args, null, 2)}</pre>
      {result ? (
        <p role="status">{result}</p>
      ) : (
        <>
          <p>This action will change your connected Google account.</p>
          <button
            className="primary"
            disabled={pending}
            onClick={async () => {
              if (attempted.current) return;
              attempted.current = true;
              setPending(true);
              try {
                const value = await apiRequest<Record<string, unknown>>(
                  `/api/chat/tools/${encodeURIComponent(action.name)}/execute`,
                  token,
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ args: action.args, confirmed: true }),
                  }
                );
                setResult(
                  value.ok || value.success
                    ? "Action completed."
                    : typeof value.error === "string"
                    ? value.error
                    : "Action could not be completed."
                );
              } catch {
                setResult(
                  "The result could not be confirmed. Check your Google account before trying again."
                );
              } finally {
                setPending(false);
              }
            }}
          >
            {pending ? "Running…" : "Approve and run"}
          </button>
        </>
      )}
    </section>
  );
}
