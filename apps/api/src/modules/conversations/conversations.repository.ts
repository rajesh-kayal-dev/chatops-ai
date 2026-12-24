import { pool } from "../../database/pool.js";
import { HttpError } from "../../middleware/errors.js";

export interface StoredMessage { id: number; role: "user" | "assistant"; content: string; }
export interface ConversationSnapshot { conversationId?: number; latestId: number; messages: StoredMessage[]; }

export function generateConversationTitle(question: string, _answer = ""): string {
  const cleaned = question.replace(/\s+/g, " ").trim().replace(/[.!?,;:]+$/, "");
  const lower = cleaned.toLowerCase();

  if (/^(hi|hii+|hello|hey|heyy+|yo|sup|hola|namaste|good\s+(morning|afternoon|evening|night)|how\s+are\s+you)(\b|$)/.test(lower)) {
    return "Greeting response";
  }
  if (/^(bye|goodbye|see\s+you|take\s+care|gn)(\b|$)/.test(lower)) {
    return "Quick farewell";
  }
  if (/^(thanks|thank\s+you|thx|ty)(\b|$)/.test(lower)) {
    return "Thank you note";
  }

  const trimmed = cleaned
    .replace(/^(i\s+want\s+(?:to\s+)?know|i'?d\s+like\s+(?:to\s+)?know|can\s+you\s+tell\s+me|can\s+you|could\s+you|please|help\s+me|tell\s+me|show\s+me|give\s+me)\s+/i, "")
    .trim();

  if (/^what\s+ai\s+can\s+do$/i.test(trimmed)) {
    return "AI capabilities overview";
  }

  const whatMatch = trimmed.match(/^what(?:'s| is| are)\s+(?:(?:an?|the)\s+)?(.+)$/i);
  if (whatMatch) {
    const topic = whatMatch[1].trim().split(/\s+/).slice(0, 5).join(" ");
    return `Understanding ${topic}`.slice(0, 48).trim();
  }

  const explainMatch = trimmed.match(/^explain\s+(?:(?:an?|the)\s+)?(.+)$/i);
  if (explainMatch) {
    const topic = explainMatch[1].trim().split(/\s+/).slice(0, 5).join(" ");
    return `Explaining ${topic}`.slice(0, 48).trim();
  }

  const words = trimmed.split(/\s+/).slice(0, 6);
  let title = words.join(" ").slice(0, 48).trim();
  if (!title) return "New Chat";
  if (words.length === 1 && title.length <= 16) {
    title = `About ${title}`;
  }
  return title.charAt(0).toUpperCase() + title.slice(1);
}

export async function loadSnapshot(userId: number, conversationId?: number): Promise<ConversationSnapshot> {
  if (!conversationId) return { latestId: 0, messages: [] };
  const owned = await pool.query("SELECT id FROM conversations WHERE id=$1 AND user_id=$2", [conversationId, userId]);
  if (!owned.rowCount) throw new HttpError(404, "Conversation not found.");
  const result = await pool.query<StoredMessage>("SELECT id,role,content FROM messages WHERE conversation_id=$1 ORDER BY id DESC LIMIT 20", [conversationId]);
  return { conversationId, latestId: result.rows[0]?.id ?? 0, messages: result.rows.reverse() };
}

export async function saveTurn(userId: number, snapshot: ConversationSnapshot, question: string, answer: string, signal?: AbortSignal) {
  if (!answer.trim()) throw new HttpError(502, "The model returned an empty answer.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let conversationId = snapshot.conversationId;
    if (conversationId) {
      const owned = await client.query("SELECT id FROM conversations WHERE id=$1 AND user_id=$2 FOR UPDATE", [conversationId, userId]);
      if (!owned.rowCount) throw new HttpError(404, "Conversation not found.");
      const latest = await client.query("SELECT id FROM messages WHERE conversation_id=$1 ORDER BY id DESC LIMIT 1", [conversationId]);
      if ((latest.rows[0]?.id ?? 0) !== snapshot.latestId) throw new HttpError(409, "The conversation changed while generating. Reload before trying again.");
    } else {
      const title = generateConversationTitle(question, answer);
      const created = await client.query("INSERT INTO conversations(user_id,title) VALUES($1,$2) RETURNING id", [userId, title]);
      conversationId = created.rows[0].id as number;
    }
    signal?.throwIfAborted();
    const user = await client.query("INSERT INTO messages(conversation_id,role,content) VALUES($1,'user',$2) RETURNING id", [conversationId, question]);
    const assistant = await client.query("INSERT INTO messages(conversation_id,role,content) VALUES($1,'assistant',$2) RETURNING id", [conversationId, answer]);
    await client.query("UPDATE conversations SET updated_at=NOW() WHERE id=$1", [conversationId]);
    signal?.throwIfAborted();
    await client.query("COMMIT");
    return { conversation_id: conversationId, message_id: assistant.rows[0].id as number, user_message_id: user.rows[0].id as number, response: answer };
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

export async function saveRegeneration(userId: number, snapshot: ConversationSnapshot, messageId: number, answer: string, signal?: AbortSignal) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const owned = await client.query("SELECT id FROM conversations WHERE id=$1 AND user_id=$2 FOR UPDATE", [snapshot.conversationId, userId]);
    if (!owned.rowCount) throw new HttpError(404, "Conversation not found.");
    const latest = await client.query("SELECT id,content,role FROM messages WHERE conversation_id=$1 ORDER BY id DESC LIMIT 1", [snapshot.conversationId]);
    const original = snapshot.messages.at(-1);
    if (latest.rows[0]?.id !== messageId || latest.rows[0]?.role !== "assistant" || latest.rows[0]?.content !== original?.content) throw new HttpError(409, "The response has changed. Reload before regenerating.");
    signal?.throwIfAborted();
    await client.query("UPDATE messages SET content=$1 WHERE id=$2", [answer, messageId]);
    await client.query("UPDATE conversations SET updated_at=NOW() WHERE id=$1", [snapshot.conversationId]);
    await client.query("COMMIT");
    return { conversation_id: snapshot.conversationId, message_id: messageId, response: answer };
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
