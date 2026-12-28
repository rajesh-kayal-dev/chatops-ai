import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { pool } from "../../database/pool.js";
import { requireAuth, AuthedRequest } from "../../middleware/auth.js";
import { waitForConversationTitleJob } from "./conversation-title.js";
import {
  parseOrderUpdates,
  reorderRequestSchema,
  saveChatOrderUpdates,
} from "./conversation-order.js";

export const conversationsRouter = Router();
const CONVERSATION_COLUMNS = `id, user_id, title, project_id AS "projectId", created_at, updated_at`;
const conversationsLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 120,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { detail: "Too many conversation requests. Please try again later." },
});
conversationsRouter.use(conversationsLimit);
conversationsRouter.use(requireAuth);
conversationsRouter.param("id", (req, _res, next) => {
  z.coerce.number().int().positive().parse(req.params.id);
  next();
});

conversationsRouter.post("/", async (req: AuthedRequest, res, next) => {
  try {
    const body = z.object({ title: z.string().trim().min(1).max(255).optional() }).parse(req.body);
    const result = await pool.query(
      `INSERT INTO conversations(user_id,title) VALUES($1,$2) RETURNING ${CONVERSATION_COLUMNS}`,
      [req.user!.id, body.title ?? "New Chat"],
    );
    res.status(201).json(result.rows[0]);
  } catch (error) { next(error); }
});

conversationsRouter.get("/", async (req: AuthedRequest, res, next) => {
  try {
    const result = await pool.query(`SELECT ${CONVERSATION_COLUMNS} FROM conversations WHERE user_id=$1 ORDER BY updated_at DESC`, [req.user!.id]);
    res.json(result.rows);
  } catch (error) { next(error); }
});

conversationsRouter.patch("/reorder", async (req: AuthedRequest, res, next) => {
  try {
    const body = reorderRequestSchema.parse(req.body);
    const updates = parseOrderUpdates(body);
    if (!updates.length) {
      return res.status(400).json({ detail: "No chat order provided" });
    }
    const orderByGroup = await saveChatOrderUpdates(req.user!.id, updates);
    res.json({ orderByGroup });
  } catch (error) { next(error); }
});

conversationsRouter.get("/:id/title", async (req: AuthedRequest, res, next) => {
  try {
    const id = Number(req.params.id);
    const owned = await pool.query("SELECT id FROM conversations WHERE id=$1 AND user_id=$2", [id, req.user!.id]);
    if (!owned.rowCount) return res.status(404).json({ detail: "Conversation not found" });
    await waitForConversationTitleJob(id);
    const current = await pool.query("SELECT title FROM conversations WHERE id=$1 AND user_id=$2", [id, req.user!.id]);
    if (!current.rowCount) return res.status(404).json({ detail: "Conversation not found" });
    res.json({ id, title: current.rows[0].title });
  } catch (error) { next(error); }
});

conversationsRouter.get("/:id", async (req: AuthedRequest, res, next) => {
  try {
    const conversation = await pool.query(`SELECT ${CONVERSATION_COLUMNS} FROM conversations WHERE id=$1 AND user_id=$2`, [req.params.id, req.user!.id]);
    if (!conversation.rowCount) return res.status(404).json({ detail: "Conversation not found" });
    const messages = await pool.query(
      `SELECT m.id, m.conversation_id, m.role, m.content, m.kind, m.image_id, m.metadata, m.created_at,
              CASE WHEN i.id IS NOT NULL THEN json_build_object(
                'id', i.id,
                'prompt', i.prompt,
                'provider', i.provider,
                'model', i.model,
                'url', i.url,
                'width', i.width,
                'height', i.height,
                'createdAt', i.created_at
              ) ELSE NULL END AS image
       FROM messages m
       LEFT JOIN images i ON m.image_id = i.id
       WHERE m.conversation_id=$1
       ORDER BY m.created_at ASC, m.id ASC`,
      [req.params.id]
    );
    res.json({ ...conversation.rows[0], messages: messages.rows });
  } catch (error) { next(error); }
});

conversationsRouter.patch("/:id", async (req: AuthedRequest, res, next) => {
  const client = await pool.connect();
  try {
    const body = z.object({
      title: z.string().trim().min(1).max(255).optional(),
      projectId: z.string().uuid().nullable().optional(),
      project_id: z.string().uuid().nullable().optional(),
    }).parse(req.body);
    const hasProjectChange = body.projectId !== undefined || body.project_id !== undefined;
    const requestedProjectId = body.projectId !== undefined ? body.projectId : body.project_id;
    if (body.title === undefined && !hasProjectChange) {
      return res.status(400).json({ detail: "No conversation changes provided" });
    }

    const id = Number(req.params.id);
    await client.query("BEGIN");
    const existing = await client.query(
      `SELECT ${CONVERSATION_COLUMNS} FROM conversations WHERE id=$1 AND user_id=$2 FOR UPDATE`,
      [id, req.user!.id],
    );
    if (!existing.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({ detail: "Conversation not found" });
    }

    const current = existing.rows[0] as { title: string; projectId: string | null };
    const nextTitle = body.title ?? current.title;
    const nextProjectId = hasProjectChange ? requestedProjectId ?? null : current.projectId;

    if (hasProjectChange && nextProjectId !== current.projectId) {
      if (nextProjectId) {
        const ownedProject = await client.query(
          "SELECT id FROM projects WHERE id=$1 AND user_id=$2",
          [nextProjectId, req.user!.id],
        );
        if (!ownedProject.rowCount) {
          await client.query("ROLLBACK");
          return res.status(404).json({ detail: "Project not found" });
        }
      }

      await client.query(
        "UPDATE projects SET chat_ids = array_remove(chat_ids, $1), updated_at=NOW() WHERE user_id=$2 AND $1 = ANY(chat_ids)",
        [id, req.user!.id],
      );
      if (nextProjectId) {
        await client.query(
          "UPDATE projects SET chat_ids = array_append(chat_ids, $1), updated_at=NOW() WHERE id=$2 AND user_id=$3 AND NOT ($1 = ANY(chat_ids))",
          [id, nextProjectId, req.user!.id],
        );
      }
    }

    const result = await client.query(
      `UPDATE conversations SET title=$1, project_id=$2, updated_at=NOW() WHERE id=$3 AND user_id=$4 RETURNING ${CONVERSATION_COLUMNS}`,
      [nextTitle, nextProjectId, id, req.user!.id],
    );
    await client.query("COMMIT");
    res.json(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    next(error);
  } finally {
    client.release();
  }
});

conversationsRouter.delete("/:id", async (req: AuthedRequest, res, next) => {
  try {
    const result = await pool.query("DELETE FROM conversations WHERE id=$1 AND user_id=$2 RETURNING id", [req.params.id, req.user!.id]);
    if (!result.rowCount) return res.status(404).json({ detail: "Conversation not found" });
    res.status(204).send();
  } catch (error) { next(error); }
});
