import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { env } from "../../config/env.js";
import { HttpError } from "../../middleware/errors.js";

export type ModelProvider = "gemini" | "openai" | "anthropic";

export interface DiscoveredModel {
  id: string;
  name: string;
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

export function decryptApiKey(payload: string): string {
  const [ivHex, tagHex, dataHex] = payload.split(":");
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error("Malformed encrypted API key.");
  }
  const decipher = createDecipheriv("aes-256-gcm", deriveKey(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function maskApiKey(apiKey: string): string {
  if (apiKey.length <= 8) return "••••";
  return `${apiKey.slice(0, 4)}…${apiKey.slice(-4)}`;
}

export async function verifyAndListModels(
  provider: ModelProvider,
  apiKey: string
): Promise<DiscoveredModel[]> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    throw new HttpError(400, "API key is required.");
  }

  try {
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
    throw new HttpError(502, "Could not verify API key with the provider. Please try again.");
  }
}
