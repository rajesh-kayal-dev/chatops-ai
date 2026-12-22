import { randomUUID, createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { Pool } from "pg";
import { env } from "../src/config/env.js";

// Opt-in real-provider verification with synthetic data only. No existing user
// records or Google mail/calendar/Drive content are read or written.
const suffix = randomUUID().replace(/-/g, "");
const schema = `chatops_live_${suffix}`;
const administration = new Pool({ connectionString: env.databaseUrl });
const report: Record<string, unknown> = {};
let server: Server | undefined, pool: Pool | undefined;
let base = "", token = "", userId = 0, createdAvatar = false;
const avatarFolder = `chatops_verification_${suffix}`;
function record(feature: string, result: unknown) { report[feature] = result; console.log(JSON.stringify({ feature, result })); }
async function api(path: string, body?: object) {
  return fetch(`${base}${path}`, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(180_000) });
}
async function main() {
  const connection = await administration.connect();
  try {
    await connection.query(`CREATE SCHEMA ${schema}`); await connection.query(`SET search_path TO ${schema}`);
    for (const file of ["001_initial.sql", "002_schema_indexes.sql", "004_identity_indexes.sql"]) await connection.query(await readFile(new URL(`../src/database/migrations/${file}`, import.meta.url), "utf8"));
  } finally { connection.release(); }
  process.env.PGOPTIONS = `-c search_path=${schema}`;
  ({ pool } = await import("../src/database/pool.js"));
  const { app } = await import("../src/app.js");
  server = app.listen(0, "127.0.0.1");
  if (!server.listening) await new Promise<void>((resolve) => server!.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const email = `verification-${suffix}@example.invalid`;
  const password = randomUUID();
  const registered = await api("/api/auth/register", { name: "Synthetic Verification", email, password });
  if (!registered.ok) throw new Error("Synthetic account setup failed.");
  userId = ((await registered.json()) as { id: number }).id;
  const login = await api("/api/auth/login", { email, password });
  token = ((await login.json()) as { access_token: string }).access_token;
  if (!token) throw new Error("Synthetic login failed.");
  record("authentication", { verified: true });

  let conversation = 0;
  try {
    const first = await api("/api/chat/send", { message: "Remember the synthetic verification codeword ORBIT. Reply briefly.", web_tools: false });
    if (!first.ok) throw new Error(`HTTP ${first.status}`);
    const initial = await first.json() as { conversation_id: number; response: string };
    conversation = initial.conversation_id;
    const response = await api("/api/chat/stream", { conversation_id: conversation, message: "What codeword did I ask you to remember? Reply in a short sentence.", web_tools: false });
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    const { sseData } = await import("@chatops/ai-core");
    let deltas = 0, remembered = false, completed = false;
    for await (const data of sseData(response.body)) {
      const event = JSON.parse(data) as { type: string; response?: string; error?: string };
      if (event.type === "delta") deltas++;
      if (event.type === "error") throw new Error(event.error ?? "Stream failed");
      if (event.type === "completed") { completed = true; remembered = /ORBIT/i.test(event.response ?? ""); }
    }
    record("chat_context_stream", { verified: Boolean(initial.response.trim() && completed && remembered && deltas), deltaEvents: deltas, persistedMessages: (await pool.query("SELECT COUNT(*)::int AS count FROM messages WHERE conversation_id=$1", [conversation])).rows[0].count });
  } catch (error) { record("chat_context_stream", { verified: false, reason: error instanceof Error ? error.message : "Request failed" }); }

  if (conversation) {
    try {
      const form = new FormData(); form.set("conversation_id", String(conversation)); form.set("file", new Blob(["Synthetic project ORBIT opens on 2031-05-17. The project budget is twelve credits."], { type: "text/plain" }), "verification.txt");
      const uploaded = await fetch(`${base}/api/rag/upload`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form, signal: AbortSignal.timeout(180_000) });
      if (!uploaded.ok) throw new Error(`Upload HTTP ${uploaded.status}`);
      const info = await uploaded.json() as { embedding_status?: string; chunks: number };
      const answer = await api("/api/chat/send", { conversation_id: conversation, message: "When does the synthetic project open? Cite the uploaded document.", web_tools: false });
      if (!answer.ok) throw new Error(`Answer HTTP ${answer.status}`);
      const result = await answer.json() as { response: string };
      record("rag", { verified: /2031|May 17|17 May/i.test(result.response) && /verification\.txt/.test(result.response), embeddingStatus: info.embedding_status, chunks: info.chunks });
    } catch (error) { record("rag", { verified: false, reason: error instanceof Error ? error.message : "Request failed" }); }
  }

  const { findTool } = await import("../src/modules/agents/tools.js");
  const plan: [string, Record<string, unknown>][] = [
    ["web_search", { query: "site:nodejs.org official Node.js documentation" }],
    ["movie_search", { movie_title: "Inception" }], ["movie_details", { movie_title: "Inception" }], ["movie_credits", { movie_title: "Inception" }], ["movie_videos", { movie_title: "Inception" }],
    ["now_playing_movies", {}], ["popular_movies", {}], ["upcoming_movies", {}], ["malayalam_latest_movies", {}], ["malayalam_popular_movies", {}], ["malayalam_top_rated_movies", {}], ["filtered_movies", { language_code: "en", category: "popular" }],
    ["bookmyshow_movie_redirect", { movie_title: "Inception" }],
    ["search_hotels", { city: "Kochi" }], ["search_restaurants", { location: "Kochi", cuisine: "Kerala" }], ["search_trains", { origin: "Kochi", destination: "Bengaluru" }], ["search_buses", { origin: "Kochi", destination: "Bengaluru" }],
  ];
  if (env.duffelToken.startsWith("duffel_test_")) plan.push(["flight_search", { origin: "COK", destination: "DXB", departure_date: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10) }]);
  else record("flight_search", { verified: false, blocked: "A sandbox Duffel token is required for automated verification." });
  let index = 0;
  await Promise.all(Array.from({ length: 3 }, async () => {
    while (index < plan.length) {
      const [name, args] = plan[index++];
      try { const result = await findTool(name).execute(args, { userId }); record(name, { verified: result.success === true || result.ok === true, resultCount: Array.isArray(result.results) ? result.results.length : Array.isArray(result.offers) ? result.offers.length : undefined, error: result.success === false ? result.error : undefined }); }
      catch { record(name, { verified: false, reason: "Provider request failed." }); }
    }
  }));

  try {
    const response = await api("/api/voice/tts", { text: "Hello from ChatOps. This is a synthetic audio verification." });
    if (!response.ok) throw new Error(`TTS HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    const mime = response.headers.get("content-type")?.split(";")[0] ?? "audio/wav";
    const wav = mime === "audio/wav" && bytes.toString("ascii", 0, 4) === "RIFF";
    await writeFile(new URL("../../../tmp/chatops-live-audio.wav", import.meta.url), bytes);
    record("voice_tts", { verified: wav || mime === "audio/mpeg", bytes: bytes.length, mime });
    const form = new FormData(); form.set("audio", new Blob([new Uint8Array(bytes)], { type: mime }), "synthetic-voice.wav");
    const transcribed = await fetch(`${base}/api/voice/stt`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form, signal: AbortSignal.timeout(180_000) });
    if (!transcribed.ok) throw new Error(`STT HTTP ${transcribed.status}`);
    const result = await transcribed.json() as { transcript: string };
    record("voice_stt", { verified: /chat\s*ops|synthetic/i.test(result.transcript) });
  } catch (error) { record("voice", { verified: false, reason: error instanceof Error ? error.message : "Request failed" }); }

  try {
    env.cloudinaryFolder = avatarFolder;
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/i8AAAAASUVORK5CYII=", "base64");
    const form = new FormData(); form.set("file", new Blob([png], { type: "image/png" }), "synthetic.png");
    const response = await fetch(`${base}/api/auth/profile/avatar`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form, signal: AbortSignal.timeout(45_000) });
    if (!response.ok) throw new Error(`Avatar HTTP ${response.status}`);
    createdAvatar = true;
    const user = await response.json() as { avatar_url?: string };
    record("cloudinary_avatar", { verified: Boolean(user.avatar_url?.startsWith("https://")) });
  } catch (error) { record("cloudinary_avatar", { verified: false, reason: error instanceof Error ? error.message : "Request failed" }); }
  record("google_workspace", { verified: false, blocked: "Consenting Google account connection is required; no private mail, calendar or Drive actions were attempted." });
}

main().catch(() => { record("setup", { verified: false, reason: "Live verification setup failed." }); process.exitCode = 1; }).finally(async () => {
  if (createdAvatar) {
    const timestamp = String(Math.floor(Date.now() / 1000)), publicId = `${avatarFolder}/user_${userId}`;
    const signature = createHash("sha1").update(`public_id=${publicId}&timestamp=${timestamp}${env.cloudinarySecret}`).digest("hex");
    try {
      const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudinaryCloud)}/image/destroy`, { method: "POST", body: new URLSearchParams({ public_id: publicId, timestamp, signature, api_key: env.cloudinaryKey }), signal: AbortSignal.timeout(20_000) });
      record("synthetic_avatar_cleanup", { verified: response.ok });
    } catch { record("synthetic_avatar_cleanup", { verified: false }); }
  }
  if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
  if (pool) await pool.end();
  if (/^chatops_live_[a-f0-9]{32}$/.test(schema)) await administration.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await administration.end();
  await writeFile(new URL("../../../tmp/live-verification.json", import.meta.url), JSON.stringify(report, null, 2));
});
