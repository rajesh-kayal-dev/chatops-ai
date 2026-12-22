import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { pool } from "../../database/pool.js";
import { HttpError } from "../../middleware/errors.js";

export const googleScopes = ["openid", "email", "https://www.googleapis.com/auth/gmail.readonly", "https://www.googleapis.com/auth/gmail.compose", "https://www.googleapis.com/auth/calendar.events", "https://www.googleapis.com/auth/drive.readonly"];
export const oauthCookie = "chatops_google_state";
export const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/api/integrations/google", maxAge: 600_000 };
const consumedStates = new Map<string, number>();

function encryptionKey() {
  const key = Buffer.from(env.oauthEncryptionKey, "base64url");
  if (key.length !== 32) throw new HttpError(503, "Google token encryption requires a 32-byte base64url OAUTH_ENCRYPTION_KEY.");
  return key;
}

export function seal(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from("chatops.google.v1"));
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ciphertext.toString("base64url")].join(".");
}

export function unseal(value: string): string {
  if (!value.startsWith("v1.")) throw new HttpError(409, "Reconnect Google to upgrade the stored credentials.");
  try {
    const [, iv, tag, ciphertext] = value.split(".");
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64url"));
    decipher.setAAD(Buffer.from("chatops.google.v1"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
  } catch { throw new HttpError(409, "Stored Google credentials cannot be read. Reconnect Google."); }
}

export function connectUrl(userId: number) {
  if (!env.googleClientId || !env.googleClientSecret) throw new HttpError(503, "Google OAuth is not configured.");
  encryptionKey();
  const nonce = randomUUID();
  const state = jwt.sign({ id: userId, purpose: "google_oauth", nonce }, env.jwtSecret, { algorithm: "HS256", expiresIn: "10m" });
  const params = new URLSearchParams({ client_id: env.googleClientId, redirect_uri: env.googleRedirectUri, response_type: "code", access_type: "offline", prompt: "consent", include_granted_scopes: "true", scope: googleScopes.join(" "), state });
  return { url: `https://accounts.google.com/o/oauth2/v2/auth?${params}`, nonce };
}

export function consumeState(state: string, cookie: string | undefined): number {
  let decoded: jwt.JwtPayload;
  try {
    const value = jwt.verify(state, env.jwtSecret, { algorithms: ["HS256"] });
    if (typeof value !== "object") throw new Error();
    decoded = value;
  } catch { throw new HttpError(400, "Invalid or expired Google sign-in state."); }
  const now = Date.now();
  for (const [nonce, expiry] of consumedStates) if (expiry < now) consumedStates.delete(nonce);
  if (decoded.purpose !== "google_oauth" || !Number.isSafeInteger(decoded.id) || decoded.id <= 0 || !cookie || decoded.nonce !== cookie || consumedStates.has(cookie)) {
    throw new HttpError(400, "Google sign-in state does not match this browser.");
  }
  consumedStates.set(cookie, now + 600_000);
  return decoded.id as number;
}

async function exchange(params: URLSearchParams) {
  const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: params, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new HttpError(502, "Google authentication failed. Reconnect your account.");
  const tokens = await response.json() as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string };
  if (!tokens.access_token) throw new HttpError(502, "Google did not return an access token.");
  return tokens as typeof tokens & { access_token: string };
}

export async function exchangeCode(userId: number, code: string) {
  const user = await pool.query("SELECT id FROM users WHERE id=$1 AND is_active=TRUE", [userId]);
  if (!user.rowCount) throw new HttpError(401, "The account is no longer available.");
  const tokens = await exchange(new URLSearchParams({ code, client_id: env.googleClientId, client_secret: env.googleClientSecret, redirect_uri: env.googleRedirectUri, grant_type: "authorization_code" }));
  const response = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", { headers: { Authorization: `Bearer ${tokens.access_token}` }, signal: AbortSignal.timeout(15_000) });
  const info = response.ok ? await response.json() as { email?: string } : {};
  await pool.query(`INSERT INTO oauth_tokens(user_id,provider,google_email,access_token_enc,refresh_token_enc,scopes,expires_at)
    VALUES($1,'google',$2,$3,$4,$5,NOW()+($6 * INTERVAL '1 second'))
    ON CONFLICT(user_id,provider) DO UPDATE SET google_email=EXCLUDED.google_email,access_token_enc=EXCLUDED.access_token_enc,
    refresh_token_enc=COALESCE(EXCLUDED.refresh_token_enc,oauth_tokens.refresh_token_enc),scopes=EXCLUDED.scopes,expires_at=EXCLUDED.expires_at,updated_at=NOW()`,
  [userId, info.email ?? null, seal(tokens.access_token), tokens.refresh_token ? seal(tokens.refresh_token) : null, tokens.scope ?? "", tokens.expires_in ?? 3600]);
}

export async function googleStatus(userId: number) {
  const result = await pool.query<{ google_email: string | null; access_token_enc: string; refresh_token_enc: string | null; scopes: string | null; expires_at: Date | null }>("SELECT google_email,access_token_enc,refresh_token_enc,scopes,expires_at FROM oauth_tokens WHERE user_id=$1 AND provider='google'", [userId]);
  const row = result.rows[0];
  const supported = Boolean(row?.access_token_enc.startsWith("v1.") && (!row.refresh_token_enc || row.refresh_token_enc.startsWith("v1.")));
  const connected = Boolean(row && supported && (row.refresh_token_enc || (row.expires_at && new Date(row.expires_at).getTime() > Date.now())));
  return { configured: Boolean(env.googleClientId && env.googleClientSecret && env.oauthEncryptionKey), connected, email: row?.google_email ?? null, scopes: row?.scopes?.split(/\s+/).filter(Boolean) ?? [], reconnect_required: Boolean(row && !connected) };
}

export async function googleAccessToken(userId: number) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query("SELECT access_token_enc,refresh_token_enc,expires_at FROM oauth_tokens WHERE user_id=$1 AND provider='google' FOR UPDATE", [userId]);
    const row = result.rows[0];
    if (!row) throw new HttpError(409, "Connect Google Workspace from Plugins first.");
    if (row.expires_at && new Date(row.expires_at).getTime() > Date.now() + 60_000) {
      const token = unseal(row.access_token_enc);
      await client.query("COMMIT");
      return token;
    }
    if (!row.refresh_token_enc) throw new HttpError(409, "Reconnect Google Workspace to refresh access.");
    const tokens = await exchange(new URLSearchParams({ refresh_token: unseal(row.refresh_token_enc), client_id: env.googleClientId, client_secret: env.googleClientSecret, grant_type: "refresh_token" }));
    await client.query("UPDATE oauth_tokens SET access_token_enc=$1,expires_at=NOW()+($2 * INTERVAL '1 second'),updated_at=NOW() WHERE user_id=$3 AND provider='google'", [seal(tokens.access_token), tokens.expires_in ?? 3600, userId]);
    await client.query("COMMIT");
    return tokens.access_token;
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

export async function googleRequest(userId: number, url: string, options: RequestInit = {}) {
  const token = await googleAccessToken(userId);
  const response = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...options.headers, Authorization: `Bearer ${token}` }, signal: options.signal ?? AbortSignal.timeout(20_000) });
  if (!response.ok) throw new HttpError(response.status === 401 || response.status === 403 ? 409 : 502, "Google could not complete this action. Check consent and account permissions.");
  return response;
}
