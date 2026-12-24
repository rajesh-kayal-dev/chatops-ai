import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { pool } from "../../database/pool.js";
import { AuthedRequest, requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { storeDocument } from "./rag.service.js";

export const ragRouter = Router();
const upload = multer({ limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
const id = z.coerce.number().int().positive();
ragRouter.use(requireAuth);
ragRouter.post("/upload", upload.single("file"), async (req: AuthedRequest, res) => {
  if (!req.file) throw new HttpError(400, "A file is required.");
  const filename = Array.from(req.file.originalname, (character) => {
    const code = character.charCodeAt(0);
    return character === "\\" || character === "/" || code < 32 ? "_" : character;
  }).join("").slice(0, 255);
  const result = await storeDocument(req.user!.id, id.parse(req.body.conversation_id), filename, req.file.buffer);
  res.status(201).json(result);
});
ragRouter.get("/documents", async (req: AuthedRequest, res) => {
  const conversationId = id.parse(req.query.conversation_id);
  const owned = await pool.query("SELECT id FROM conversations WHERE id=$1 AND user_id=$2", [conversationId, req.user!.id]);
  if (!owned.rowCount) throw new HttpError(404, "Conversation not found.");
  const result = await pool.query("SELECT filename,COUNT(*)::int AS chunks FROM rag_chunks WHERE conversation_id=$1 AND user_id=$2 GROUP BY filename ORDER BY filename", [conversationId, req.user!.id]);
  res.json(result.rows);
});
ragRouter.delete("/clear", async (req: AuthedRequest, res) => {
  const conversationId = id.parse(req.query.conversation_id);
  const filename = z.string().max(255).optional().parse(req.query.filename);
  await pool.query("DELETE FROM rag_chunks WHERE conversation_id=$1 AND user_id=$2 AND ($3::text IS NULL OR filename=$3)", [conversationId, req.user!.id, filename ?? null]);
  res.status(204).end();
});
