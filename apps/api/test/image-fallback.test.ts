import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

process.env.APP_SECRET_KEY ??= randomUUID() + randomUUID();
process.env.DATABASE_URL ??= "postgresql://localhost:5432/chatops_test";
process.env.GEMINI_API_KEY = "test-gemini";
process.env.CLOUDFLARE_ACCOUNT_ID = "test-account";
process.env.CLOUDFLARE_API_TOKEN = "test-cloudflare";
const { generateWithFallback } = await import("../src/modules/images/images.service.js");
const { imageFailure } = await import("../src/modules/images/images.errors.js");

test("auto falls back on quota, manual mode does not, and failures are friendly", async (t) => {
  const calls: string[] = [];
  let cloudflareFails = false;
  t.mock.method(console, "error", () => undefined);
  t.mock.method(globalThis, "fetch", async (url: string) => {
    calls.push(url.includes("googleapis.com") ? "gemini" : "cloudflare");
    if (calls.at(-1) === "gemini") return new Response("quota", { status: 429 });
    return cloudflareFails ? new Response("unavailable", { status: 503 }) : new Response(Buffer.from("image"), { headers: { "content-type": "image/png" } });
  });
  const image = await generateWithFallback("auto", "cat");
  assert.equal(image.provider, "cloudflare");
  assert.deepEqual(calls.splice(0), ["gemini", "cloudflare"]);
  await assert.rejects(generateWithFallback("gemini", "cat"), (error: unknown) => {
    assert.equal(imageFailure(error).code, "QUOTA_LIMIT"); return true;
  });
  assert.deepEqual(calls.splice(0), ["gemini"]);
  cloudflareFails = true;
  await assert.rejects(generateWithFallback("auto", "cat"), (error: unknown) => {
    const failure = imageFailure(error);
    assert.equal(failure.code, "QUOTA_LIMIT");
    assert.equal(failure.retryable, true);
    assert.doesNotMatch(failure.message, /gemini|cloudflare|quota/i);
    return true;
  });
  assert.deepEqual(calls, ["gemini", "cloudflare"]);
});

test("auto falls back on timeouts, server errors and empty images", async (t) => {
  t.mock.method(console, "error", () => undefined);
  let primary: "timeout" | "server" | "empty" = "timeout";
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (!url.includes("googleapis.com")) return new Response(Buffer.from("image"), { headers: { "content-type": "image/png" } });
    if (primary === "timeout") throw new DOMException("Timed out", "TimeoutError");
    if (primary === "server") return new Response("unavailable", { status: 503 });
    return Response.json({ candidates: [] });
  });
  for (const value of ["timeout", "server", "empty"] as const) {
    primary = value;
    assert.equal((await generateWithFallback("auto", "cat")).provider, "cloudflare");
  }
});
