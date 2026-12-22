import assert from "node:assert/strict";
import { after, before, test, mock } from "node:test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { Pool } from "pg";
import { env } from "../../src/config/env.js";

// Each run gets a new PostgreSQL schema. Existing application records are never
// queried, changed or used as fixtures. Provider fixtures are explicit below.
const schema = `chatops_test_${randomUUID().replace(/-/g, "")}`;
const administration = new Pool({ connectionString: env.databaseUrl });
const nativeFetch = globalThis.fetch;
let pool: Pool, server: Server, base: string;
let owner = "", other = "", conversation = 0;
let ownerId = 0;
const gemini = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text }] } }] }), { headers: { "Content-Type": "application/json" } });

before(async () => {
  assert.match(schema, /^chatops_test_[a-f0-9]{32}$/);
  const connection = await administration.connect();
  try {
    await connection.query(`CREATE SCHEMA ${schema}`);
    await connection.query(`SET search_path TO ${schema}`);
    for (const file of ["001_initial.sql", "002_schema_indexes.sql"]) await connection.query(await readFile(new URL(`../../src/database/migrations/${file}`, import.meta.url), "utf8"));
  } finally { connection.release(); }
  process.env.PGOPTIONS = `-c search_path=${schema}`;
  ({ pool } = await import("../../src/database/pool.js"));
  const { app } = await import("../../src/app.js");
  server = app.listen(0, "127.0.0.1");
  if (!server.listening) await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  for (const [index, email] of ["owner@example.invalid", "other@example.invalid"].entries()) {
    const registered = await request("/api/auth/register", "", { name: "Integration Test", email, password: "isolated-test-password" });
    assert.equal(registered.status, 201);
    const user = await registered.json() as { id: number };
    const response = await request("/api/auth/login", "", { email, password: "isolated-test-password" });
    assert.equal(response.status, 200);
    const data = await response.json() as { access_token: string };
    if (index === 0) { owner = data.access_token; ownerId = user.id; } else other = data.access_token;
  }
});
after(async () => {
  mock.restoreAll();
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (pool) await pool.end();
  // This identifier is generated and checked above; only this test-owned schema
  // is removed, never public or a user-selected schema.
  if (/^chatops_test_[a-f0-9]{32}$/.test(schema)) await administration.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await administration.end();
});
function request(path: string, token: string, body?: object, method = "POST") {
  return nativeFetch(`${base}${path}`, { method: body ? method : "GET", headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
function providers(run: (url: string, options?: RequestInit) => Promise<Response> | Response) {
  return mock.method(globalThis, "fetch", async (input: string | URL | Request, options?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.startsWith("https://")) return run(url, options);
    return nativeFetch(input, options);
  });
}

test("real auth and conversation endpoints enforce account ownership", async () => {
  const response = await request("/api/conversations", owner, { title: "Integration conversation" });
  assert.equal(response.status, 201);
  conversation = ((await response.json()) as { id: number }).id;
  assert.equal((await request(`/api/conversations/${conversation}`, other)).status, 404);
  assert.equal((await request(`/api/conversations/${conversation}`, owner)).status, 200);
});

test("provider failure does not save a partial turn or create a hidden conversation", async () => {
  const fetch = providers(() => new Response("", { status: 503 }));
  try {
    const before = await pool.query("SELECT COUNT(*)::int AS count FROM conversations");
    const response = await request("/api/chat/send", owner, { message: "Should not be persisted", web_tools: false });
    assert.equal(response.status, 502);
    assert.equal((await pool.query("SELECT COUNT(*)::int AS count FROM messages")).rows[0].count, 0);
    assert.equal((await pool.query("SELECT COUNT(*)::int AS count FROM conversations")).rows[0].count, before.rows[0].count);
  } finally { fetch.mock.restore(); }
});

test("saved history reaches Gemini and successful turns persist atomically", async () => {
  let count = 0;
  const fetch = providers((_url, options) => {
    const body = JSON.parse(String(options?.body)) as { contents: { role: string; parts: { text?: string }[] }[] };
    if (count++) assert.ok(body.contents.some((item) => item.role === "model" && item.parts.some((part) => part.text === "Remembered ORBIT")));
    return gemini(count === 1 ? "Remembered ORBIT" : "The remembered word is ORBIT");
  });
  try {
    for (const message of ["Remember ORBIT", "What word did I ask you to remember?"]) {
      const response = await request("/api/chat/send", owner, { message, conversation_id: conversation, web_tools: false });
      assert.equal(response.status, 200);
    }
    const rows = await pool.query("SELECT role FROM messages WHERE conversation_id=$1 ORDER BY id", [conversation]);
    assert.deepEqual(rows.rows.map((row) => row.role), ["user", "assistant", "user", "assistant"]);
  } finally { fetch.mock.restore(); }
});

test("tool calls are validated, executed and returned as native function responses", async () => {
  let generation = 0;
  const fetch = providers((url, options) => {
    if (url.includes("tavily.com")) { assert.equal(JSON.parse(String(options?.body)).query, "integration test query"); return Response.json({ results: [{ title: "Fixture source", url: "https://example.invalid/source", content: "A sourced fact" }] }); }
    const body = JSON.parse(String(options?.body)) as { contents: { parts: { functionResponse?: { name: string; response: { success?: boolean } } }[] }[] };
    if (generation++ === 0) return Response.json({ candidates: [{ content: { role: "model", parts: [{ functionCall: { name: "web_search", args: { query: "integration test query" } } }] } }] });
    assert.equal(body.contents.at(-1)?.parts[0]?.functionResponse?.name, "web_search");
    assert.equal(body.contents.at(-1)?.parts[0]?.functionResponse?.response.success, true);
    return gemini("A sourced fact from the fixture source.");
  });
  try { assert.equal((await request("/api/chat/send", owner, { message: "Search the web", web_tools: true })).status, 200); }
  finally { fetch.mock.restore(); }
});

test("regeneration only replaces the latest assistant response without adding a turn", async () => {
  const latest = (await pool.query("SELECT id FROM messages WHERE conversation_id=$1 ORDER BY id DESC LIMIT 1", [conversation])).rows[0].id;
  const before = (await pool.query("SELECT COUNT(*)::int AS count FROM messages WHERE conversation_id=$1", [conversation])).rows[0].count;
  const fetch = providers(() => gemini("Regenerated answer"));
  try {
    assert.equal((await request("/api/chat/regenerate", owner, { conversation_id: conversation, message_id: latest, web_tools: false })).status, 200);
    assert.equal((await pool.query("SELECT content FROM messages WHERE id=$1", [latest])).rows[0].content, "Regenerated answer");
    assert.equal((await pool.query("SELECT COUNT(*)::int AS count FROM messages WHERE conversation_id=$1", [conversation])).rows[0].count, before);
    assert.equal((await request("/api/chat/regenerate", owner, { conversation_id: conversation, message_id: latest - 1, web_tools: false })).status, 409);
  } finally { fetch.mock.restore(); }
});

test("concurrent replies to the same snapshot cannot overwrite conversation context", async () => {
  let arrived = 0, release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const fetch = providers(async () => { if (++arrived === 2) release(); await pending; return gemini("Concurrent answer"); });
  try {
    const responses = await Promise.all([request("/api/chat/send", owner, { message: "First concurrent turn", conversation_id: conversation, web_tools: false }), request("/api/chat/send", owner, { message: "Second concurrent turn", conversation_id: conversation, web_tools: false })]);
    assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
  } finally { release(); fetch.mock.restore(); }
});

test("streaming sends deltas before persistence and commits only the complete result", async () => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  const fetch = providers(() => new Response(new ReadableStream<Uint8Array>({ async start(controller) {
    controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: "First " }] } }] })}\n\n`));
    await pending;
    controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: "second" }] } }] })}\n\n`)); controller.close();
  } }), { headers: { "Content-Type": "text/event-stream" } }));
  try {
    const before = (await pool.query("SELECT COUNT(*)::int AS count FROM messages")).rows[0].count;
    const response = await request("/api/chat/stream", owner, { message: "Stream this answer", web_tools: false });
    assert.equal(response.headers.get("content-type")?.startsWith("text/event-stream"), true);
    const reader = response.body!.getReader();
    const first = await reader.read();
    let output = new TextDecoder().decode(first.value);
    assert.match(output, /First /);
    assert.equal((await pool.query("SELECT COUNT(*)::int AS count FROM messages")).rows[0].count, before);
    release();
    while (true) { const part = await reader.read(); if (part.done) break; output += new TextDecoder().decode(part.value); }
    assert.match(output, /completed/); assert.match(output, /First second/);
    assert.equal((await pool.query("SELECT COUNT(*)::int AS count FROM messages")).rows[0].count, before + 2);
  } finally { release(); fetch.mock.restore(); }
});

test("document ingestion is deduplicated and retrieval is isolated by account", async () => {
  const fetch = providers(() => Response.json({ embeddings: [{ values: Array(768).fill(.01) }] }));
  try {
    for (let index = 0; index < 2; index++) {
      const form = new FormData(); form.set("conversation_id", String(conversation)); form.set("file", new Blob(["The launch codeword is ORBIT."], { type: "text/plain" }), "reference.txt");
      const response = await nativeFetch(`${base}/api/rag/upload`, { method: "POST", headers: { Authorization: `Bearer ${owner}` }, body: form });
      assert.equal(response.status, 201);
      assert.equal(((await response.json()) as { status: string }).status, index ? "already_indexed" : "indexed");
    }
    assert.equal((await pool.query("SELECT COUNT(*)::int AS count FROM rag_chunks")).rows[0].count, 1);
    const { retrieveContext } = await import("../../src/modules/knowledge/rag.service.js");
    assert.match(await retrieveContext(ownerId, conversation, "What is the launch codeword?"), /ORBIT/);
    assert.equal(await retrieveContext(ownerId + 1, conversation, "launch codeword"), "");
    assert.equal((await request(`/api/rag/documents?conversation_id=${conversation}`, other)).status, 404);
  } finally { fetch.mock.restore(); }
});

test("Google callback is public but requires browser-bound single-use state and stores encrypted tokens", async () => {
  const previous = { googleClientId: env.googleClientId, googleClientSecret: env.googleClientSecret, oauthEncryptionKey: env.oauthEncryptionKey };
  Object.assign(env, { googleClientId: "fixture-client", googleClientSecret: "fixture-secret", oauthEncryptionKey: Buffer.alloc(32, 11).toString("base64url") });
  const fetch = providers((url) => url.includes("oauth2.googleapis.com/token") ? Response.json({ access_token: "fixture-access-token", refresh_token: "fixture-refresh-token", expires_in: 3600, scope: "openid email" }) : Response.json({ email: "google@example.invalid" }));
  try {
    assert.equal((await request("/api/integrations/google/callback")).status, 400);
    const connected = await request("/api/integrations/google/connect-url", owner);
    assert.equal(connected.status, 200);
    const url = new URL(((await connected.json()) as { url: string }).url);
    const state = url.searchParams.get("state")!;
    const cookie = connected.headers.get("set-cookie")!.split(";")[0];
    const callback = `${base}/api/integrations/google/callback?code=fixture-code&state=${encodeURIComponent(state)}`;
    assert.equal((await nativeFetch(callback, { redirect: "manual" })).status, 400);
    assert.equal((await nativeFetch(callback, { headers: { Cookie: cookie }, redirect: "manual" })).status, 302);
    assert.equal((await nativeFetch(callback, { headers: { Cookie: cookie }, redirect: "manual" })).status, 400);
    const row = (await pool.query("SELECT access_token_enc FROM oauth_tokens WHERE user_id=$1", [ownerId])).rows[0];
    assert.ok(row.access_token_enc.startsWith("v1.")); assert.notEqual(row.access_token_enc, "fixture-access-token");
  } finally { fetch.mock.restore(); Object.assign(env, previous); }
});

test("blocking takes effect for existing sessions and admin accounts cannot be deleted", async () => {
  await pool.query("UPDATE users SET role='ADMIN' WHERE id=$1", [ownerId]);
  const response = await request(`/api/admin/users/${ownerId}`, owner, {}, "DELETE");
  assert.equal(response.status, 404);
  await pool.query("UPDATE users SET is_active=FALSE WHERE id=$1", [ownerId + 1]);
  assert.equal((await request("/api/auth/me", other)).status, 401);
});
