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

dotenv.config(envPath ? { path: envPath } : undefined);

export const env = {
  port: Number(process.env.PORT ?? 8000),
  databaseUrl: process.env.DATABASE_URL ?? "",
  jwtSecret: process.env.APP_SECRET_KEY ?? "development-only-secret",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "30d",
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
  frontendUrl: process.env.FRONTEND_URL ?? "http://localhost:3000",
  tavilyApiKey: process.env.TAVILY_API_KEY ?? "",
  tmdbToken: process.env.TMDB_API_TOKEN ?? "",
  duffelToken: process.env.DUFFEL_ACCESS_TOKEN ?? "",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  googleRedirectUri: process.env.GOOGLE_REDIRECT_URI ?? "http://localhost:8000/api/integrations/google/callback",
};
