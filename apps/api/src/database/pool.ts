import { Pool } from "pg";
import { env } from "../config/env.js";

export const pool = new Pool({
  connectionString: env.databaseUrl || undefined,
  max: 20,
  idleTimeoutMillis: 30_000,
});

export async function checkDatabaseConnection(): Promise<void> {
  await pool.query("SELECT 1");
}

