import assert from "node:assert/strict";
import { test } from "node:test";
import { sseData } from "@chatops/ai-core";
import { pcmToWav, speechText } from "../src/modules/voice/voice.service.js";
import { chunkText, cosine } from "../src/modules/knowledge/rag.service.js";
import { findTool, tools } from "../src/modules/agents/tools.js";
import { seal, unseal } from "../src/modules/integrations/google.service.js";
import { env } from "../src/config/env.js";

test("SSE decoding preserves split UTF-8 and CRLF event boundaries", async () => {
  const data = new TextEncoder().encode('data: {"delta":"മലയാളം"}\r\n\r\ndata: [DONE]\n\n');
  const body = new ReadableStream<Uint8Array>({ start(controller) { for (const byte of data) controller.enqueue(Uint8Array.of(byte)); controller.close(); } });
  const result: string[] = [];
  for await (const item of sseData(body)) result.push(item);
  assert.deepEqual(result, ['{"delta":"മലയാളം"}']);
});
test("an incomplete SSE event is rejected rather than silently treated as saved", async () => {
  const body = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new TextEncoder().encode('data: {"delta":"partial"}')); controller.close(); } });
  await assert.rejects(async () => { for await (const _event of sseData(body)) { /* consume */ } }, /unexpectedly/);
});
test("PCM speech has a real RIFF/WAVE header and the correct data length", () => {
  const pcm = new Uint8Array(48_000);
  const wav = pcmToWav(pcm);
  assert.equal(wav.toString("ascii", 0, 4), "RIFF"); assert.equal(wav.toString("ascii", 8, 12), "WAVE");
  assert.equal(wav.readUInt32LE(24), 24000); assert.equal(wav.readUInt32LE(40), pcm.length); assert.equal(wav.length, pcm.length + 44);
  assert.match(speechText("# Hello **world** [link](https://example.invalid)"), /Hello world link/);
});
test("document chunk overlap preserves the tail without duplicate extra chunks", () => {
  const words = Array.from({ length: 920 }, (_, index) => `word${index}`);
  const chunks = chunkText(words.join(" "));
  assert.equal(chunks.length, 2); assert.equal(chunks[0].split(" ").length, 500);
  assert.equal(chunks[1].split(" ")[0], "word420"); assert.ok(chunks[1].endsWith("word919"));
  assert.equal(cosine([1, 0], [1, 0]), 1); assert.equal(cosine([0, 0], [1, 0]), 0);
});
test("Google token encryption round trips using the configured standard cipher", () => {
  const previous = env.oauthEncryptionKey;
  env.oauthEncryptionKey = Buffer.alloc(32, 7).toString("base64url");
  try { const encoded = seal("test-provider-token"); assert.ok(encoded.startsWith("v1.")); assert.equal(unseal(encoded), "test-provider-token"); }
  finally { env.oauthEncryptionKey = previous; }
});
test("tools validate provider arguments and never execute a write without confirmation", async () => {
  assert.equal(new Set(tools.map((item) => item.name)).size, tools.length);
  await assert.rejects(() => findTool("flight_search").execute({ origin: "not-an-airport", destination: "DXB", departure_date: "2026-12-30" }, { userId: 1 }));
  const result = await findTool("gmail_send").execute({ to: "recipient@example.invalid", subject: "Test", body: "Test body" }, { userId: 1 });
  assert.equal(result.error, "confirmation_required"); assert.ok(result.action);
  assert.throws(() => findTool("invented_tool"), /Unknown tool/);
});
