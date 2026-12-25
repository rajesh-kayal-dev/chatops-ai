import { Router, type Response } from "express";
import { z } from "zod";
import { ProviderError } from "@chatops/ai-core";
import { AuthedRequest, requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { runAgent } from "../agents/agent.service.js";
import { findTool, tools } from "../agents/tools.js";
import { loadSnapshot, prepareConversation, saveRegeneration, saveTurn } from "../conversations/conversations.repository.js";

export const chatRouter = Router();
chatRouter.use(requireAuth);
const input = z.object({ message: z.string().trim().min(1).max(10_000), conversation_id: z.number().int().positive().optional(), mode: z.enum(["DeepThink", "Quick Answer", "Balanced"]).default("Balanced"), web_tools: z.boolean().default(true), response_language: z.string().trim().max(40).optional() });
const regenerate = z.object({ conversation_id: z.number().int().positive(), message_id: z.number().int().positive(), mode: z.enum(["DeepThink", "Quick Answer", "Balanced"]).default("Balanced"), web_tools: z.boolean().default(true), response_language: z.string().trim().max(40).optional() });

function event(res: Response, value: object | string) { if (!res.destroyed) res.write(`data: ${typeof value === "string" ? value : JSON.stringify(value)}\n\n`); }
function failure(error: unknown) {
  return error instanceof HttpError || error instanceof ProviderError ? error.message : "Chat could not be completed. Please try again.";
}
async function handle(req: AuthedRequest, res: Response, streaming: boolean, regeneration: boolean) {
  const body = regeneration ? regenerate.parse(req.body) : input.parse(req.body);
  let snapshot = await loadSnapshot(req.user!.id, body.conversation_id);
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
  let generating = false;
  try {
    if (streaming) {
      res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
      res.flushHeaders();
      heartbeat = setInterval(() => { if (!res.destroyed) res.write(": keep-alive\n\n"); }, 15_000);
    }
    if (!regeneration) {
      snapshot = await prepareConversation(req.user!.id, snapshot, message);
      if (streaming) event(res, { type: "conversation", conversation_id: snapshot.conversationId, title: snapshot.title });
    }
    generating = true;
    const answer = await runAgent({ userId: req.user!.id, conversationId: snapshot.conversationId, message, history, mode: body.mode, webTools: body.web_tools, responseLanguage: body.response_language, signal }, streaming ? (value) => event(res, value) : undefined);
    generating = false;
    signal.throwIfAborted();

    const result = regeneration && "message_id" in body
      ? await saveRegeneration(req.user!.id, snapshot, body.message_id, answer, signal)
      : await saveTurn(req.user!.id, snapshot, message, answer, signal);

    if (streaming) { event(res, { type: "completed", ...result }); event(res, "[DONE]"); res.end(); }
    else res.json(result);
  } catch (error) {
    if (signal.aborted && res.destroyed) return;
    if (generating && !regeneration && snapshot.conversationId && !res.destroyed) {
      const saved = await saveTurn(req.user!.id, snapshot, message, failure(error), undefined, { kind: "error" });
      const result = { ...saved, kind: "error" };
      if (streaming) { event(res, { type: "completed", ...result }); event(res, "[DONE]"); res.end(); }
      else res.json(result);
      return;
    }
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
