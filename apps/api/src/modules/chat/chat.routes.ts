import { Router, type Response } from "express";
import { z } from "zod";
import { ProviderError } from "@chatops/ai-core";
import { env } from "../../config/env.js";
import { pool } from "../../database/pool.js";
import { AuthedRequest, requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { runAgent } from "../agents/agent.service.js";
import { findTool, tools } from "../agents/tools.js";
import { loadSnapshot, saveRegeneration, saveTurn } from "../conversations/conversations.repository.js";
import { fallbackConversationTitle, generateSmartConversationTitle, isPlaceholderConversationTitle, trackConversationTitleJob } from "../conversations/conversation-title.js";

export const chatRouter = Router();
chatRouter.use(requireAuth);
const customModelIdSchema = z.union([
  z.string().uuid(),
  z.string().regex(/^freeai:[a-zA-Z0-9._:/-]+$/).max(160),
]);
const input = z.object({ message: z.string().trim().min(1).max(10_000), conversation_id: z.number().int().positive().optional(), mode: z.enum(["DeepThink", "Quick Answer", "Balanced"]).default("Balanced"), web_tools: z.boolean().default(true), response_language: z.string().trim().max(40).optional(), voice: z.boolean().optional(), custom_model_id: customModelIdSchema.optional() });
const regenerate = z.object({ conversation_id: z.number().int().positive(), message_id: z.number().int().positive(), mode: z.enum(["DeepThink", "Quick Answer", "Balanced"]).default("Balanced"), web_tools: z.boolean().default(true), response_language: z.string().trim().max(40).optional(), custom_model_id: customModelIdSchema.optional() });

function event(res: Response, value: object | string) { if (!res.destroyed) res.write(`data: ${typeof value === "string" ? value : JSON.stringify(value)}\n\n`); }
function failure(error: unknown) {
  return error instanceof HttpError || error instanceof ProviderError ? error.message : "Chat could not be completed. Please try again.";
}
async function replaceConversationTitle(userId: number, id: number, title: string, expected: string) {
  const result = await pool.query("UPDATE conversations SET title=$1 WHERE id=$2 AND user_id=$3 AND title=$4 RETURNING title", [title, id, userId, expected]);
  return result.rowCount ? title : undefined;
}
async function readConversationTitle(userId: number, id: number) {
  const result = await pool.query("SELECT title FROM conversations WHERE id=$1 AND user_id=$2", [id, userId]);
  return result.rows[0]?.title as string | undefined;
}

async function handle(req: AuthedRequest, res: Response, streaming: boolean, regeneration: boolean) {
  const body = regeneration ? regenerate.parse(req.body) : input.parse(req.body);
  const snapshot = await loadSnapshot(req.user!.id, body.conversation_id);
  let message: string;
  let history = snapshot.messages;
  if (regeneration) {
    if (!("message_id" in body) || snapshot.messages.at(-1)?.id !== body.message_id || snapshot.messages.at(-1)?.role !== "assistant" || snapshot.messages.at(-2)?.role !== "user") throw new HttpError(409, "Only the latest assistant response can be regenerated.");
    message = snapshot.messages.at(-2)!.content;
    history = history.slice(0, -2);
  } else message = "message" in body ? body.message : "";
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(180_000)]);
  const close = () => { if (!res.writableEnded) controller.abort(); };
  res.on("close", close);
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  try {
    if (streaming) {
      res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
      res.flushHeaders();
      heartbeat = setInterval(() => { if (!res.destroyed) res.write(": keep-alive\n\n"); }, 15_000);
    }
    const answer = await runAgent({ userId: req.user!.id, conversationId: snapshot.conversationId, message, history, mode: body.mode, webTools: body.web_tools, responseLanguage: body.response_language, voice: "voice" in body ? body.voice : undefined, customModelId: body.custom_model_id, signal }, streaming ? (value) => event(res, value) : undefined);
    signal.throwIfAborted();

    const shouldGenerateTitle = !regeneration && (!snapshot.conversationId || isPlaceholderConversationTitle(snapshot.title));
    const titleQuestion = shouldGenerateTitle ? (snapshot.messages.find((item) => item.role === "user")?.content ?? message) : "";
    const fallbackTitle = shouldGenerateTitle ? fallbackConversationTitle(titleQuestion) : undefined;
    let settledTitle: string | undefined;
    let titleJob: Promise<string> | undefined;
    if (shouldGenerateTitle && fallbackTitle) {
      if (env.geminiApiKey) {
        const fallback = fallbackTitle;
        titleJob = generateSmartConversationTitle(titleQuestion).then((title) => {
          const finalTitle = title || fallback;
          settledTitle = finalTitle;
          return finalTitle;
        }).catch(() => {
          settledTitle = fallback;
          return fallback;
        });
      } else {
        settledTitle = fallbackTitle;
      }
    }

    let result: { conversation_id?: number; message_id: number; response: string; user_message_id?: number; title?: string; title_pending?: boolean };
    if (regeneration && "message_id" in body) {
      result = await saveRegeneration(req.user!.id, snapshot, body.message_id, answer, signal);
    } else {
      const saved = await saveTurn(req.user!.id, snapshot, message, answer, signal, shouldGenerateTitle && fallbackTitle
        ? { title: fallbackTitle, replaceTitle: snapshot.conversationId ? snapshot.title : undefined }
        : undefined);
      const { title_applied: titleApplied, ...rest } = saved;
      let finalTitle = saved.title;
      let titlePending = false;
      if (shouldGenerateTitle && fallbackTitle && titleApplied) {
        if (settledTitle !== undefined) {
          if (settledTitle !== finalTitle) {
            const updated = await replaceConversationTitle(req.user!.id, saved.conversation_id, settledTitle, finalTitle);
            finalTitle = updated ?? (await readConversationTitle(req.user!.id, saved.conversation_id)) ?? finalTitle;
          }
        } else if (titleJob) {
          titlePending = true;
          const conversationId = saved.conversation_id;
          const userId = req.user!.id;
          const initialTitle = finalTitle;
          const job = titleJob
            .then(async (generated) => {
              if (generated && generated !== initialTitle) {
                const updated = await replaceConversationTitle(userId, conversationId, generated, initialTitle);
                if (updated) return updated;
              }
              return (await readConversationTitle(userId, conversationId)) ?? initialTitle;
            })
            .catch(() => initialTitle);
          trackConversationTitleJob(conversationId, job);
        }
      }
      result = { ...rest, title: finalTitle, title_pending: titlePending };
    }

    if (streaming) { event(res, { type: "completed", ...result }); event(res, "[DONE]"); res.end(); }
    else res.json(result);
  } catch (error) {
    if (signal.aborted && res.destroyed) return;
    if (streaming) { event(res, { type: "error", error: failure(error) }); res.end(); }
    else if (error instanceof ProviderError) throw new HttpError(error.status, error.message);
    else throw error;
  } finally { if (heartbeat) clearInterval(heartbeat); res.off("close", close); }
}

chatRouter.post("/send", (req: AuthedRequest, res) => handle(req, res, false, false));
chatRouter.post("/stream", (req: AuthedRequest, res) => handle(req, res, true, false));
chatRouter.post("/regenerate", (req: AuthedRequest, res) => handle(req, res, false, true));
chatRouter.post("/regenerate/stream", (req: AuthedRequest, res) => handle(req, res, true, true));
chatRouter.get("/tools", (_req, res) => res.json(tools.map(({ name, description, schema, writes }) => ({ name, description, parameters: z.toJSONSchema(schema, { io: "input" }), writes }))));
chatRouter.post("/tools/:name/execute", async (req: AuthedRequest, res) => {
  const body = z.object({ args: z.record(z.string(), z.unknown()), confirmed: z.literal(true) }).parse(req.body);
  res.json(await findTool(String(req.params.name)).execute(body.args, { userId: req.user!.id, confirmed: true }));
});
