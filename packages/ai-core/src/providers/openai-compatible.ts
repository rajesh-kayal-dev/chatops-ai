import { ProviderError, sseData } from "../gemini.js";

export interface OpenAICompatibleConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  allowLocalhost?: boolean;
}

export interface DiscoveredProviderModel {
  id: string;
  name: string;
}

export interface OpenAICompatibleMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface OpenAICompatibleChatOptions {
  messages: OpenAICompatibleMessage[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

const EXCLUDED_MODEL_PATTERN =
  /(embedding|embed|image|tts|whisper|audio|moderation|fusion)/i;

const MAX_DISCOVERED_MODELS = 150;
const REQUEST_TIMEOUT_MS = 20_000;

function stripTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47) {
    end -= 1;
  }
  return value.slice(0, end);
}

function isBlockedHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "0.0.0.0" ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }
  if (/^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) {
    return true;
  }
  const match172 = host.match(/^172\.(\d+)\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

const ALLOWLISTED_BASE_URLS: Record<string, string> = {
  "https://www.freeai.com/api/v1": "https://www.freeai.com/api/v1",
  "https://freeai.com/api/v1": "https://freeai.com/api/v1",
  "https://api.freeai.com/v1": "https://api.freeai.com/v1",
};

export function normalizeBaseUrl(rawUrl: string, allowLocalhost = false): string {
  const trimmed = stripTrailingSlashes(rawUrl.trim());
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new ProviderError(400, "Provider base URL is invalid.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new ProviderError(400, "Provider base URL must use http or https.");
  }
  if (!allowLocalhost) {
    const fixedUrl = ALLOWLISTED_BASE_URLS[trimmed];
    if (!fixedUrl || isBlockedHost(parsed.hostname)) {
      throw new ProviderError(400, "Provider base URL host is not allowlisted.");
    }
    return fixedUrl;
  }
  return trimmed;
}

export function filterChatModels(
  rawModels: Array<{ id?: unknown; name?: unknown }>,
): DiscoveredProviderModel[] {
  const seen = new Set<string>();
  const filtered: DiscoveredProviderModel[] = [];

  for (const item of rawModels) {
    if (typeof item.id !== "string") continue;
    const id = item.id.trim();
    if (!id || seen.has(id) || EXCLUDED_MODEL_PATTERN.test(id)) continue;

    seen.add(id);
    const displayName =
      typeof item.name === "string" && item.name.trim() ? item.name.trim() : id;
    filtered.push({ id, name: displayName });

    if (filtered.length >= MAX_DISCOVERED_MODELS) break;
  }

  return filtered;
}

function buildCombinedSignal(
  signal?: AbortSignal,
  timeoutMs = REQUEST_TIMEOUT_MS,
): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

function mapHttpError(status: number, context: string): ProviderError {
  if (status === 401 || status === 403) {
    return new ProviderError(401, "Invalid API key or access denied.");
  }
  if (status === 429) {
    return new ProviderError(429, "Provider rate limit reached. Please try again shortly.");
  }
  if (status >= 400 && status < 500) {
    return new ProviderError(status, `${context} rejected the request (HTTP ${status}).`);
  }
  return new ProviderError(502, `${context} failed (HTTP ${status}).`);
}

export async function listModels(
  baseUrl: string,
  apiKey: string,
  signal?: AbortSignal,
  options?: { allowLocalhost?: boolean },
): Promise<DiscoveredProviderModel[]> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new ProviderError(400, "API key is required.");
  }

  const normalizedUrl = normalizeBaseUrl(baseUrl, options?.allowLocalhost ?? false);
  const combined = buildCombinedSignal(signal, 12_000);

  let response: Response;
  try {
    response = await fetch(`${normalizedUrl}/models`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${trimmedKey}`,
        Accept: "application/json",
      },
      signal: combined,
    });
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    throw new ProviderError(
      502,
      "Could not reach the provider endpoint. Check the base URL and try again.",
    );
  }

  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw mapHttpError(response.status, "Provider model discovery");
  }

  const payload = (await response.json().catch(() => null)) as {
    data?: Array<{ id?: unknown; name?: unknown }>;
  } | null;

  return filterChatModels(Array.isArray(payload?.data) ? payload.data : []);
}

export async function verifyProviderKey(
  baseUrl: string,
  apiKey: string,
  signal?: AbortSignal,
  options?: { allowLocalhost?: boolean },
): Promise<DiscoveredProviderModel[]> {
  const models = await listModels(baseUrl, apiKey, signal, options);
  if (!models.length) {
    throw new ProviderError(400, "No compatible chat models found for this provider.");
  }
  return models;
}

export async function sendChat(
  config: OpenAICompatibleConfig,
  options: OpenAICompatibleChatOptions,
): Promise<string> {
  const trimmedKey = config.apiKey.trim();
  if (!trimmedKey) {
    throw new ProviderError(401, "Provider API key is not configured.");
  }

  const normalizedUrl = normalizeBaseUrl(config.baseUrl, config.allowLocalhost ?? false);
  const combined = buildCombinedSignal(options.signal, 90_000);

  let response: Response;
  try {
    response = await fetch(`${normalizedUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${trimmedKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages: options.messages,
        stream: false,
        ...(options.temperature !== undefined
          ? { temperature: options.temperature }
          : {}),
        ...(options.maxTokens !== undefined
          ? { max_tokens: options.maxTokens }
          : {}),
      }),
      signal: combined,
    });
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    throw new ProviderError(502, "Provider request failed. Please try again.");
  }

  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw mapHttpError(response.status, "Provider chat");
  }

  const data = (await response.json().catch(() => null)) as {
    choices?: Array<{ message?: { content?: unknown } }>;
  } | null;

  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new ProviderError(502, "Provider did not return a usable response.");
  }
  return content;
}

export async function* streamChat(
  config: OpenAICompatibleConfig,
  options: OpenAICompatibleChatOptions,
): AsyncGenerator<string> {
  const trimmedKey = config.apiKey.trim();
  if (!trimmedKey) {
    throw new ProviderError(401, "Provider API key is not configured.");
  }

  const normalizedUrl = normalizeBaseUrl(config.baseUrl, config.allowLocalhost ?? false);
  const combined = buildCombinedSignal(options.signal, 90_000);

  let response: Response;
  try {
    response = await fetch(`${normalizedUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${trimmedKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages: options.messages,
        stream: true,
        ...(options.temperature !== undefined
          ? { temperature: options.temperature }
          : {}),
        ...(options.maxTokens !== undefined
          ? { max_tokens: options.maxTokens }
          : {}),
      }),
      signal: combined,
    });
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    throw new ProviderError(502, "Provider stream failed. Please try again.");
  }

  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw mapHttpError(response.status, "Provider chat stream");
  }

  if (!response.body) {
    throw new ProviderError(502, "Provider stream is unavailable.");
  }

  let received = false;
  for await (const event of sseData(response.body)) {
    let parsed: {
      choices?: Array<{ delta?: { content?: unknown } }>;
    } | null;
    try {
      parsed = JSON.parse(event) as {
        choices?: Array<{ delta?: { content?: unknown } }>;
      };
    } catch {
      continue;
    }

    const delta = parsed?.choices?.[0]?.delta?.content;
    if (typeof delta === "string" && delta.length > 0) {
      received = true;
      yield delta;
    }
  }

  if (!received) {
    throw new ProviderError(502, "Provider did not return a usable response.");
  }
}
