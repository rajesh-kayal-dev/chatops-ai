import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { pool } from "../../database/pool.js";
import { requireAuth, AuthedRequest } from "../../middleware/auth.js";
import {
  encryptApiKey,
  getServerFreeAiModels,
  maskApiKey,
  verifyAndListModels,
} from "./custom-models.service.js";
import {
  getChatOrder,
  parseOrderUpdates,
  reorderRequestSchema,
  saveChatOrderUpdates,
} from "../conversations/conversation-order.js";

export const workspaceRouter = Router();
const workspaceLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { detail: "Too many workspace requests. Try again later." },
});
workspaceRouter.use(workspaceLimit);

workspaceRouter.get("/freeai-models", async (_req, res, next) => {
  try {
    res.json(await getServerFreeAiModels());
  } catch (error) { next(error); }
});

workspaceRouter.use(requireAuth);

/* Pinned conversations */
workspaceRouter.get("/pins", async (req: AuthedRequest, res, next) => {
  try {
    const result = await pool.query(
      "SELECT conversation_id FROM pinned_conversations WHERE user_id=$1 ORDER BY created_at DESC",
      [req.user!.id],
    );
    res.json(result.rows.map((row) => row.conversation_id));
  } catch (error) { next(error); }
});

workspaceRouter.post("/pins/:conversationId", async (req: AuthedRequest, res, next) => {
  try {
    const conversationId = z.coerce.number().int().positive().parse(req.params.conversationId);
    await pool.query(
      "INSERT INTO pinned_conversations(user_id, conversation_id) VALUES($1, $2) ON CONFLICT DO NOTHING",
      [req.user!.id, conversationId],
    );
    res.status(204).send();
  } catch (error) { next(error); }
});

workspaceRouter.delete("/pins/:conversationId", async (req: AuthedRequest, res, next) => {
  try {
    const conversationId = z.coerce.number().int().positive().parse(req.params.conversationId);
    await pool.query(
      "DELETE FROM pinned_conversations WHERE user_id=$1 AND conversation_id=$2",
      [req.user!.id, conversationId],
    );
    res.status(204).send();
  } catch (error) { next(error); }
});

/* Projects */
const projectSchema = z.object({
  name: z.string().trim().min(1).max(80),
  iconId: z.string().trim().min(1).max(40).default("folder"),
  color: z.string().trim().min(1).max(20).default("#82817b"),
  memory: z.enum(["default", "isolated", "shared", "none"]).default("default"),
  chat_ids: z.array(z.number().int().positive()).default([]),
});

workspaceRouter.get("/projects", async (req: AuthedRequest, res, next) => {
  try {
    const result = await pool.query(
      "SELECT id, name, icon_id AS \"iconId\", color, memory, chat_ids FROM projects WHERE user_id=$1 ORDER BY created_at ASC",
      [req.user!.id],
    );
    res.json(result.rows);
  } catch (error) { next(error); }
});

workspaceRouter.post("/projects", async (req: AuthedRequest, res, next) => {
  try {
    const body = projectSchema.parse(req.body);
    const id = randomUUID();
    const result = await pool.query(
      "INSERT INTO projects(id, user_id, name, icon_id, color, memory, chat_ids) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id, name, icon_id AS \"iconId\", color, memory, chat_ids",
      [id, req.user!.id, body.name, body.iconId, body.color, body.memory, body.chat_ids],
    );
    res.status(201).json(result.rows[0]);
  } catch (error) { next(error); }
});

workspaceRouter.patch("/projects/:id", async (req: AuthedRequest, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const body = projectSchema.partial().parse(req.body);
    const existing = await pool.query(
      "SELECT id, name, icon_id, color, memory, chat_ids FROM projects WHERE id=$1 AND user_id=$2",
      [id, req.user!.id],
    );
    if (!existing.rowCount) return res.status(404).json({ detail: "Project not found" });
    const row = existing.rows[0];
    const result = await pool.query(
      "UPDATE projects SET name=$1, icon_id=$2, color=$3, memory=$4, chat_ids=$5, updated_at=NOW() WHERE id=$6 AND user_id=$7 RETURNING id, name, icon_id AS \"iconId\", color, memory, chat_ids",
      [
        body.name ?? row.name,
        body.iconId ?? row.icon_id,
        body.color ?? row.color,
        body.memory ?? row.memory,
        body.chat_ids ?? row.chat_ids,
        id,
        req.user!.id,
      ],
    );
    res.json(result.rows[0]);
  } catch (error) { next(error); }
});

workspaceRouter.delete("/projects/:id", async (req: AuthedRequest, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const result = await pool.query("DELETE FROM projects WHERE id=$1 AND user_id=$2 RETURNING id", [id, req.user!.id]);
    if (!result.rowCount) return res.status(404).json({ detail: "Project not found" });
    res.status(204).send();
  } catch (error) { next(error); }
});

/* Per-group chat ordering */
workspaceRouter.get("/chat-order", async (req: AuthedRequest, res, next) => {
  try {
    res.json(await getChatOrder(req.user!.id));
  } catch (error) { next(error); }
});

workspaceRouter.patch("/chat-order", async (req: AuthedRequest, res, next) => {
  try {
    const body = reorderRequestSchema.parse(req.body);
    const updates = parseOrderUpdates(body);
    if (!updates.length) {
      return res.status(400).json({ detail: "No chat order provided" });
    }
    res.json({ orderByGroup: await saveChatOrderUpdates(req.user!.id, updates) });
  } catch (error) { next(error); }
});

/* API Keys */
workspaceRouter.get("/api-keys", async (req: AuthedRequest, res, next) => {
  try {
    const result = await pool.query(
      "SELECT id, name, key_prefix, expires_at, created_at, last_used_at FROM api_keys WHERE user_id=$1 ORDER BY created_at DESC",
      [req.user!.id],
    );
    res.json(result.rows);
  } catch (error) { next(error); }
});

workspaceRouter.post("/api-keys", async (req: AuthedRequest, res, next) => {
  try {
    const body = z.object({
      name: z.string().trim().min(1).max(80),
      expires_in_days: z.number().int().positive().max(3650).nullable().optional(),
    }).parse(req.body);
    const id = randomUUID();
    const rawKey = `co_live_${randomBytes(24).toString("hex")}`;
    const keyPrefix = `${rawKey.slice(0, 15)}…${rawKey.slice(-4)}`;
    const keyHash = createHash("sha256").update(rawKey).digest("hex");
    const expiresAt = body.expires_in_days
      ? new Date(Date.now() + body.expires_in_days * 86_400_000).toISOString()
      : null;
    const result = await pool.query(
      "INSERT INTO api_keys(id, user_id, name, key_prefix, key_hash, expires_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING id, name, key_prefix, expires_at, created_at, last_used_at",
      [id, req.user!.id, body.name, keyPrefix, keyHash, expiresAt],
    );
    res.status(201).json({ ...result.rows[0], plaintext_key: rawKey });
  } catch (error) { next(error); }
});

workspaceRouter.post("/api-keys/:id/regenerate", async (req: AuthedRequest, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const rawKey = `co_live_${randomBytes(24).toString("hex")}`;
    const keyPrefix = `${rawKey.slice(0, 15)}…${rawKey.slice(-4)}`;
    const keyHash = createHash("sha256").update(rawKey).digest("hex");
    const result = await pool.query(
      "UPDATE api_keys SET key_prefix=$1, key_hash=$2, last_used_at=NULL WHERE id=$3 AND user_id=$4 RETURNING id, name, key_prefix, expires_at, created_at, last_used_at",
      [keyPrefix, keyHash, id, req.user!.id],
    );
    if (!result.rowCount) return res.status(404).json({ detail: "API key not found" });
    res.json({ ...result.rows[0], plaintext_key: rawKey });
  } catch (error) { next(error); }
});

workspaceRouter.delete("/api-keys/:id", async (req: AuthedRequest, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const result = await pool.query("DELETE FROM api_keys WHERE id=$1 AND user_id=$2 RETURNING id", [id, req.user!.id]);
    if (!result.rowCount) return res.status(404).json({ detail: "API key not found" });
    res.status(204).send();
  } catch (error) { next(error); }
});

/* User Preferences */
workspaceRouter.get("/preferences", async (req: AuthedRequest, res, next) => {
  try {
    const result = await pool.query(
      "SELECT newsletter, notify_replies, notify_digest, theme FROM user_preferences WHERE user_id=$1",
      [req.user!.id],
    );
    res.json(result.rows[0] ?? { newsletter: false, notify_replies: true, notify_digest: false, theme: "dark" });
  } catch (error) { next(error); }
});

workspaceRouter.patch("/preferences", async (req: AuthedRequest, res, next) => {
  try {
    const body = z.object({
      newsletter: z.boolean().optional(),
      notify_replies: z.boolean().optional(),
      notify_digest: z.boolean().optional(),
      theme: z.enum(["dark", "light", "system"]).optional(),
    }).parse(req.body);
    const current = await pool.query(
      "SELECT newsletter, notify_replies, notify_digest, theme FROM user_preferences WHERE user_id=$1",
      [req.user!.id],
    );
    const cur = current.rows[0] ?? { newsletter: false, notify_replies: true, notify_digest: false, theme: "dark" };
    const result = await pool.query(
      "INSERT INTO user_preferences(user_id, newsletter, notify_replies, notify_digest, theme, updated_at) VALUES($1,$2,$3,$4,$5,NOW()) ON CONFLICT(user_id) DO UPDATE SET newsletter=EXCLUDED.newsletter, notify_replies=EXCLUDED.notify_replies, notify_digest=EXCLUDED.notify_digest, theme=EXCLUDED.theme, updated_at=NOW() RETURNING newsletter, notify_replies, notify_digest, theme",
      [
        req.user!.id,
        body.newsletter ?? cur.newsletter,
        body.notify_replies ?? cur.notify_replies,
        body.notify_digest ?? cur.notify_digest,
        body.theme ?? cur.theme,
      ],
    );
    res.json(result.rows[0]);
  } catch (error) { next(error); }
});

/* Inbox */
workspaceRouter.get("/inbox", async (req: AuthedRequest, res, next) => {
  try {
    const result = await pool.query(
      "SELECT id, title, body, is_read, created_at FROM inbox_items WHERE user_id=$1 ORDER BY created_at DESC",
      [req.user!.id],
    );
    res.json(result.rows);
  } catch (error) { next(error); }
});

workspaceRouter.patch("/inbox/:id/read", async (req: AuthedRequest, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    await pool.query("UPDATE inbox_items SET is_read=TRUE WHERE id=$1 AND user_id=$2", [id, req.user!.id]);
    res.status(204).send();
  } catch (error) { next(error); }
});

function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return value.slice(0, end);
}

/* Custom BYOK Models */
const providerSchema = z.enum(["gemini", "openai", "anthropic", "freeai"]);
const baseUrlSchema = z
  .string()
  .trim()
  .url()
  .max(512)
  .refine((value) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:";
    } catch {
      return false;
    }
  }, "Base URL must use https.");

workspaceRouter.get("/custom-models", async (req: AuthedRequest, res, next) => {
  try {
    const result = await pool.query(
      "SELECT id, provider, model_id, display_name, base_url, key_hint, created_at FROM user_custom_models WHERE user_id=$1 ORDER BY created_at DESC",
      [req.user!.id],
    );
    res.json(result.rows);
  } catch (error) { next(error); }
});

workspaceRouter.post("/custom-models/verify", async (req: AuthedRequest, res, next) => {
  try {
    const body = z.object({
      provider: providerSchema,
      apiKey: z.string().trim().min(6).max(512),
      baseUrl: baseUrlSchema.optional(),
    }).parse(req.body);
    const models = await verifyAndListModels(body.provider, body.apiKey, body.baseUrl);
    res.json({ valid: true, models });
  } catch (error) { next(error); }
});

workspaceRouter.post("/custom-models", async (req: AuthedRequest, res, next) => {
  try {
    const body = z.object({
      provider: providerSchema,
      apiKey: z.string().trim().min(6).max(512),
      modelId: z.string().trim().min(1).max(120),
      displayName: z.string().trim().min(1).max(120),
      baseUrl: baseUrlSchema.optional(),
    }).parse(req.body);
    const id = randomUUID();
    const encrypted = encryptApiKey(body.apiKey);
    const keyHint = maskApiKey(body.apiKey);
    const resolvedBaseUrl =
      body.provider === "freeai"
        ? stripTrailingSlashes(body.baseUrl ?? "https://www.freeai.com/api/v1")
        : body.baseUrl
          ? stripTrailingSlashes(body.baseUrl)
          : null;
    const result = await pool.query(
      `INSERT INTO user_custom_models(id, user_id, provider, model_id, display_name, base_url, api_key_enc, key_hint)
       VALUES($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (user_id, provider, model_id)
       DO UPDATE SET display_name=EXCLUDED.display_name, base_url=EXCLUDED.base_url, api_key_enc=EXCLUDED.api_key_enc, key_hint=EXCLUDED.key_hint
       RETURNING id, provider, model_id, display_name, base_url, key_hint, created_at`,
      [id, req.user!.id, body.provider, body.modelId, body.displayName, resolvedBaseUrl, encrypted, keyHint],
    );
    res.status(201).json(result.rows[0]);
  } catch (error) { next(error); }
});

workspaceRouter.delete("/custom-models/:id", async (req: AuthedRequest, res, next) => {
  try {
    const id = z.string().uuid().parse(req.params.id);
    const result = await pool.query(
      "DELETE FROM user_custom_models WHERE id=$1 AND user_id=$2 RETURNING id",
      [id, req.user!.id],
    );
    if (!result.rowCount) return res.status(404).json({ detail: "Custom model not found" });
    res.status(204).send();
  } catch (error) { next(error); }
});

/* Message Feedback (Like / Dislike) */
workspaceRouter.post("/messages/:messageId/feedback", async (req: AuthedRequest, res, next) => {
  try {
    const messageId = z.coerce.number().int().positive().parse(req.params.messageId);
    const body = z.object({ rating: z.enum(["up", "down"]).nullable() }).parse(req.body);
    if (!body.rating) {
      await pool.query(
        "DELETE FROM message_feedback WHERE user_id=$1 AND message_id=$2",
        [req.user!.id, messageId],
      );
      return res.status(204).send();
    }
    await pool.query(
      `INSERT INTO message_feedback(user_id, message_id, rating, updated_at)
       VALUES($1, $2, $3, NOW())
       ON CONFLICT (user_id, message_id)
       DO UPDATE SET rating=EXCLUDED.rating, updated_at=NOW()`,
      [req.user!.id, messageId, body.rating],
    );
    res.json({ message_id: messageId, rating: body.rating });
  } catch (error) { next(error); }
});
