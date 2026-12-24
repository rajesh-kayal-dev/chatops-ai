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

if (process.env.NODE_ENV === "production" && (!process.env.APP_SECRET_KEY || process.env.APP_SECRET_KEY.length < 32 || /development-only|replace-with/i.test(process.env.APP_SECRET_KEY))) {
  throw new Error("A strong APP_SECRET_KEY is required in production.");
}

export const env = {
  port: Number(process.env.PORT ?? 8000),
  databaseUrl: process.env.DATABASE_URL ?? "",
  jwtSecret: process.env.APP_SECRET_KEY ?? "development-only-secret",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "30d",
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
  geminiFallbackModel: process.env.GEMINI_FALLBACK_MODEL || undefined,
  frontendUrl: process.env.FRONTEND_URL ?? "http://localhost:3000",
  tavilyApiKey: process.env.TAVILY_API_KEY ?? "",
  tmdbToken: process.env.TMDB_API_TOKEN ?? "",
  duffelToken: process.env.DUFFEL_ACCESS_TOKEN ?? "",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI ?? "http://localhost:8000/api/integrations/google/callback",
  googleAuthRedirectUri: process.env.GOOGLE_AUTH_REDIRECT_URI ?? `http://localhost:${Number(process.env.PORT ?? 8000)}/api/auth/google/callback`,
  oauthEncryptionKey: process.env.OAUTH_ENCRYPTION_KEY ?? "",
  cloudinaryCloud: process.env.CLOUDINARY_CLOUD_NAME ?? "",
  cloudinaryKey: process.env.CLOUDINARY_API_KEY ?? "",
  cloudinarySecret: process.env.CLOUDINARY_API_SECRET ?? "",
  cloudinaryFolder: process.env.CLOUDINARY_UPLOAD_FOLDER ?? "chatops_avatars",
  sttModel: process.env.GEMINI_STT_MODEL ?? process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
  ttsModel: process.env.GEMINI_TTS_MODEL ?? "gemini-2.5-flash-preview-tts",
  embeddingModel: process.env.GEMINI_EMBEDDING_MODEL ?? "gemini-embedding-001",
};
