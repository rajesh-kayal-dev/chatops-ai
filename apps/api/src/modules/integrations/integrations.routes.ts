import { Router } from "express";
import { z } from "zod";
import { env } from "../../config/env.js";
import { pool } from "../../database/pool.js";
import { AuthedRequest, requireAuth } from "../../middleware/auth.js";
import { connectUrl, consumeState, cookieOptions, exchangeCode, googleStatus, oauthCookie } from "./google.service.js";

export const integrationsRouter = Router();
// A provider redirect authenticates purpose-bound browser state, not a bearer header.
integrationsRouter.get("/google/callback", async (req, res, next) => {
  try {
    const cookies = Object.fromEntries((req.headers.cookie ?? "").split(";").map((item) => item.trim().split("=").map(decodeURIComponent)));
    const userId = consumeState(z.string().min(1).max(4096).parse(req.query.state), cookies[oauthCookie]);
    res.clearCookie(oauthCookie, cookieOptions);
    if (req.query.error) return res.redirect(`${env.frontendUrl}/?google_oauth=denied`);
    await exchangeCode(userId, z.string().min(1).max(4096).parse(req.query.code));
    res.redirect(`${env.frontendUrl}/?google_oauth=connected`);
  } catch (error) { next(error); }
});
integrationsRouter.use(requireAuth);
integrationsRouter.get("/google/status", async (req: AuthedRequest, res) => res.json(await googleStatus(req.user!.id)));
integrationsRouter.get(["/google/connect", "/google/connect-url"], (req: AuthedRequest, res) => {
  const { url, nonce } = connectUrl(req.user!.id);
  res.cookie(oauthCookie, nonce, cookieOptions);
  res.json({ url, auth_url: url });
});
integrationsRouter.post("/google/disconnect", async (req: AuthedRequest, res) => {
  await pool.query("DELETE FROM oauth_tokens WHERE user_id=$1 AND provider='google'", [req.user!.id]);
  res.status(204).end();
});
integrationsRouter.get("/capabilities", (_req, res) => res.json({
  gemini: Boolean(env.geminiApiKey), tavily: Boolean(env.tavilyApiKey), tmdb: Boolean(env.tmdbToken), duffel: Boolean(env.duffelToken),
  google: Boolean(env.googleClientId && env.googleClientSecret && env.oauthEncryptionKey),
  cloudinary: Boolean(env.cloudinaryCloud && env.cloudinaryKey && env.cloudinarySecret),
}));
