import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { requireAuth, type AuthedRequest } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { env } from "../../config/env.js";
import { pool } from "../../database/pool.js";
import { imageFailure } from "./images.errors.js";
import { loadSnapshot, prepareConversation, validateImageRetry } from "../conversations/conversations.repository.js";
import {
  getImageJob,
  startImageGenerationJob,
  type ImageJobEvent,
} from "./images.service.js";

export const imagesRouter = Router();

const imagesLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_req, res) => { res.status(429).json(imageFailure(new HttpError(429, "Request limit reached."))); },
});

imagesRouter.use(imagesLimit);
imagesRouter.use(requireAuth);

imagesRouter.get("/", async (req: AuthedRequest, res, next) => {
  try {
    const images = await pool.query(`SELECT id, prompt, provider, model, url, width, height,
      created_at AS "createdAt" FROM images WHERE user_id=$1 ORDER BY created_at DESC, id DESC`, [req.user!.id]);
    res.json(images.rows);
  } catch (error) { next(error); }
});

const generateSchema = z.object({
  prompt: z.string().min(1, "Prompt is required.").max(2000).refine((value) => Boolean(value.trim()), "Prompt is required."),
  model: z.enum(["auto", "gemini", "cloudflare"]).default("auto"),
  conversation_id: z.number().int().positive().optional(),
  retry_message_id: z.number().int().positive().optional(),
});

imagesRouter.get("/models", (_req, res) => {
  res.json({
    auto: `${env.geminiImageModel} → ${env.cloudflareImageModel}`,
    gemini: env.geminiImageModel,
    cloudflare: env.cloudflareImageModel,
  });
});

imagesRouter.post("/generate", async (req: AuthedRequest, res, next) => {
  try {
    const body = generateSchema.parse(req.body);
    let snapshot = await loadSnapshot(req.user!.id, body.conversation_id);
    if (body.retry_message_id) await validateImageRetry(snapshot, body.retry_message_id, body.prompt);
    else snapshot = await prepareConversation(req.user!.id, snapshot, body.prompt);
    const job = startImageGenerationJob(req.user!.id, body.prompt, body.model, snapshot, body.retry_message_id);
    res.status(202).json({ jobId: job.id, conversationId: snapshot.conversationId, title: snapshot.title });
  } catch (error) {
    next(error);
  }
});

imagesRouter.get("/jobs/:id/events", (req: AuthedRequest, res, next) => {
  try {
    const jobId = String(req.params.id ?? "").trim();
    const job = getImageJob(jobId, req.user!.id);
    if (!job) {
      throw new HttpError(404, "Image job not found.");
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const send = (event: ImageJobEvent) => {
      res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
    };

    send(job.lastEvent);
    if (job.status === "done" || job.status === "error") {
      res.end();
      return;
    }

    const onEvent = (event: ImageJobEvent) => {
      send(event);
      if (event.type === "done" || event.type === "error") {
        job.emitter.off("event", onEvent);
        res.end();
      }
    };

    job.emitter.on("event", onEvent);
    req.on("close", () => {
      job.emitter.off("event", onEvent);
    });
  } catch (error) {
    next(error);
  }
});
