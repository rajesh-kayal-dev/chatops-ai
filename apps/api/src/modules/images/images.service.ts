import { createHash, randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import { env } from "../../config/env.js";
import { pool } from "../../database/pool.js";
import { HttpError } from "../../middleware/errors.js";
import { saveTurn, type ConversationSnapshot } from "../conversations/conversations.repository.js";
import { imageProviderPrompt } from "./images.prompt.js";

export type ImageModelMode = "auto" | "gemini" | "cloudflare";
export type ImageProviderName = "gemini" | "cloudflare";

export interface GeneratedImageResult {
  buffer: Buffer;
  mimeType: string;
  provider: ImageProviderName;
  model: string;
  width: number;
  height: number;
}

export interface ImageRecord {
  id: string;
  userId: number;
  prompt: string;
  provider: ImageProviderName;
  model: string;
  url: string;
  width: number;
  height: number;
  createdAt: string;
}

export interface ImageProvider {
  readonly name: ImageProviderName;
  readonly model: string;
  isConfigured(): boolean;
  generate(prompt: string): Promise<GeneratedImageResult>;
}

const geminiProvider: ImageProvider = {
  name: "gemini",
  get model() {
    return env.geminiImageModel;
  },
  isConfigured() {
    return Boolean(env.geminiApiKey && env.geminiImageModel);
  },
  async generate(prompt: string): Promise<GeneratedImageResult> {
    if (!this.isConfigured()) {
      throw new HttpError(503, "Gemini image generation is not configured.");
    }
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      env.geminiImageModel
    )}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ["IMAGE", "TEXT"] },
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!response.ok) {
      throw new HttpError(
        response.status,
        `Gemini image request failed (HTTP ${response.status}).`
      );
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            inlineData?: { mimeType?: string; data?: string };
          }>;
        };
      }>;
    };

    const inline = data.candidates?.[0]?.content?.parts?.find(
      (part) => part.inlineData?.data
    )?.inlineData;

    if (!inline?.data) {
      throw new HttpError(502, "Gemini returned no image data.");
    }

    return {
      buffer: Buffer.from(inline.data, "base64"),
      mimeType: inline.mimeType ?? "image/png",
      provider: "gemini",
      model: env.geminiImageModel,
      width: 1024,
      height: 1024,
    };
  },
};

const cloudflareProvider: ImageProvider = {
  name: "cloudflare",
  get model() {
    return env.cloudflareImageModel;
  },
  isConfigured() {
    return Boolean(
      env.cloudflareAccountId && env.cloudflareApiToken && env.cloudflareImageModel
    );
  },
  async generate(prompt: string): Promise<GeneratedImageResult> {
    if (!this.isConfigured()) {
      throw new HttpError(503, "Cloudflare image generation is not configured.");
    }
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
      env.cloudflareAccountId
    )}/ai/run/${env.cloudflareImageModel}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.cloudflareApiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ prompt }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!response.ok) {
      throw new HttpError(
        response.status,
        `Cloudflare image request failed (HTTP ${response.status}).`
      );
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const json = (await response.json()) as {
        result?: { image?: string };
      };
      if (!json.result?.image) {
        throw new HttpError(502, "Cloudflare returned no image data.");
      }
      return {
        buffer: Buffer.from(json.result.image, "base64"),
        mimeType: "image/png",
        provider: "cloudflare",
        model: env.cloudflareImageModel,
        width: 1024,
        height: 1024,
      };
    }

    const arrayBuffer = await response.arrayBuffer();
    if (!arrayBuffer.byteLength) {
      throw new HttpError(502, "Cloudflare returned empty image bytes.");
    }
    return {
      buffer: Buffer.from(arrayBuffer),
      mimeType: contentType.startsWith("image/") ? contentType.split(";")[0] : "image/png",
      provider: "cloudflare",
      model: env.cloudflareImageModel,
      width: 1024,
      height: 1024,
    };
  },
};

export async function uploadImageToCloudinary(
  buffer: Buffer,
  mimeType: string,
  userId: number,
  imageId: string
): Promise<{ url: string; width: number; height: number }> {
  if (!env.cloudinaryCloud || !env.cloudinaryKey || !env.cloudinarySecret) {
    throw new HttpError(503, "Cloudinary is not configured.");
  }
  const timestamp = String(Math.floor(Date.now() / 1000));
  const folder = "chatops_generated_images";
  const publicId = `u${userId}_${imageId}`;
  const params = { folder, overwrite: "true", public_id: publicId, timestamp };
  const signingText = Object.entries(params)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const signature = createHash("sha256")
    .update(signingText + env.cloudinarySecret)
    .digest("hex");

  const form = new FormData();
  for (const [k, v] of Object.entries(params)) form.set(k, v);
  form.set("api_key", env.cloudinaryKey);
  form.set("signature", signature);
  form.set("signature_algorithm", "sha256");
  form.set(
    "file",
    new Blob([new Uint8Array(buffer)], { type: mimeType }),
    `${imageId}.${mimeType.includes("jpeg") ? "jpg" : "png"}`
  );

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudinaryCloud)}/image/upload`,
    { method: "POST", body: form, signal: AbortSignal.timeout(30_000) }
  );
  if (!response.ok) {
    throw new HttpError(502, `Cloudinary upload failed (HTTP ${response.status}).`);
  }
  const result = (await response.json()) as {
    secure_url?: string;
    width?: number;
    height?: number;
  };
  if (!result.secure_url?.startsWith("https://")) {
    throw new HttpError(502, "Cloudinary returned no secure image URL.");
  }
  return {
    url: result.secure_url,
    width: result.width ?? 1024,
    height: result.height ?? 1024,
  };
}

export interface ImageJobEvent {
  type: "progress" | "done" | "error";
  progress?: number;
  stage?: string;
  image?: ImageRecord;
  error?: string;
  conversationId?: number;
  userMessageId?: number;
  messageId?: number;
  title?: string;
}

export interface ImageJob {
  id: string;
  userId: number;
  prompt: string;
  mode: ImageModelMode;
  status: "running" | "done" | "error";
  lastEvent: ImageJobEvent;
  emitter: EventEmitter;
  createdAt: number;
}

const jobs = new Map<string, ImageJob>();
const JOB_TTL_MS = 10 * 60 * 1000;

function cleanupExpiredJobs() {
  const cutoff = Date.now() - JOB_TTL_MS;
  for (const [id, job] of jobs.entries()) {
    if (job.createdAt < cutoff) {
      job.emitter.removeAllListeners();
      jobs.delete(id);
    }
  }
}

export function getImageJob(jobId: string, userId: number): ImageJob | null {
  const job = jobs.get(jobId);
  if (!job || job.userId !== userId) return null;
  return job;
}

function emitJobEvent(job: ImageJob, event: ImageJobEvent) {
  job.lastEvent = event;
  if (event.type === "done") job.status = "done";
  if (event.type === "error") job.status = "error";
  job.emitter.emit("event", event);
}

async function generateWithFallback(
  mode: ImageModelMode,
  prompt: string
): Promise<GeneratedImageResult> {
  if (mode === "gemini") return geminiProvider.generate(prompt);
  if (mode === "cloudflare") return cloudflareProvider.generate(prompt);

  try {
    return await geminiProvider.generate(prompt);
  } catch (err) {
    const status = err instanceof HttpError ? err.status : undefined;
    const reason = status === 429 ? "rate limited (429)" : err instanceof Error ? err.message : "unknown error";
    console.warn(`[images] Gemini primary failed (${reason}); falling back to Cloudflare.`);
    return cloudflareProvider.generate(prompt);
  }
}

export function startImageGenerationJob(
  userId: number,
  prompt: string,
  mode: ImageModelMode,
  snapshot: ConversationSnapshot
): ImageJob {
  cleanupExpiredJobs();
  const id = randomUUID();
  const job: ImageJob = {
    id,
    userId,
    prompt,
    mode,
    status: "running",
    lastEvent: { type: "progress", progress: 8, stage: "Starting image generation..." },
    emitter: new EventEmitter(),
    createdAt: Date.now(),
  };
  jobs.set(id, job);

  void (async () => {
    let progress = 12;
    const timer = setInterval(() => {
      if (job.status !== "running") return;
      progress = Math.min(progress + 7, 74);
      emitJobEvent(job, { type: "progress", progress, stage: "Creating image..." });
    }, 650);

    try {
      emitJobEvent(job, { type: "progress", progress: 15, stage: "Generating with AI..." });
      const generated = await generateWithFallback(mode, imageProviderPrompt(prompt));
      clearInterval(timer);

      emitJobEvent(job, { type: "progress", progress: 84, stage: "Uploading image..." });
      const uploaded = await uploadImageToCloudinary(
        generated.buffer,
        generated.mimeType,
        userId,
        id
      );

      emitJobEvent(job, { type: "progress", progress: 95, stage: "Saving to workspace..." });
      const saved = await pool.query<{
        id: string;
        user_id: number;
        prompt: string;
        provider: ImageProviderName;
        model: string;
        url: string;
        width: number;
        height: number;
        created_at: Date;
      }>(
        `INSERT INTO images (id, user_id, prompt, provider, model, url, width, height)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, user_id, prompt, provider, model, url, width, height, created_at`,
        [
          id,
          userId,
          prompt,
          generated.provider,
          generated.model,
          uploaded.url,
          uploaded.width,
          uploaded.height,
        ]
      );

      const row = saved.rows[0];
      const turn = await saveTurn(userId, snapshot, prompt, "Image generated", undefined, { imageId: id });
      emitJobEvent(job, {
        type: "done",
        progress: 100,
        stage: "Done",
        conversationId: turn.conversation_id,
        userMessageId: turn.user_message_id,
        messageId: turn.message_id,
        title: turn.title,
        image: {
          id: row.id,
          userId: row.user_id,
          prompt: row.prompt,
          provider: row.provider,
          model: row.model,
          url: row.url,
          width: row.width,
          height: row.height,
          createdAt: row.created_at.toISOString(),
        },
      });
    } catch (err) {
      clearInterval(timer);
      const message =
        err instanceof HttpError ? err.message : "Image generation failed.";
      emitJobEvent(job, { type: "error", error: message });
    }
  })();

  return job;
}
