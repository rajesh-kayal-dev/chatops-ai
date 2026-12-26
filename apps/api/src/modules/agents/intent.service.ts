import { pool } from "../../database/pool.js";
import type { AgentEvent } from "./agent.service.js";

export type ChatIntent = "greeting" | "identity" | "casual" | "bye";

const GREETING_RE =
  /^(?:hi+|hello+|hey+|namaste|helo|good\s+(?:morning|afternoon|evening)|kaise\s+ho|kya\s+haal(?:\s+hai)?)[!?.,\s]*$/i;

const IDENTITY_RE =
  /\b(?:kon\s+ho|kaun\s+ho|who\s+are\s+you|tum\s+kaun|aap\s+kaun|what\s+are\s+you|introduce\s+yourself)\b/i;

const CASUAL_RE =
  /^(?:ok|okay|thik\s+hai|theek\s+hai|achha|accha|nice|cool|great|thanks|thank\s+you|shukriya|dhanyawad|hmm+|haan|yes|no|nahi)[!?.,\s]*$/i;

const BYE_RE =
  /^(?:bye+|goodbye|see\s+you|tata|alvida|good\s+night|gn|chalta\s+hoon)[!?.,\s]*$/i;

export function detectIntent(message: string): ChatIntent | null {
  const trimmed = message.trim();
  if (!trimmed || trimmed.length > 120) return null;
  if (IDENTITY_RE.test(trimmed)) return "identity";
  if (GREETING_RE.test(trimmed)) return "greeting";
  if (BYE_RE.test(trimmed)) return "bye";
  if (CASUAL_RE.test(trimmed)) return "casual";
  return null;
}

export async function getUserFirstName(userId: number): Promise<string | null> {
  try {
    const res = await pool.query<{ name: string | null }>(
      "SELECT name FROM users WHERE id = $1",
      [userId]
    );
    const full = res.rows[0]?.name?.trim();
    if (!full) return null;
    return full.split(/\s+/)[0] || null;
  } catch {
    return null;
  }
}

export function buildIntentReply(
  intent: ChatIntent,
  firstName: string | null
): string {
  switch (intent) {
    case "greeting":
      return firstName ? `Hi ${firstName}, kaise ho?` : "Hi, kaise ho?";
    case "identity":
      return "Main ChatOps hoon, ek AI assistant. Main chat, images aur voice mein help kar sakta hoon.";
    case "casual":
      return "Batao, main kaise help kar sakta hoon?";
    case "bye":
      return firstName ? `Bye ${firstName}! Phir milte hain.` : "Bye! Phir milte hain.";
  }
}

export async function streamTextWordByWord(
  text: string,
  emit?: (event: AgentEvent) => void,
  signal?: AbortSignal
): Promise<string> {
  if (!emit) return text;
  const tokens = text.match(/\S+\s*/g) ?? [text];
  for (const token of tokens) {
    signal?.throwIfAborted();
    emit({ type: "delta", delta: token });
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return text;
}
