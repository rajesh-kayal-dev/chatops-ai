import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { requireAuth, type AuthedRequest } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { env } from "../../config/env.js";
import { loadSnapshot } from "../conversations/conversations.repository.js";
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
  message: { detail: "Too many image requests. Please try again later." },
});

imagesRouter.use(imagesLimit);
imagesRouter.use(requireAuth);

const generateSchema = z.object({
  prompt: z.string().min(1, "Prompt is required.").max(2000).refine((value) => Boolean(value.trim()), "Prompt is required."),
  model: z.enum(["auto", "gemini", "cloudflare"]).default("auto"),
  conversation_id: z.number().int().positive().optional(),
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
    const snapshot = await loadSnapshot(req.user!.id, body.conversation_id);
    const job = startImageGenerationJob(req.user!.id, body.prompt, body.model, snapshot);
    res.status(202).json({ jobId: job.id });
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
