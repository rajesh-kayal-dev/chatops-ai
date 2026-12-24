import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../../config/env.js";
import { pool } from "../../database/pool.js";
import { requireAuth, AuthedRequest } from "../../middleware/auth.js";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import { createHash } from "node:crypto";
import { HttpError } from "../../middleware/errors.js";
import {
  GOOGLE_AUTH_COOKIE,
  authenticateWithGoogleCode,
  buildGoogleAuthUrl,
  consumeGoogleExchangeCode,
  googleAuthCookieOptions,
  isGoogleAuthConfigured,
  signAccessToken,
  verifyGoogleAuthState,
} from "./auth.service.js";

export const authRouter = Router();

const email = z.string().trim().email().max(255).transform((value) => value.toLowerCase());
const password = z.string().min(6).refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password exceeds 72 UTF-8 bytes.");
const credentials = z.object({ email, password });
const authLimit = rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false, message: { detail: "Too many authentication attempts. Try again later." } });
authRouter.use(["/login", "/register"], authLimit);

authRouter.post("/register", async (req, res, next) => {
  try {
    const body = credentials.extend({ name: z.string().trim().min(2).max(100), phone: z.string().trim().max(30).optional() }).parse(req.body);
    const existing = await pool.query("SELECT id FROM users WHERE LOWER(email)=LOWER($1)", [body.email]);
    if (existing.rowCount) return res.status(409).json({ detail: "Email is already registered" });
    const passwordHash = await bcrypt.hash(body.password, 12);
    const result = await pool.query(
      "INSERT INTO users(name,email,phone,password_hash) VALUES($1,$2,$3,$4) RETURNING id,name,email,phone,avatar_url,role,is_active,created_at",
      [body.name, body.email.trim().toLowerCase(), body.phone ?? null, passwordHash],
    );
    res.status(201).json(result.rows[0]);
  } catch (error) { next(error); }
});

const profileColumns = "id,name,email,phone,avatar_url,role,is_active,created_at";
authRouter.patch("/profile", requireAuth, async (req: AuthedRequest, res) => {
  const body = z.object({ name: z.string().trim().min(2).max(100).optional(), email: email.optional(), phone: z.string().trim().max(30).nullable().optional(), avatar_url: z.string().url().max(2048).refine((value) => value.startsWith("https://"), "Use an HTTPS avatar URL.").nullable().optional() }).parse(req.body);
  const keys = Object.keys(body) as (keyof typeof body)[];
  if (!keys.length) throw new HttpError(400, "Provide at least one profile field.");
  const values: unknown[] = keys.map((key) => body[key]);
  values.push(req.user!.id);
  // Keys come exclusively from the validated, fixed schema above.
  const result = await pool.query(`UPDATE users SET ${keys.map((key, index) => `${key}=$${index + 1}`).join(",")} WHERE id=$${values.length} RETURNING ${profileColumns}`, values);
  res.json(result.rows[0]);
});

const avatarUpload = multer({ limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
authRouter.post("/profile/avatar", requireAuth, avatarUpload.single("file"), async (req: AuthedRequest, res) => {
  const file = req.file;
  if (!file || !["image/png", "image/jpeg", "image/webp"].includes(file.mimetype)) throw new HttpError(400, "Upload a PNG, JPEG or WEBP image up to 5 MB.");
  if (!env.cloudinaryCloud || !env.cloudinaryKey || !env.cloudinarySecret) throw new HttpError(503, "Cloudinary is not configured.");
  const timestamp = String(Math.floor(Date.now() / 1000));
  const params = { folder: env.cloudinaryFolder, overwrite: "true", public_id: `user_${req.user!.id}`, timestamp };
  const signingText = Object.entries(params).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => `${key}=${value}`).join("&");
  const signature = createHash("sha1").update(signingText + env.cloudinarySecret).digest("hex");
  const form = new FormData();
  for (const [key, value] of Object.entries(params)) form.set(key, value);
  form.set("api_key", env.cloudinaryKey);
  form.set("signature", signature);
  form.set("file", new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }), file.originalname);
  const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudinaryCloud)}/image/upload`, { method: "POST", body: form, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({})) as { error?: { message?: string } };
    const message = detail.error?.message?.toLowerCase() ?? "";
    const category = /signature/.test(message) ? "signature_rejected" : /api.key|credential/.test(message) ? "credentials_rejected" : /image|png|jpeg|webp/.test(message) ? "image_rejected" : /timestamp|stale/.test(message) ? "clock_skew" : "provider_rejected";
    throw new HttpError(502, `Cloudinary upload failed (HTTP ${response.status}, ${category}).`);
  }
  const result = await response.json() as { secure_url?: string };
  if (!result.secure_url?.startsWith("https://")) throw new HttpError(502, "Cloudinary returned no secure image URL.");
  const user = await pool.query(`UPDATE users SET avatar_url=$1 WHERE id=$2 RETURNING ${profileColumns}`, [result.secure_url, req.user!.id]);
  res.json(user.rows[0]);
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const body = credentials.parse(req.body);
    const result = await pool.query("SELECT * FROM users WHERE LOWER(email)=LOWER($1)", [body.email]);
    const user = result.rows[0];
    if (!user || !await bcrypt.compare(body.password, user.password_hash) || !user.is_active) {
      return res.status(401).json({ detail: "Invalid credentials" });
    }
    const accessToken = signAccessToken(user);
    res.json({ access_token: accessToken, token_type: "bearer", user: { id: user.id, name: user.name, email: user.email, avatar_url: user.avatar_url, role: user.role } });
  } catch (error) { next(error); }
});

authRouter.get("/me", requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const result = await pool.query("SELECT id,name,email,phone,avatar_url,role,is_active,created_at FROM users WHERE id=$1", [req.user?.id]);
    if (!result.rowCount) return res.status(404).json({ detail: "User not found" });
    res.json(result.rows[0]);
  } catch (error) { next(error); }
});

/* Google OAuth Sign-In */
authRouter.get("/google/url", (_req, res) => {
  if (!isGoogleAuthConfigured()) {
    return res.status(503).json({ detail: "Google sign-in is not configured on the server." });
  }
  const { url, nonce } = buildGoogleAuthUrl();
  res.cookie(GOOGLE_AUTH_COOKIE, nonce, googleAuthCookieOptions);
  res.json({ url });
});

authRouter.get("/google/callback", async (req, res) => {
  const cookies = Object.fromEntries(
    (req.headers.cookie ?? "")
      .split(";")
      .map((item) => item.trim().split("=").map(decodeURIComponent))
  );
  try {
    if (req.query.error) {
      res.clearCookie(GOOGLE_AUTH_COOKIE, googleAuthCookieOptions);
      return res.redirect(`${env.frontendUrl}/?auth_error=google_denied`);
    }
    const state = z.string().min(1).max(4096).parse(req.query.state);
    const code = z.string().min(1).max(4096).parse(req.query.code);
    verifyGoogleAuthState(state, cookies[GOOGLE_AUTH_COOKIE]);
    res.clearCookie(GOOGLE_AUTH_COOKIE, googleAuthCookieOptions);
    const exchangeCode = await authenticateWithGoogleCode(code);
    res.redirect(`${env.frontendUrl}/?auth_code=${encodeURIComponent(exchangeCode)}`);
  } catch (error) {
    res.clearCookie(GOOGLE_AUTH_COOKIE, googleAuthCookieOptions);
    const message = error instanceof HttpError ? error.message : "Google sign-in failed.";
    res.redirect(`${env.frontendUrl}/?auth_error=${encodeURIComponent(message)}`);
  }
});

authRouter.post("/google/exchange", (req, res, next) => {
  try {
    const { code } = z.object({ code: z.string().min(1).max(256) }).parse(req.body);
    res.json(consumeGoogleExchangeCode(code));
  } catch (error) { next(error); }
});
