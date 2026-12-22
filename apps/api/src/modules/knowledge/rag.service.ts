import { createHash } from "node:crypto";
import { extname } from "node:path";
import { PDFParse } from "pdf-parse";
import { generate, geminiRequest } from "@chatops/ai-core";
import { env } from "../../config/env.js";
import { pool } from "../../database/pool.js";
import { HttpError } from "../../middleware/errors.js";

const embeddingConfig = () => ({ apiKey: env.geminiApiKey, model: env.embeddingModel });
let vectorsAvailable: Promise<boolean> | undefined;
function hasVectors() {
  return vectorsAvailable ??= pool.query("SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='rag_chunks' AND column_name='embedding_vector'").then((result) => Boolean(result.rowCount));
}
export function chunkText(text: string): string[] {
  const words = text.trim().split(/\s+/u).filter(Boolean);
  const chunks: string[] = [];
  for (let start = 0; start < words.length; start += 420) {
    chunks.push(words.slice(start, start + 500).join(" "));
    if (start + 500 >= words.length) break;
  }
  return chunks;
}
export async function extractDocument(filename: string, bytes: Uint8Array, signal?: AbortSignal) {
  const extension = extname(filename).toLowerCase();
  if (extension === ".pdf") {
    const parser = new PDFParse({ data: new Uint8Array(bytes) });
    try {
      const result = await parser.getText();
      if (result.total > 200) throw new HttpError(413, "PDFs are limited to 200 pages.");
      let text = result.pages.filter((item) => item.text.trim()).map((item) => `[Page ${item.num}]\n${item.text}`).join("\n\n");
      let ocr = false;
      if (result.pages.some((item) => !item.text.trim())) {
        const content = await generate({ apiKey: env.geminiApiKey, model: env.geminiModel }, {
          contents: [{ role: "user", parts: [{ inlineData: { mimeType: "application/pdf", data: Buffer.from(bytes).toString("base64") } }, { text: "Extract readable text, headings, tables, numbers and dates verbatim from all pages. Prefix each with [Page N]. Do not summarize or invent text." }] }], generationConfig: { temperature: 0 }, signal,
        });
        const extracted = content.parts.map((part) => part.text ?? "").join("").trim();
        if (extracted) { text = extracted; ocr = true; }
      }
      return { text, total_pages: result.total, ocr_used: ocr };
    } catch (error) { if (error instanceof HttpError) throw error; throw new HttpError(400, "The PDF could not be read. Check that it is valid and not password-protected."); }
    finally { await parser.destroy(); }
  }
  if (![".txt", ".csv", ".md", ".json", ".log"].includes(extension)) throw new HttpError(415, "Upload a PDF, TXT, CSV, MD, JSON or LOG file.");
  let text: string;
  try { text = new TextDecoder("utf8", { fatal: true }).decode(bytes); }
  catch { throw new HttpError(400, "Text documents must use UTF-8 encoding."); }
  if (extension === ".json") {
    try { text = JSON.stringify(JSON.parse(text), null, 2); }
    catch { throw new HttpError(400, "The JSON document is invalid."); }
  }
  return { text, total_pages: 1, ocr_used: false };
}

async function embed(texts: string[], query: boolean, signal?: AbortSignal): Promise<(number[] | null)[]> {
  if (!env.geminiApiKey) return texts.map(() => null);
  try {
    const response = await geminiRequest(embeddingConfig(), "batchEmbedContents", { requests: texts.map((text) => ({ model: `models/${env.embeddingModel}`, content: { parts: [{ text }] }, taskType: query ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT", outputDimensionality: 768 })) }, signal);
    const data = await response.json() as { embeddings?: { values?: number[] }[] };
    return texts.map((_, index) => { const values = data.embeddings?.[index]?.values; return values?.length === 768 && values.every(Number.isFinite) ? values : null; });
  } catch (error) { if (signal?.aborted) throw error; return texts.map(() => null); }
}

export async function storeDocument(userId: number, conversationId: number, filename: string, bytes: Uint8Array, signal?: AbortSignal) {
  const owned = await pool.query("SELECT id FROM conversations WHERE id=$1 AND user_id=$2", [conversationId, userId]);
  if (!owned.rowCount) throw new HttpError(404, "Conversation not found.");
  const hash = createHash("sha256").update(bytes).digest("hex");
  const duplicate = await pool.query("SELECT COUNT(*)::int AS count FROM rag_chunks WHERE user_id=$1 AND conversation_id=$2 AND filename=$3 AND file_hash=$4", [userId, conversationId, filename, hash]);
  if (duplicate.rows[0].count > 0) return { status: "already_indexed", filename, chunks: duplicate.rows[0].count };
  const extracted = await extractDocument(filename, bytes, signal);
  if (!extracted.text.trim()) throw new HttpError(400, "No readable text was found in this document.");
  if (extracted.text.length > 500_000) throw new HttpError(413, "Extracted text exceeds 500,000 characters.");
  const chunks = chunkText(extracted.text);
  const embeddings: (number[] | null)[] = [];
  for (let index = 0; index < chunks.length; index += 20) embeddings.push(...await embed(chunks.slice(index, index + 20), false, signal));
  const vector = await hasVectors();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const lock = await client.query("SELECT id FROM conversations WHERE id=$1 AND user_id=$2 FOR UPDATE", [conversationId, userId]);
    if (!lock.rowCount) throw new HttpError(404, "Conversation not found.");
    const existing = await client.query("SELECT COUNT(*)::int AS count FROM rag_chunks WHERE user_id=$1 AND conversation_id=$2 AND filename=$3 AND file_hash=$4", [userId, conversationId, filename, hash]);
    if (existing.rows[0].count > 0) { await client.query("COMMIT"); return { status: "already_indexed", filename, chunks: existing.rows[0].count }; }
    await client.query("DELETE FROM rag_chunks WHERE user_id=$1 AND conversation_id=$2 AND filename=$3", [userId, conversationId, filename]);
    for (const [index, content] of chunks.entries()) {
      signal?.throwIfAborted();
      const encoded = embeddings[index] ? JSON.stringify(embeddings[index]) : null;
      await client.query(`INSERT INTO rag_chunks(user_id,conversation_id,filename,chunk_index,content,file_hash,embedding${vector ? ",embedding_vector" : ""}) VALUES($1,$2,$3,$4,$5,$6,$7${vector ? ",$8::vector" : ""})`, [userId, conversationId, filename, index, content, hash, encoded, ...(vector ? [encoded] : [])]);
    }
    await client.query("COMMIT");
    return { status: "indexed", filename, chunks: chunks.length, chunks_stored: chunks.length, ...extracted, text: undefined, embedding_status: embeddings.every(Boolean) ? "semantic" : "keyword_fallback", vector_indexed: vector && embeddings.every(Boolean) };
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

interface Chunk { filename: string; chunk_index: number; content: string; embedding: string | null; }
export function cosine(a: number[], b: number[]) {
  if (a.length !== b.length || !a.length) return 0;
  let dot = 0, normA = 0, normB = 0;
  for (let index = 0; index < a.length; index++) { dot += a[index] * b[index]; normA += a[index] ** 2; normB += b[index] ** 2; }
  return normA && normB ? dot / Math.sqrt(normA * normB) : 0;
}
export async function retrieveContext(userId: number, conversationId: number, question: string, signal?: AbortSignal): Promise<string> {
  const result = await pool.query<Chunk>("SELECT filename,chunk_index,content,embedding FROM rag_chunks WHERE user_id=$1 AND conversation_id=$2 ORDER BY filename,chunk_index LIMIT 1000", [userId, conversationId]);
  if (!result.rows.length) return "";
  let selected: Chunk[];
  if (/summary|summarize|overview|entire|whole document/i.test(question)) {
    const step = Math.max(1, Math.floor(result.rows.length / 12));
    selected = result.rows.filter((_, index) => index % step === 0).slice(0, 12);
  } else {
    const [query] = await embed([question], true, signal);
    let candidates = result.rows;
    if (query && await hasVectors()) {
      const nearest = await pool.query<Chunk>("SELECT filename,chunk_index,content,embedding FROM rag_chunks WHERE user_id=$1 AND conversation_id=$2 AND embedding_vector IS NOT NULL ORDER BY embedding_vector <=> $3::vector LIMIT 12", [userId, conversationId, JSON.stringify(query)]);
      candidates = [...nearest.rows, ...result.rows.filter((row) => !row.embedding)];
      if (!candidates.length) candidates = result.rows;
    }
    const terms = question.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [];
    selected = candidates.map((row) => {
      let similarity = 0;
      try { if (query && row.embedding) similarity = cosine(query, JSON.parse(row.embedding) as number[]); } catch { /* Legacy malformed embeddings fall back to keywords. */ }
      const keywords = terms.reduce((sum, term) => sum + (row.content.toLowerCase().includes(term) ? 1 : 0), 0);
      return { row, score: similarity * 10 + Math.min(keywords, 10) * .35 };
    }).sort((a, b) => b.score - a.score).slice(0, 6).map(({ row }) => row);
  }
  return selected.map((row) => `[${row.filename}, chunk ${row.chunk_index + 1}]\n${row.content}`).join("\n\n---\n\n").slice(0, 24_000);
}
