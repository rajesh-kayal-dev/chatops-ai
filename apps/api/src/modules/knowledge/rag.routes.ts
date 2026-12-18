import { Router } from "express";
import multer from "multer";
import { pool } from "../../database/pool.js";
import { AuthedRequest, requireAuth } from "../../middleware/auth.js";

export const ragRouter = Router();
const upload = multer({ limits: { fileSize: 10 * 1024 * 1024 } });
ragRouter.use(requireAuth);

ragRouter.post("/upload", upload.single("file"), async (req: AuthedRequest, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ detail: "File is required" });
    const conversationId = Number(req.body.conversation_id);
    if (!conversationId) return res.status(400).json({ detail: "conversation_id is required" });
    const owned = await pool.query("SELECT id FROM conversations WHERE id=$1 AND user_id=$2", [conversationId, req.user!.id]);
    if (!owned.rowCount) return res.status(404).json({ detail: "Conversation not found" });
    if (!req.file.mimetype.startsWith("text/") && req.file.mimetype !== "application/json") {
      return res.status(501).json({ detail: "This RAG adapter currently supports text and JSON documents" });
    }
    const text = req.file.buffer.toString("utf8").replace(/\s+/g, " ").trim();
    if (!text) return res.status(400).json({ detail: "Document is empty" });
    const words = text.split(" ");
    const chunks: string[] = [];
    for (let index = 0; index < words.length; index += 420) chunks.push(words.slice(index, index + 500).join(" "));
    await Promise.all(chunks.map((content, chunkIndex) =>
      pool.query(
        "INSERT INTO rag_chunks(conversation_id,user_id,filename,chunk_index,content) VALUES($1,$2,$3,$4,$5)",
        [conversationId, req.user!.id, req.file!.originalname, chunkIndex, content],
      ),
    ));
    res.status(201).json({ filename: req.file.originalname, chunks: chunks.length });
  } catch (error) { next(error); }
});

ragRouter.delete("/clear", async (req: AuthedRequest, res, next) => {
  try {
    await pool.query("DELETE FROM rag_chunks WHERE conversation_id=$1 AND user_id=$2", [req.query.conversation_id, req.user!.id]);
    res.status(204).send();
  } catch (error) { next(error); }
});
