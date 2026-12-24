import { Router } from "express";
import { z } from "zod";
import { pool } from "../../database/pool.js";
import { requireAuth, AuthedRequest } from "../../middleware/auth.js";
import { generateConversationTitle } from "./conversations.repository.js";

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
    const rows = result.rows.map((row) => {
      const current = String(row.title ?? "").trim();
      if (/^(hi|hii+|hello|hey|heyy+|yo|sup|hola|namaste|bye|thanks|thank you)$/i.test(current)) {
        const smart = generateConversationTitle(current);
        void pool.query("UPDATE conversations SET title=$1 WHERE id=$2", [smart, row.id]).catch(() => undefined);
        return { ...row, title: smart };
      }
      return row;
    });
    res.json(rows);
  } catch (error) { next(error); }
});

conversationsRouter.get("/:id", async (req: AuthedRequest, res, next) => {
  try {
    const conversation = await pool.query("SELECT * FROM conversations WHERE id=$1 AND user_id=$2", [req.params.id, req.user!.id]);
    if (!conversation.rowCount) return res.status(404).json({ detail: "Conversation not found" });
    const messages = await pool.query("SELECT * FROM messages WHERE conversation_id=$1 ORDER BY id ASC", [req.params.id]);
    res.json({ ...conversation.rows[0], messages: messages.rows });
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
