import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { requireAuth, type AuthedRequest } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import { env } from "../../config/env.js";
import { pool } from "../../database/pool.js";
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

imagesRouter.get("/models", (_req, res) => {
  res.json({
    auto: `${env.geminiImageModel} → ${env.cloudflareImageModel}`,
    gemini: env.geminiImageModel,
    cloudflare: env.cloudflareImageModel,
  });
});

imagesRouter.use(requireAuth);

imagesRouter.get("/", async (req: AuthedRequest, res, next) => {
  try {
    const result = await pool.query<{
      id: string;
      prompt: string;
      provider: "gemini" | "cloudflare";
      model: string;
      url: string;
      width: number;
      height: number;
      created_at: Date;
    }>(
      `SELECT id, prompt, provider, model, url, width, height, created_at
       FROM images
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [req.user!.id]
    );
    res.json(
      result.rows.map((r) => ({
        id: r.id,
        prompt: r.prompt,
        provider: r.provider,
        model: r.model,
        url: r.url,
        width: r.width,
        height: r.height,
        createdAt: r.created_at.toISOString(),
      }))
    );
  } catch (error) {
    next(error);
  }
});

const generateSchema = z.object({
  prompt: z.string().trim().min(1, "Prompt is required.").max(2000),
  model: z.enum(["auto", "gemini", "cloudflare"]).default("auto"),
  conversationId: z.number().int().positive().optional(),
});

imagesRouter.post("/generate", async (req: AuthedRequest, res, next) => {
  try {
    const body = generateSchema.parse(req.body);
    const userId = req.user!.id;
    const titleText = body.prompt.slice(0, 40).trim() || "New Chat";

    let conversationId = body.conversationId;
    let title = titleText;

    if (conversationId) {
      const owned = await pool.query<{ id: number; title: string }>(
        "SELECT id, title FROM conversations WHERE id=$1 AND user_id=$2",
        [conversationId, userId]
      );
      if (!owned.rowCount) {
        throw new HttpError(404, "Conversation not found.");
      }
      if (owned.rows[0].title === "New Chat") {
        await pool.query(
          "UPDATE conversations SET title=$1, updated_at=NOW() WHERE id=$2",
          [titleText, conversationId]
        );
        title = titleText;
      } else {
        await pool.query(
          "UPDATE conversations SET updated_at=NOW() WHERE id=$1",
          [conversationId]
        );
        title = owned.rows[0].title;
      }
    } else {
      const created = await pool.query<{ id: number; title: string }>(
        "INSERT INTO conversations(user_id, title) VALUES($1, $2) RETURNING id, title",
        [userId, titleText]
      );
      conversationId = created.rows[0].id;
      title = created.rows[0].title;
    }

    const userMsg = await pool.query<{ id: number; created_at: Date }>(
      "INSERT INTO messages(conversation_id, role, content, kind) VALUES($1, 'user', $2, 'text') RETURNING id, created_at",
      [conversationId, body.prompt]
    );

    const job = startImageGenerationJob(userId, body.prompt, body.model, conversationId);
    res.status(202).json({
      jobId: job.id,
      conversationId,
      title,
      userMessageId: userMsg.rows[0].id,
      userCreatedAt: userMsg.rows[0].created_at.toISOString(),
    });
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
