import { pool } from "../../database/pool.js";
import { HttpError } from "../../middleware/errors.js";
import { fallbackConversationTitle } from "./conversation-title.js";

export interface StoredMessage { id: number; role: "user" | "assistant"; content: string; type?: string; metadata?: Record<string, unknown> | null; }
export interface ConversationSnapshot { conversationId?: number; title?: string; latestId: number; messages: StoredMessage[]; }
export interface SaveTurnOptions { title?: string; replaceTitle?: string; imageId?: string; kind?: "error"; metadata?: Record<string, unknown>; }
export interface SaveTurnResult {
  conversation_id: number;
  message_id: number;
  user_message_id: number;
  response: string;
  title: string;
  title_applied: boolean;
}

export async function prepareConversation(userId: number, snapshot: ConversationSnapshot, prompt: string): Promise<ConversationSnapshot> {
  if (snapshot.latestId) return snapshot;
  const title = fallbackConversationTitle(prompt);
  const result = snapshot.conversationId
    ? await pool.query<{ id: number; title: string }>("UPDATE conversations SET title=$1,updated_at=NOW() WHERE id=$2 AND user_id=$3 RETURNING id,title", [title, snapshot.conversationId, userId])
    : await pool.query<{ id: number; title: string }>("INSERT INTO conversations(user_id,title) VALUES($1,$2) RETURNING id,title", [userId, title]);
  if (!result.rowCount) throw new HttpError(404, "Conversation not found.");
  return { ...snapshot, conversationId: result.rows[0].id, title: result.rows[0].title };
}

export async function loadSnapshot(userId: number, conversationId?: number): Promise<ConversationSnapshot> {
  if (!conversationId) return { latestId: 0, messages: [] };
  const owned = await pool.query<{ id: number; title: string }>("SELECT id,title FROM conversations WHERE id=$1 AND user_id=$2", [conversationId, userId]);
  if (!owned.rowCount) throw new HttpError(404, "Conversation not found.");
  const result = await pool.query<StoredMessage>("SELECT id,role,content,type,metadata FROM messages WHERE conversation_id=$1 ORDER BY id DESC LIMIT 20", [conversationId]);
  return { conversationId, title: owned.rows[0].title, latestId: result.rows[0]?.id ?? 0, messages: result.rows.reverse() };
}

export async function saveTurn(userId: number, snapshot: ConversationSnapshot, question: string, answer: string, signal?: AbortSignal, options: SaveTurnOptions = {}): Promise<SaveTurnResult> {
  if (!answer.trim()) throw new HttpError(502, "The model returned an empty answer.");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let conversationId = snapshot.conversationId;
    let title = options.title ?? snapshot.title ?? fallbackConversationTitle(question);
    let titleApplied = false;
    if (conversationId) {
      const owned = await client.query<{ id: number; title: string }>("SELECT id,title FROM conversations WHERE id=$1 AND user_id=$2 FOR UPDATE", [conversationId, userId]);
      if (!owned.rowCount) throw new HttpError(404, "Conversation not found.");
      const latest = await client.query("SELECT id FROM messages WHERE conversation_id=$1 ORDER BY id DESC LIMIT 1", [conversationId]);
      if ((latest.rows[0]?.id ?? 0) !== snapshot.latestId) throw new HttpError(409, "The conversation changed while generating. Reload before trying again.");
      title = owned.rows[0].title;
      if (options.title && options.replaceTitle !== undefined) {
        const updated = await client.query("UPDATE conversations SET title=$1 WHERE id=$2 AND title=$3", [options.title, conversationId, options.replaceTitle]);
        if (updated.rowCount) { title = options.title; titleApplied = true; }
      }
    } else {
      const initialTitle = options.title ?? fallbackConversationTitle(question);
      const created = await client.query<{ id: number; title: string }>("INSERT INTO conversations(user_id,title) VALUES($1,$2) RETURNING id,title", [userId, initialTitle]);
      conversationId = created.rows[0].id;
      title = created.rows[0].title;
      titleApplied = true;
    }
    signal?.throwIfAborted();
    const user = await client.query("INSERT INTO messages(conversation_id,role,content) VALUES($1,'user',$2) RETURNING id", [conversationId, question]);
    const assistant = await client.query("INSERT INTO messages(conversation_id,role,content,image_id,type,metadata) VALUES($1,'assistant',$2,$3,$4,$5) RETURNING id", [conversationId, answer, options.imageId ?? null, options.kind ?? (options.imageId ? "image" : "text"), options.metadata ?? null]);
    await client.query("UPDATE conversations SET updated_at=NOW() WHERE id=$1", [conversationId]);
    signal?.throwIfAborted();
    await client.query("COMMIT");
    return { conversation_id: conversationId, message_id: assistant.rows[0].id as number, user_message_id: user.rows[0].id as number, response: answer, title, title_applied: titleApplied };
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

export async function validateImageRetry(snapshot: ConversationSnapshot, messageId: number, prompt: string): Promise<void> {
  if (!snapshot.conversationId) throw new HttpError(409, "This image response cannot be retried.");
  const result = await pool.query(`SELECT m.id FROM messages m
    JOIN LATERAL (SELECT role,content FROM messages WHERE conversation_id=m.conversation_id AND id<m.id ORDER BY id DESC LIMIT 1) previous ON true
    WHERE m.id=$1 AND m.conversation_id=$2 AND m.role='assistant' AND m.type='error'
      AND m.metadata ? 'imageError' AND previous.role='user' AND previous.content=$3`, [messageId, snapshot.conversationId, prompt]);
  if (!result.rowCount) {
    throw new HttpError(409, "This image response cannot be retried.");
  }
}

export async function replaceImageError(userId: number, snapshot: ConversationSnapshot, messageId: number, content: string, options: SaveTurnOptions) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const owned = await client.query("SELECT id,title FROM conversations WHERE id=$1 AND user_id=$2 FOR UPDATE", [snapshot.conversationId, userId]);
    const latest = await client.query("SELECT id FROM messages WHERE conversation_id=$1 ORDER BY id DESC LIMIT 1", [snapshot.conversationId]);
    if (!owned.rowCount || latest.rows[0]?.id !== snapshot.latestId) throw new HttpError(409, "The conversation changed. Reload before retrying.");
    const updated = await client.query("UPDATE messages SET content=$1,image_id=$2,type=$3,metadata=$4 WHERE id=$5 AND conversation_id=$6 AND type='error' RETURNING id",
      [content, options.imageId ?? null, options.kind ?? "image", options.metadata ?? null, messageId, snapshot.conversationId]);
    if (!updated.rowCount) throw new HttpError(409, "This image response cannot be retried.");
    await client.query("UPDATE conversations SET updated_at=NOW() WHERE id=$1", [snapshot.conversationId]);
    await client.query("COMMIT");
    return { conversation_id: snapshot.conversationId, message_id: messageId, user_message_id: undefined, title: owned.rows[0].title as string };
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
