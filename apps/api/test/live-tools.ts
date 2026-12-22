import { createHash } from "node:crypto";
import { findTool } from "../src/modules/agents/tools.js";
import { env } from "../src/config/env.js";
import { deflateSync } from "node:zlib";

// Narrow rerun for provider failures; no database rows or existing assets touched.
for (const [name, args] of [
  ["movie_search", { movie_title: "Inception" }], ["movie_details", { movie_title: "Inception" }], ["now_playing_movies", {}], ["popular_movies", {}],
] as [string, Record<string, unknown>][]) {
  const result = await findTool(name).execute(args, { userId: 0 });
  console.log(JSON.stringify({ feature: name, verified: result.success === true, error: result.error }));
}

function chunk(name: string, data: Buffer) {
  const type = Buffer.from(name), header = Buffer.alloc(4), checksum = Buffer.alloc(4);
  header.writeUInt32BE(data.length);
  let crc = 0xffffffff;
  for (const byte of Buffer.concat([type, data])) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); }
  checksum.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([header, type, data, checksum]);
}
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 6;
const png = Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(Buffer.from([0,0,0,0,0]))), chunk("IEND", Buffer.alloc(0))]);
const publicId = `chatops_verification_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
const timestamp = String(Math.floor(Date.now() / 1000));
const signature = createHash("sha1").update(`public_id=${publicId}&timestamp=${timestamp}${env.cloudinarySecret}`).digest("hex");
const form = new FormData(); form.set("file", new Blob([new Uint8Array(png)], { type: "image/png" }), "synthetic.png"); form.set("public_id", publicId); form.set("timestamp", timestamp); form.set("signature", signature); form.set("api_key", env.cloudinaryKey);
const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudinaryCloud)}/image/upload`, { method: "POST", body: form, signal: AbortSignal.timeout(30_000) });
if (!response.ok) {
  const data = await response.json() as { error?: { message?: string } };
  const message = data.error?.message?.toLowerCase() ?? "";
  const category = /signature/.test(message) ? "signature_rejected" : /api.key|credential/.test(message) ? "credentials_rejected" : /image|png/.test(message) ? "image_rejected" : /timestamp|stale/.test(message) ? "clock_skew" : "provider_rejected";
  console.log(JSON.stringify({ feature: "cloudinary", verified: false, status: response.status, category }));
} else {
  console.log(JSON.stringify({ feature: "cloudinary", verified: true }));
  const cleanupTime = String(Math.floor(Date.now() / 1000));
  const cleanupSignature = createHash("sha1").update(`public_id=${publicId}&timestamp=${cleanupTime}${env.cloudinarySecret}`).digest("hex");
  const cleanup = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudinaryCloud)}/image/destroy`, { method: "POST", body: new URLSearchParams({ public_id: publicId, timestamp: cleanupTime, signature: cleanupSignature, api_key: env.cloudinaryKey }), signal: AbortSignal.timeout(20_000) });
  console.log(JSON.stringify({ feature: "synthetic_asset_cleanup", verified: cleanup.ok }));
}
