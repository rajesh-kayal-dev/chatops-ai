import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import http from "node:http";
import type { AddressInfo } from "node:net";
import {
  ProviderError,
  filterChatModels,
  listModels,
  normalizeBaseUrl,
  streamChat,
  verifyProviderKey,
} from "@chatops/ai-core";

process.env.APP_SECRET_KEY = "isolated-freeai-provider-test-secret-key";

const { encryptApiKey, decryptApiKey } = await import(
  "../src/modules/workspace/custom-models.service.js"
);

let server: http.Server;
let baseUrl = "";
const TEST_KEY = "fai_test_secret_should_never_appear_in_errors";

before(async () => {
  server = http.createServer((req, res) => {
    const auth = req.headers.authorization;
    if (auth !== `Bearer ${TEST_KEY}`) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Unauthorized" }));
      return;
    }

    if (req.url === "/v1/models" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          data: [
            { id: "auto/coding:free", name: "Auto Coding" },
            { id: "auto/reasoning:free" },
            { id: "text-embedding-3-small" },
            { id: "flux-image-gen" },
            { id: "whisper-1" },
            { id: "tts-1" },
            { id: "omni-moderation-latest" },
            { id: "fusion-router" },
          ],
        }),
      );
      return;
    }

    if (req.url === "/v1/chat/completions" && req.method === "POST") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
      });
      res.write('data: {"choices":[{"delta":{"content":"Hello"}}]}\n\n');
      res.write('data: {"choices":[{"delta":{"content":" FreeAI"}}]}\n\n');
      res.write("data: [DONE]\n\n");
      res.end();
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
});

after(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
});

test("filterChatModels excludes non-chat modalities, deduplicates, and caps at 150", () => {
  const raw = [
    { id: "auto/coding:free" },
    { id: "auto/coding:free" },
    { id: "text-embedding-ada-002" },
    { id: "dall-e-image-3" },
    { id: "whisper-large-v3" },
    { id: "gpt-4o-audio-preview" },
    { id: "text-moderation-007" },
    { id: "fusion-alpha" },
    ...Array.from({ length: 200 }, (_, i) => ({ id: `chat-model-${i}` })),
  ];

  const filtered = filterChatModels(raw);
  assert.equal(filtered.length, 150);
  assert.equal(filtered[0].id, "auto/coding:free");
  assert.equal(
    filtered.some((m) =>
      /(embedding|image|whisper|audio|moderation|fusion)/i.test(m.id),
    ),
    false,
  );
});

test("normalizeBaseUrl validates http/https and strips trailing slashes", () => {
  assert.equal(
    normalizeBaseUrl("https://www.freeai.com/api/v1/"),
    "https://www.freeai.com/api/v1",
  );
  assert.throws(() => normalizeBaseUrl("javascript:alert(1)"), ProviderError);
  assert.throws(() => normalizeBaseUrl("not-a-url"), ProviderError);
});

test("encryptApiKey and decryptApiKey round-trip with AES-256-GCM", () => {
  const encrypted = encryptApiKey(TEST_KEY);
  assert.notEqual(encrypted, TEST_KEY);
  assert.equal(encrypted.includes(TEST_KEY), false);
  assert.equal(decryptApiKey(encrypted), TEST_KEY);
});

test("listModels and verifyProviderKey authenticate via Bearer and sanitize errors", async () => {
  const models = await verifyProviderKey(baseUrl, TEST_KEY, undefined, { allowLocalhost: true });
  assert.deepEqual(models, [
    { id: "auto/coding:free", name: "Auto Coding" },
    { id: "auto/reasoning:free", name: "auto/reasoning:free" },
  ]);

  const badKey = "fai_wrong_key_123456";
  await assert.rejects(
    () => listModels(baseUrl, badKey, undefined, { allowLocalhost: true }),
    (err: unknown) => {
      assert.ok(err instanceof ProviderError);
      assert.equal(err.status, 401);
      assert.equal(err.message.includes(badKey), false);
      return true;
    },
  );
});

test("streamChat yields SSE deltas from OpenAI-compatible chat completions", async () => {
  const chunks: string[] = [];
  for await (const delta of streamChat(
    { baseUrl, apiKey: TEST_KEY, model: "auto/coding:free", allowLocalhost: true },
    { messages: [{ role: "user", content: "Hi" }] },
  )) {
    chunks.push(delta);
  }
  assert.deepEqual(chunks, ["Hello", " FreeAI"]);
});
