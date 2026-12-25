import { generate } from "@chatops/ai-core";
import { env } from "../../config/env.js";

export const TITLE_SYSTEM_PROMPT = `Generate a concise, meaningful chat title in 2 to 4 words based on the user's message. Do not use quotes, punctuation, or filler words like 'How to' or 'Write a'. Examples:
- 'Write a JavaScript function to reverse a string' -> 'JavaScript Reverse String'
- 'what is api?' -> 'Understanding APIs'
- 'help me fix cors error in express' -> 'Fix Express CORS'
Return only the title text.`;

const TITLE_TIMEOUT_MS = 10_000;
const MAX_TITLE_LENGTH = 80;
const MAX_TITLE_WORDS = 4;
const MAX_FALLBACK_LENGTH = 40;

export function isPlaceholderConversationTitle(title: string | null | undefined): boolean {
  const value = String(title ?? "").trim().toLowerCase();
  return !value || value === "new chat" || value === "untitled" || value === "new conversation";
}

export function fallbackConversationTitle(question: string): string {
  const cleaned = question.trim();
  if (!cleaned) return "New Chat";
  const title = cleaned.slice(0, MAX_FALLBACK_LENGTH).trimEnd();
  return /^(chat|new chat|untitled|new conversation)$/i.test(title) ? `${title} message` : title;
}

export function sanitizeGeneratedTitle(raw: string): string {
  let title = (raw.split(/\r?\n/).map((line) => line.trim()).find(Boolean) ?? "")
    .replace(/^(?:chat\s+)?title\s*:\s*/i, "")
    .replace(/^[-*•]\s*/, "")
    .replace(/[.!?,;:]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  // Strip matching or wrapping quotes/backticks/markdown that a model may add
  // despite the prompt asking for plain title text only.
  for (let pass = 0; pass < 3; pass++) {
    const next = title
      .replace(/^["'`“”‘’*_#]+/, "")
      .replace(/["'`“”‘’*_#]+$/, "")
      .replace(/[.!?,;:]+$/g, "")
      .trim();
    if (next === title) break;
    title = next;
  }

  title = title.replace(/\s+/g, " ").trim();
  if (!title) return "";

  const words = title.split(" ").filter(Boolean);
  if (words.length > MAX_TITLE_WORDS) title = words.slice(0, MAX_TITLE_WORDS).join(" ");
  return title.slice(0, MAX_TITLE_LENGTH).trim();
}

export async function generateSmartConversationTitle(question: string, signal?: AbortSignal): Promise<string> {
  const fallback = fallbackConversationTitle(question);
  if (!question.trim() || !env.geminiApiKey) return fallback;

  try {
    const timeout = AbortSignal.timeout(TITLE_TIMEOUT_MS);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const content = await generate(
      { apiKey: env.geminiApiKey, model: env.geminiModel, fallbackModel: env.geminiFallbackModel },
      {
        system: TITLE_SYSTEM_PROMPT,
        contents: [{ role: "user", parts: [{ text: question.slice(0, 2000) }] }],
        generationConfig: { maxOutputTokens: 128, temperature: 0.2 },
        signal: combined,
      },
    );
    const raw = content.parts
      .filter((part) => !part.thought)
      .map((part) => part.text ?? "")
      .join(" ")
      .trim();
    return sanitizeGeneratedTitle(raw) || fallback;
  } catch {
    return fallback;
  }
}

const pendingTitleJobs = new Map<number, Promise<string>>();

export function trackConversationTitleJob(conversationId: number, job: Promise<string>) {
  const tracked = job.catch(() => "");
  pendingTitleJobs.set(conversationId, tracked);
  const clean = () => {
    if (pendingTitleJobs.get(conversationId) === tracked) pendingTitleJobs.delete(conversationId);
  };
  void tracked.then(clean, clean);
}

export async function waitForConversationTitleJob(conversationId: number) {
  const job = pendingTitleJobs.get(conversationId);
  if (job) {
    try { await job; } catch { /* The saved fallback title remains usable. */ }
  }
}
