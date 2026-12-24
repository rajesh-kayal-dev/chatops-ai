import { Pool } from "pg";
import { env } from "../config/env.js";

function poolConnectionString(databaseUrl: string): string {
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    return databaseUrl;
  }

  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (hostname === "neon.tech" || hostname.endsWith(".neon.tech")) {
    url.searchParams.set("sslmode", "verify-full");
  }
  return url.toString();
}

export const pool = new Pool({
  connectionString: poolConnectionString(env.databaseUrl),
  max: 20,
  idleTimeoutMillis: 30_000,
});

export async function checkDatabaseConnection(): Promise<void> {
  await pool.query("SELECT 1");
}
