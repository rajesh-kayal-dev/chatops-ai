import { Router } from "express";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { pool } from "../../database/pool.js";
import { AuthedRequest, requireAuth } from "../../middleware/auth.js";

export const integrationsRouter = Router();
integrationsRouter.use(requireAuth);

integrationsRouter.get("/google/status", async (req: AuthedRequest, res, next) => {
  try {
    const result = await pool.query("SELECT google_email FROM oauth_tokens WHERE user_id=$1 AND provider='google'", [req.user!.id]);
    res.json({ provider: "google", configured: Boolean(env.googleClientId && env.googleClientSecret), connected: Boolean(result.rowCount), email: result.rows[0]?.google_email ?? null });
  } catch (error) { next(error); }
});

integrationsRouter.get("/google/connect-url", (req: AuthedRequest, res) => {
  if (!env.googleClientId || !env.googleClientSecret) return res.status(501).json({ detail: "Google OAuth adapter requires GOOGLE_CLIENT_ID/SECRET/REDIRECT_URI configuration" });
  const state = jwt.sign({ id: req.user!.id }, env.jwtSecret, { expiresIn: "10m" });
  const params = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: env.googleRedirectUri,
    response_type: "code",
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: "consent",
    state,
    scope: "openid email https://www.googleapis.com/auth/gmail.modify https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/drive.readonly",
  });
  res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` });
});

integrationsRouter.get("/google/callback", async (req, res, next) => {
  try {
    const code = String(req.query.code ?? "");
    const decoded = jwt.verify(String(req.query.state ?? ""), env.jwtSecret) as { id: number };
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code, client_id: env.googleClientId, client_secret: env.googleClientSecret,
        redirect_uri: env.googleRedirectUri, grant_type: "authorization_code",
      }),
    });
    if (!response.ok) return res.status(502).json({ detail: "Google OAuth exchange failed" });
    const tokens = await response.json() as { access_token: string; refresh_token?: string; scope?: string; expires_in?: number };
    await pool.query(
      `INSERT INTO oauth_tokens(user_id,provider,access_token_enc,refresh_token_enc,scopes,expires_at)
       VALUES($1,'google',$2,$3,$4,NOW() + ($5 * INTERVAL '1 second'))
       ON CONFLICT(user_id,provider) DO UPDATE SET access_token_enc=EXCLUDED.access_token_enc,
       refresh_token_enc=COALESCE(EXCLUDED.refresh_token_enc,oauth_tokens.refresh_token_enc), scopes=EXCLUDED.scopes,
       expires_at=EXCLUDED.expires_at,updated_at=NOW()`,
      [decoded.id, tokens.access_token, tokens.refresh_token ?? null, tokens.scope ?? null, tokens.expires_in ?? 3600],
    );
    res.redirect(`${env.frontendUrl}?google_connected=1`);
  } catch (error) { next(error); }
});

integrationsRouter.post("/google/disconnect", async (req: AuthedRequest, res, next) => {
  try {
    await pool.query("DELETE FROM oauth_tokens WHERE user_id=$1 AND provider='google'", [req.user!.id]);
    res.status(204).send();
  } catch (error) { next(error); }
});
