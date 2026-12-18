import { Router } from "express";
import { z } from "zod";
import { env } from "../../config/env.js";
import { pool } from "../../database/pool.js";
import { requireAuth, AuthedRequest } from "../../middleware/auth.js";

export const chatRouter = Router();
chatRouter.use(requireAuth);

async function generateGemini(prompt: string) {
  if (!env.geminiApiKey) throw new Error("GEMINI_API_KEY is not configured");
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.geminiModel)}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }] }),
    },
  );
  if (!response.ok) throw new Error(`Gemini request failed (${response.status})`);
  const data = await response.json() as any;
  return data.candidates?.[0]?.content?.parts?.map((part: any) => part.text ?? "").join("") ?? "";
}

async function toolContext(message: string) {
  const lower = message.toLowerCase();
  if (/search web|look up|latest news|current /.test(lower) && env.tavilyApiKey) {
    const response = await fetch("https://api.tavily.com/search", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: env.tavilyApiKey, query: message, max_results: 5 }),
    });
    if (response.ok) {
      const data = await response.json() as { results?: Array<{ title: string; url: string; content: string }> };
      return `Web search context:\n${(data.results ?? []).map((item) => `${item.title}: ${item.content} (${item.url})`).join("\n")}`;
    }
  }
  if (/movie|film/.test(lower) && env.tmdbToken) {
    const query = encodeURIComponent(message.replace(/(find|search|movie|film|for|me)/gi, " ").trim());
    const response = await fetch(`https://api.themoviedb.org/3/search/movie?query=${query}`, {
      headers: { Authorization: `Bearer ${env.tmdbToken}` },
    });
    if (response.ok) {
      const data = await response.json() as { results?: Array<{ title: string; overview: string; release_date: string }> };
      return `Movie search context:\n${(data.results ?? []).slice(0, 5).map((item) => `${item.title} (${item.release_date}): ${item.overview}`).join("\n")}`;
    }
  }
  return "";
}

async function ragContext(conversationId: number | undefined, message: string) {
  if (!conversationId) return "";
  const terms = message.toLowerCase().split(/\W+/).filter((term) => term.length > 3).slice(0, 5);
  if (!terms.length) return "";
  const result = await pool.query(
    "SELECT content FROM rag_chunks WHERE conversation_id=$1 AND (content ILIKE ANY($2::text[])) ORDER BY id DESC LIMIT 6",
    [conversationId, terms.map((term) => `%${term}%`)],
  );
  return result.rows.length ? `Document context:\n${result.rows.map((row) => row.content).join("\n")}` : "";
}

chatRouter.post("/send", async (req: AuthedRequest, res, next) => {
  try {
    const body = z.object({ message: z.string().min(1), conversation_id: z.number().int().optional() }).parse(req.body);
    let conversationId = body.conversation_id;
    if (!conversationId) {
      const created = await pool.query("INSERT INTO conversations(user_id,title) VALUES($1,$2) RETURNING id", [req.user!.id, body.message.slice(0, 60)]);
      conversationId = created.rows[0].id;
    }
    const owned = await pool.query("SELECT id FROM conversations WHERE id=$1 AND user_id=$2", [conversationId, req.user!.id]);
    if (!owned.rowCount) return res.status(404).json({ detail: "Conversation not found" });
    await pool.query("INSERT INTO messages(conversation_id,role,content) VALUES($1,'user',$2)", [conversationId, body.message]);
    const [tools, documents] = await Promise.all([toolContext(body.message), ragContext(conversationId, body.message)]);
    const prompt = [tools, documents, `User: ${body.message}`].filter(Boolean).join("\n\n");
    const answer = await generateGemini(prompt);
    await pool.query("INSERT INTO messages(conversation_id,role,content) VALUES($1,'assistant',$2)", [conversationId, answer]);
    await pool.query("UPDATE conversations SET updated_at=NOW() WHERE id=$1", [conversationId]);
    res.json({ conversation_id: conversationId, response: answer });
  } catch (error) { next(error); }
});

chatRouter.post("/stream", async (req: AuthedRequest, res, next) => {
  try {
    const body = z.object({ message: z.string().min(1), conversation_id: z.number().int().optional() }).parse(req.body);
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    let conversationId = body.conversation_id;
    if (!conversationId) {
      const created = await pool.query("INSERT INTO conversations(user_id,title) VALUES($1,$2) RETURNING id", [req.user!.id, body.message.slice(0, 60)]);
      conversationId = created.rows[0].id;
    }
    const owned = await pool.query("SELECT id FROM conversations WHERE id=$1 AND user_id=$2", [conversationId, req.user!.id]);
    if (!owned.rowCount) { res.write(`data: ${JSON.stringify({ error: "Conversation not found" })}\n\n`); return res.end(); }
    await pool.query("INSERT INTO messages(conversation_id,role,content) VALUES($1,'user',$2)", [conversationId, body.message]);
    const [tools, documents] = await Promise.all([toolContext(body.message), ragContext(conversationId, body.message)]);
    const prompt = [tools, documents, `User: ${body.message}`].filter(Boolean).join("\n\n");
    const answer = await generateGemini(prompt);
    await pool.query("INSERT INTO messages(conversation_id,role,content) VALUES($1,'assistant',$2)", [conversationId, answer]);
    await pool.query("UPDATE conversations SET updated_at=NOW() WHERE id=$1", [conversationId]);
    res.write(`data: ${JSON.stringify({ conversation_id: conversationId, delta: answer })}\n\n`);
    res.write("data: [DONE]\n\n");
    res.end();
  } catch (error) {
    if (!res.headersSent) next(error);
    else res.end();
  }
});
