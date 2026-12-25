import { Router } from "express";
import { z } from "zod";
import { pool } from "../../database/pool.js";
import { requireAuth, AuthedRequest } from "../../middleware/auth.js";
import { waitForConversationTitleJob } from "./conversation-title.js";

export const conversationsRouter = Router();
conversationsRouter.use(requireAuth);
conversationsRouter.param("id", (req, _res, next) => {
  z.coerce.number().int().positive().parse(req.params.id);
  next();
});

conversationsRouter.post("/", async (req: AuthedRequest, res, next) => {
  try {
    const body = z.object({ title: z.string().trim().min(1).max(255).optional() }).parse(req.body);
    const result = await pool.query(
      "INSERT INTO conversations(user_id,title) VALUES($1,$2) RETURNING *",
      [req.user!.id, body.title ?? "New Chat"],
    );
    res.status(201).json(result.rows[0]);
  } catch (error) { next(error); }
});

conversationsRouter.get("/", async (req: AuthedRequest, res, next) => {
  try {
    const result = await pool.query("SELECT * FROM conversations WHERE user_id=$1 ORDER BY updated_at DESC", [req.user!.id]);
    res.json(result.rows);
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
    const conversation = await pool.query("SELECT * FROM conversations WHERE id=$1 AND user_id=$2", [req.params.id, req.user!.id]);
    if (!conversation.rowCount) return res.status(404).json({ detail: "Conversation not found" });
    const messages = await pool.query(`SELECT m.id, m.role, m.content, m.type, m.type AS kind, m.metadata, m.image_id AS "imageId", m.created_at AS "createdAt",
      CASE WHEN i.id IS NULL THEN NULL ELSE json_build_object(
        'id', i.id, 'prompt', i.prompt, 'provider', i.provider, 'model', i.model,
        'url', i.url, 'width', i.width, 'height', i.height, 'createdAt', i.created_at
      ) END AS image FROM messages m LEFT JOIN images i ON i.id=m.image_id
      WHERE m.conversation_id=$1 ORDER BY m.created_at ASC, m.id ASC`, [req.params.id]);
    const documents = await pool.query("SELECT filename,COUNT(*)::int AS chunks FROM rag_chunks WHERE conversation_id=$1 AND user_id=$2 GROUP BY filename ORDER BY filename", [req.params.id, req.user!.id]);
    res.json({ ...conversation.rows[0], messages: messages.rows, documents: documents.rows });
  } catch (error) { next(error); }
});

conversationsRouter.patch("/:id", async (req: AuthedRequest, res, next) => {
  try {
    const body = z.object({ title: z.string().trim().min(1).max(255) }).parse(req.body);
    const result = await pool.query("UPDATE conversations SET title=$1,updated_at=NOW() WHERE id=$2 AND user_id=$3 RETURNING *", [body.title, req.params.id, req.user!.id]);
    if (!result.rowCount) return res.status(404).json({ detail: "Conversation not found" });
    res.json(result.rows[0]);
  } catch (error) { next(error); }
});

conversationsRouter.delete("/:id", async (req: AuthedRequest, res, next) => {
  try {
    const result = await pool.query("DELETE FROM conversations WHERE id=$1 AND user_id=$2 RETURNING id", [req.params.id, req.user!.id]);
    if (!result.rowCount) return res.status(404).json({ detail: "Conversation not found" });
    res.status(204).send();
  } catch (error) { next(error); }
});
