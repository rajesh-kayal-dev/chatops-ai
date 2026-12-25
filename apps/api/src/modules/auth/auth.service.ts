import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomBytes, timingSafeEqual } from "node:crypto";
import type { CookieOptions } from "express";
import { env } from "../../config/env.js";
import { pool } from "../../database/pool.js";
import { HttpError } from "../../middleware/errors.js";

export const GOOGLE_AUTH_COOKIE = "chatops_google_auth_state";

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  avatar_url?: string | null;
  role: "USER" | "ADMIN";
}

interface PendingExchange {
  accessToken: string;
  user: PublicUser;
  expiresAt: number;
}

const pendingExchanges = new Map<string, PendingExchange>();

const isProduction = process.env.NODE_ENV === "production";

export const googleAuthCookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: isProduction ? "none" : "lax",
  secure: isProduction,
  path: "/api/auth/google/callback",
  maxAge: 10 * 60 * 1000,
};

export function signAccessToken(user: { id: number; role: string }): string {
  return jwt.sign({ id: user.id, role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as jwt.SignOptions["expiresIn"],
  });
}

export function isGoogleAuthConfigured(): boolean {
  return Boolean(env.googleClientId && env.googleClientSecret);
}

export function buildGoogleAuthUrl(): { url: string; nonce: string } {
  if (!isGoogleAuthConfigured()) {
    throw new HttpError(503, "Google sign-in is not configured on the server.");
  }
  const nonce = randomBytes(24).toString("hex");
  const state = jwt.sign(
    { purpose: "google_auth_login", nonce },
    env.jwtSecret,
    { expiresIn: "10m" }
  );
  const params = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: env.googleLoginRedirectUri,
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    prompt: "select_account",
    state,
  });
  return {
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    nonce,
  };
}

export function verifyGoogleAuthState(state: string, cookieNonce?: string): void {
  if (!cookieNonce) {
    throw new HttpError(400, "Missing OAuth state cookie.");
  }
  let payload: unknown;
  try {
    payload = jwt.verify(state, env.jwtSecret, { algorithms: ["HS256"] });
  } catch {
    throw new HttpError(400, "Invalid or expired OAuth state.");
  }
  if (
    typeof payload !== "object" ||
    payload === null ||
    (payload as { purpose?: unknown }).purpose !== "google_auth_login" ||
    typeof (payload as { nonce?: unknown }).nonce !== "string"
  ) {
    throw new HttpError(400, "Invalid OAuth state payload.");
  }
  const expected = Buffer.from((payload as { nonce: string }).nonce, "utf8");
  const actual = Buffer.from(cookieNonce, "utf8");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    throw new HttpError(400, "OAuth state mismatch.");
  }
}

export async function authenticateWithGoogleCode(code: string): Promise<string> {
  if (!isGoogleAuthConfigured()) {
    throw new HttpError(503, "Google sign-in is not configured.");
  }

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.googleClientId,
      client_secret: env.googleClientSecret,
      redirect_uri: env.googleLoginRedirectUri,
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!tokenRes.ok) {
    throw new HttpError(502, "Failed to exchange Google authorization code.");
  }
  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    throw new HttpError(502, "Google returned no access token.");
  }

  const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!profileRes.ok) {
    throw new HttpError(502, "Failed to fetch Google user profile.");
  }
  const profile = (await profileRes.json()) as {
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
  };

  const email = profile.email?.trim().toLowerCase();
  if (!email || !profile.email_verified) {
    throw new HttpError(400, "Google account must have a verified email address.");
  }

  const displayName = (profile.name?.trim() || email.split("@")[0] || "ChatOps User").slice(0, 100);
  const avatarUrl =
    profile.picture && profile.picture.startsWith("https://") ? profile.picture : null;

  const existing = await pool.query<PublicUser & { is_active: boolean }>(
    "SELECT id, name, email, phone, avatar_url, role, is_active FROM users WHERE LOWER(email)=LOWER($1)",
    [email]
  );

  let user: PublicUser;
  if (existing.rowCount) {
    const row = existing.rows[0];
    if (!row.is_active) {
      throw new HttpError(403, "This account has been deactivated.");
    }
    if (!row.avatar_url && avatarUrl) {
      await pool.query("UPDATE users SET avatar_url=$1 WHERE id=$2", [avatarUrl, row.id]);
      row.avatar_url = avatarUrl;
    }
    user = {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      avatar_url: row.avatar_url,
      role: row.role,
    };
  } else {
    const randomPasswordHash = await bcrypt.hash(randomBytes(32).toString("hex"), 12);
    const inserted = await pool.query<PublicUser>(
      "INSERT INTO users(name, email, avatar_url, password_hash) VALUES($1, $2, $3, $4) RETURNING id, name, email, phone, avatar_url, role",
      [displayName, email, avatarUrl, randomPasswordHash]
    );
    user = inserted.rows[0];
  }

  const accessToken = signAccessToken(user);
  const exchangeCode = randomBytes(24).toString("hex");
  const now = Date.now();
  for (const [k, v] of pendingExchanges.entries()) {
    if (v.expiresAt <= now) pendingExchanges.delete(k);
  }
  pendingExchanges.set(exchangeCode, {
    accessToken,
    user,
    expiresAt: now + 60_000,
  });

  return exchangeCode;
}

export function consumeGoogleExchangeCode(exchangeCode: string): {
  access_token: string;
  token_type: "bearer";
  user: PublicUser;
} {
  const entry = pendingExchanges.get(exchangeCode);
  pendingExchanges.delete(exchangeCode);
  if (!entry || entry.expiresAt <= Date.now()) {
    throw new HttpError(401, "Google sign-in session expired. Please try again.");
  }
  return {
    access_token: entry.accessToken,
    token_type: "bearer",
    user: entry.user,
  };
}
