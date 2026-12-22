export interface GeminiConfig { apiKey: string; model: string; fallbackModel?: string; }
export interface FunctionCall { name: string; args: Record<string, unknown>; id?: string; }
export interface Part {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: FunctionCall;
  functionResponse?: { name: string; response: Record<string, unknown>; id?: string };
  inlineData?: { mimeType: string; data: string };
}
export interface Content { role: "user" | "model"; parts: Part[]; }
export interface FunctionDeclaration { name: string; description: string; parametersJsonSchema: object; }
export interface GenerateOptions {
  contents: Content[];
  system?: string;
  tools?: FunctionDeclaration[];
  signal?: AbortSignal;
  generationConfig?: Record<string, unknown>;
}
interface GenerateResponse { candidates?: { content?: Content; finishReason?: string }[]; promptFeedback?: { blockReason?: string }; }

export class ProviderError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

export async function geminiRequest(config: GeminiConfig, method: string, body: object, signal?: AbortSignal) {
  if (!config.apiKey) throw new ProviderError(503, "Gemini is not configured.");
  const timeout = AbortSignal.timeout(90_000);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const models = [...new Set([config.model, config.fallbackModel].filter((value): value is string => Boolean(value)))];
  let status = 502;
  for (const model of models) {
    for (let attempt = 0; attempt < 3; attempt++) {
      combined.throwIfAborted();
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:${method}`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": config.apiKey },
        body: JSON.stringify(body), signal: combined,
      });
      if (response.ok) return response;
      status = response.status;
      await response.body?.cancel();
      if (![429, 500, 502, 503, 504].includes(status) || attempt === 2) break;
      await new Promise<void>((resolve, reject) => {
        const abort = () => { clearTimeout(timer); reject(combined.reason); };
        const timer = setTimeout(() => { combined.removeEventListener("abort", abort); resolve(); }, 500 * 2 ** attempt);
        combined.addEventListener("abort", abort, { once: true });
        if (combined.aborted) abort();
      });
    }
    if (![404, 429, 500, 502, 503, 504].includes(status)) break;
  }
  throw new ProviderError(status === 429 ? 429 : 502, `Gemini request failed (${status}).`);
}

function bodyFor(options: GenerateOptions) {
  return {
    contents: options.contents,
    ...(options.system ? { systemInstruction: { parts: [{ text: options.system }] } } : {}),
    ...(options.tools?.length ? { tools: [{ functionDeclarations: options.tools }] } : {}),
    generationConfig: { maxOutputTokens: 8192, ...options.generationConfig },
  };
}

export async function generate(config: GeminiConfig, options: GenerateOptions): Promise<Content> {
  const response = await geminiRequest(config, "generateContent", bodyFor(options), options.signal);
  const data = await response.json() as GenerateResponse;
  const content = data.candidates?.[0]?.content;
  if (!content?.parts?.length) throw new ProviderError(502, "Gemini did not return a usable response. Try rephrasing your request.");
  return content;
}

export async function* sseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      let match: RegExpExecArray | null;
      while ((match = /\r?\n\r?\n/.exec(buffer))) {
        const block = buffer.slice(0, match.index);
        buffer = buffer.slice(match.index + match[0].length);
        const data = block.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
        if (data && data !== "[DONE]") yield data;
      }
      if (done) break;
    }
    if (buffer.trim()) throw new ProviderError(502, "The AI stream ended unexpectedly.");
  } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
}

export async function* stream(config: GeminiConfig, options: GenerateOptions): AsyncGenerator<Part> {
  const response = await geminiRequest(config, "streamGenerateContent?alt=sse", bodyFor(options), options.signal);
  if (!response.body) throw new ProviderError(502, "The AI stream is unavailable.");
  let received = false;
  for await (const event of sseData(response.body)) {
    const data = JSON.parse(event) as GenerateResponse;
    if (data.promptFeedback?.blockReason) throw new ProviderError(422, "The model could not answer that request. Try rephrasing it.");
    for (const part of data.candidates?.[0]?.content?.parts ?? []) { received = true; yield part; }
  }
  if (!received) throw new ProviderError(502, "Gemini did not return a usable response.");
}
