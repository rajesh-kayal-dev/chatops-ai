"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { apiFetch, apiRequest, requestError } from "../../lib/api";
import type { Action, Message as ChatMessage } from "./types";

export function Message({ message, token, last, regenerate, pending }: { message: ChatMessage; token: string; last: boolean; regenerate: () => void; pending: boolean }) {
  const [status, setStatus] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);
  const audioUrl = useRef<string | null>(null);
  useEffect(() => () => { audio.current?.pause(); if (audioUrl.current) URL.revokeObjectURL(audioUrl.current); }, []);
  async function speak() {
    if (audio.current) { audio.current.pause(); audio.current = null; return; }
    try {
      setStatus("Preparing speech…");
      const response = await apiFetch("/api/voice/tts", token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: message.content.slice(0, 4000) }) });
      const url = URL.createObjectURL(await response.blob());
      audioUrl.current = url;
      const player = new Audio(url); audio.current = player;
      player.onended = () => { URL.revokeObjectURL(url); audio.current = null; };
      player.onerror = () => { URL.revokeObjectURL(url); setStatus("Audio playback failed."); };
      await player.play(); setStatus("");
    } catch (error) { setStatus(requestError(error)); }
  }
  return <article className={`chat-message ${message.role}`}><div className="message-label">{message.role === "user" ? "You" : "ChatOps"}</div><div className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: ({ children, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer">{children}</a>, pre: ({ children }) => <CodeBlock>{children}</CodeBlock> }}>{message.content || (pending ? "Thinking…" : "")}</ReactMarkdown></div>{message.content && <div className="message-actions"><button onClick={async () => { try { await navigator.clipboard.writeText(message.content); setStatus("Copied"); } catch { setStatus("Clipboard access is unavailable."); } }}>Copy</button>{message.role === "assistant" && message.id > 0 && <><button onClick={() => void speak()}>Read aloud</button>{last && <button disabled={pending} onClick={regenerate}>Regenerate</button>}</>}</div>}{status && <small role="status">{status}</small>}</article>;
}

function CodeBlock({ children }: { children: ReactNode }) {
  const node = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);
  return <div className="code-block"><button onClick={async () => { try { await navigator.clipboard.writeText(node.current?.textContent ?? ""); setCopied(true); } catch { setCopied(false); } }}>{copied ? "Copied" : "Copy code"}</button><pre ref={node} tabIndex={0}>{children}</pre></div>;
}

export function ActionCard({ action, token }: { action: Action; token: string }) {
  const [result, setResult] = useState<string | null>(null), [pending, setPending] = useState(false);
  const attempted = useRef(false);
  return <section className="action-card"><h3>Review {action.name.replace(/_/g, " ")}</h3><p>{action.description}</p><pre>{JSON.stringify(action.args, null, 2)}</pre>{result ? <p role="status">{result}</p> : <><p>This action will change your connected Google account.</p><button className="primary" disabled={pending} onClick={async () => {
    if (attempted.current) return; attempted.current = true; setPending(true);
    try { const value = await apiRequest<Record<string, unknown>>(`/api/chat/tools/${encodeURIComponent(action.name)}/execute`, token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ args: action.args, confirmed: true }) }); setResult(value.ok || value.success ? "Action completed." : typeof value.error === "string" ? value.error : "Action could not be completed."); }
    catch { setResult("The result could not be confirmed. Check your Google account before trying again."); } finally { setPending(false); }
  }}>{pending ? "Running…" : "Approve and run"}</button></>}</section>;
}
