import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

const rootEnvPath = fileURLToPath(new URL("../../../../.env", import.meta.url));
const workingDirectoryEnvPath = path.resolve(process.cwd(), ".env");
const envPath = fs.existsSync(rootEnvPath)
  ? rootEnvPath
  : fs.existsSync(workingDirectoryEnvPath)
    ? workingDirectoryEnvPath
    : undefined;

dotenv.config({ ...(envPath ? { path: envPath } : {}), quiet: true });

const secret = process.env.APP_SECRET_KEY?.trim();
if (!secret || secret.length < 32 || /development-only|replace-with/i.test(secret)) {
  throw new Error("A strong APP_SECRET_KEY of at least 32 characters is required.");
}

function isLocalDatabaseHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".localhost");
}

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required. Set it to your PostgreSQL connection string.");
}
if (/^DATABASE_URL=/i.test(databaseUrl)) {
  throw new Error("DATABASE_URL is malformed. Set it to a PostgreSQL connection URL, not a variable assignment.");
}
if (process.env.NODE_ENV === "production") {
  let databaseHost: string;
  try {
    databaseHost = new URL(databaseUrl).hostname;
  } catch {
    throw new Error("DATABASE_URL is malformed. Set it to a valid PostgreSQL connection URL.");
  }
  if (isLocalDatabaseHost(databaseHost)) {
    throw new Error("DATABASE_URL must not point to localhost in production. Use your production PostgreSQL connection string.");
  }
}

const port = Number(process.env.PORT ?? 8000);
const googleLoginRedirectUri =
  process.env.GOOGLE_LOGIN_REDIRECT_URI ??
  process.env.GOOGLE_AUTH_REDIRECT_URI ??
  `http://localhost:${port}/api/auth/google/callback`;

export const env = {
  port,
  databaseUrl,
  jwtSecret: secret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "30d",
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
  geminiImageModel: process.env.GEMINI_IMAGE_MODEL ?? "gemini-2.0-flash-exp-image-generation",
  geminiFallbackModel: process.env.GEMINI_FALLBACK_MODEL || undefined,
  freeAiBaseUrl: process.env.FREEAI_BASE_URL ?? "https://www.freeai.com/api/v1",
  freeAiApiKey: process.env.FREEAI_API_KEY ?? "",
  freeAiDefaultModel: process.env.FREEAI_DEFAULT_MODEL ?? "auto/coding:free",
  cloudflareAccountId: process.env.CLOUDFLARE_ACCOUNT_ID ?? "",
  cloudflareApiToken: process.env.CLOUDFLARE_API_TOKEN ?? "",
  cloudflareImageModel: process.env.CLOUDFLARE_IMAGE_MODEL ?? "@cf/stabilityai/stable-diffusion-xl-base-1.0",
  frontendUrl: process.env.FRONTEND_URL ?? "http://localhost:3000",
  tavilyApiKey: process.env.TAVILY_API_KEY ?? "",
  tmdbToken: process.env.TMDB_API_TOKEN ?? "",
  duffelToken: process.env.DUFFEL_ACCESS_TOKEN ?? "",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI ?? "http://localhost:8000/api/integrations/google/callback",
  googleLoginRedirectUri,
  googleAuthRedirectUri: googleLoginRedirectUri,
  oauthEncryptionKey: process.env.OAUTH_ENCRYPTION_KEY ?? "",
  cloudinaryCloud: process.env.CLOUDINARY_CLOUD_NAME ?? "",
  cloudinaryKey: process.env.CLOUDINARY_API_KEY ?? "",
  cloudinarySecret: process.env.CLOUDINARY_API_SECRET ?? "",
  cloudinaryFolder: process.env.CLOUDINARY_UPLOAD_FOLDER ?? "chatops_avatars",
  sttModel: process.env.GEMINI_STT_MODEL ?? process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
  ttsModel: process.env.GEMINI_TTS_MODEL ?? "gemini-2.5-flash-preview-tts",
  embeddingModel: process.env.GEMINI_EMBEDDING_MODEL ?? "gemini-embedding-001",
};
