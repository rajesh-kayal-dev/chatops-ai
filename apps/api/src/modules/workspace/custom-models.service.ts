import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { listModels, ProviderError, verifyProviderKey } from "@chatops/ai-core";
import { env } from "../../config/env.js";
import { pool } from "../../database/pool.js";
import { HttpError } from "../../middleware/errors.js";

export type ModelProvider = "gemini" | "openai" | "anthropic" | "freeai";

export interface DiscoveredModel {
  id: string;
  name: string;
}

export interface ResolvedCustomModel {
  id: string;
  provider: ModelProvider;
  modelId: string;
  displayName: string;
  baseUrl: string | null;
  apiKey: string;
}

function deriveKey(): Buffer {
  const secret = env.oauthEncryptionKey || env.jwtSecret;
  return createHash("sha256").update(secret).digest();
}

export function encryptApiKey(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptApiKey(encoded: string): string {
  const parts = encoded.split(":");
  if (parts.length !== 3) {
    throw new HttpError(500, "Stored provider credentials are invalid.");
  }
  try {
    const iv = Buffer.from(parts[0], "hex");
    const tag = Buffer.from(parts[1], "hex");
    const encrypted = Buffer.from(parts[2], "hex");
    const decipher = createDecipheriv("aes-256-gcm", deriveKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
  } catch {
    throw new HttpError(500, "Could not decrypt stored provider credentials.");
  }
}

export function maskApiKey(apiKey: string): string {
  if (apiKey.length <= 8) return "••••";
  return `${apiKey.slice(0, 4)}…${apiKey.slice(-4)}`;
}

export async function verifyAndListModels(
  provider: ModelProvider,
  apiKey: string,
  baseUrl?: string,
): Promise<DiscoveredModel[]> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new HttpError(400, "API key is required.");
  }

  try {
    if (provider === "freeai") {
      const endpoint = baseUrl?.trim() || env.freeAiBaseUrl;
      return await verifyProviderKey(endpoint, trimmed);
    }

    if (provider === "gemini") {
      const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(trimmed)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(12_000) });
      if (!res.ok) {
        throw new HttpError(401, "Invalid Gemini API key or access denied.");
      }
      const data = (await res.json()) as {
        models?: { name: string; displayName?: string; supportedGenerationMethods?: string[] }[];
      };
      const models = (data.models ?? [])
        .filter((m) => (m.supportedGenerationMethods ?? []).includes("generateContent"))
        .map((m) => ({
          id: m.name.replace(/^models\//, ""),
          name: m.displayName || m.name.replace(/^models\//, ""),
        }))
        .slice(0, 40);
      if (!models.length) {
        throw new HttpError(400, "No compatible Gemini models found for this key.");
      }
      return models;
    }

    if (provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${trimmed}` },
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) {
        throw new HttpError(401, "Invalid OpenAI API key or access denied.");
      }
      const data = (await res.json()) as { data?: { id: string }[] };
      const models = (data.data ?? [])
        .map((m) => m.id)
        .filter((id) => /^(gpt|o1|o3|o4|chatgpt)/i.test(id))
        .sort()
        .slice(0, 40)
        .map((id) => ({ id, name: id }));
      if (!models.length) {
        return [{ id: "gpt-4o-mini", name: "gpt-4o-mini" }, { id: "gpt-4.1", name: "gpt-4.1" }];
      }
      return models;
    }

    // Anthropic
    const res = await fetch("https://api.anthropic.com/v1/models", {
      headers: {
        "x-api-key": trimmed,
        "anthropic-version": "2023-06-01",
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) {
      throw new HttpError(401, "Invalid Anthropic API key or access denied.");
    }
    const data = (await res.json()) as { data?: { id: string; display_name?: string }[] };
    const models = (data.data ?? [])
      .map((m) => ({ id: m.id, name: m.display_name || m.id }))
      .slice(0, 40);
    if (!models.length) {
      return [
        { id: "claude-sonnet-4-20250514", name: "Claude Sonnet 4" },
        { id: "claude-3-5-sonnet-20241022", name: "Claude 3.5 Sonnet" },
      ];
    }
    return models;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (error instanceof ProviderError) {
      throw new HttpError(error.status, error.message);
    }
    throw new HttpError(502, "Could not verify API key with the provider. Please try again.");
  }
}

export async function resolveUserCustomModel(
  userId: number,
  customModelId: string,
): Promise<ResolvedCustomModel> {
  const result = await pool.query<{
    id: string;
    provider: ModelProvider;
    model_id: string;
    display_name: string;
    base_url: string | null;
    api_key_enc: string;
  }>(
    `SELECT id, provider, model_id, display_name, base_url, api_key_enc
     FROM user_custom_models
     WHERE id = $1 AND user_id = $2`,
    [customModelId, userId],
  );
  const row = result.rows[0];
  if (!row) {
    throw new HttpError(404, "Selected custom model was not found.");
  }

  return {
    id: row.id,
    provider: row.provider,
    modelId: row.model_id,
    displayName: row.display_name,
    baseUrl: row.base_url,
    apiKey: decryptApiKey(row.api_key_enc),
  };
}

export interface ServerFreeAiModelRecord {
  id: string;
  provider: "freeai";
  model_id: string;
  display_name: string;
  key_hint: "server";
}

let cachedServerFreeAiModels: { expiresAt: number; models: ServerFreeAiModelRecord[] } | null = null;
const SERVER_FREEAI_CACHE_TTL_MS = 5 * 60_000;

export async function getServerFreeAiModels(): Promise<ServerFreeAiModelRecord[]> {
  if (!env.freeAiApiKey.trim()) {
    return [];
  }
  const now = Date.now();
  if (cachedServerFreeAiModels && cachedServerFreeAiModels.expiresAt > now) {
    return cachedServerFreeAiModels.models;
  }

  let discovered: DiscoveredModel[] = [];
  try {
    discovered = await listModels(env.freeAiBaseUrl, env.freeAiApiKey);
  } catch {
    discovered = [];
  }

  if (!discovered.length && env.freeAiDefaultModel.trim()) {
    discovered = [{ id: env.freeAiDefaultModel.trim(), name: env.freeAiDefaultModel.trim() }];
  }

  const models: ServerFreeAiModelRecord[] = discovered.map((m) => ({
    id: `freeai:${m.id}`,
    provider: "freeai",
    model_id: m.id,
    display_name: m.name,
    key_hint: "server",
  }));

  cachedServerFreeAiModels = {
    expiresAt: now + SERVER_FREEAI_CACHE_TTL_MS,
    models,
  };
  return models;
}
