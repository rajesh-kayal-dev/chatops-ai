import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pool } from "./pool.js";

async function main() {
  const directory = new URL("./migrations/", import.meta.url);
  const files = (await readdir(directory)).filter((file) => file.endsWith(".sql")).sort();
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(71824,1)");
    await client.query("CREATE TABLE IF NOT EXISTS _chatops_migrations (name TEXT PRIMARY KEY,checksum TEXT NOT NULL,applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");
    for (const file of files) {
      if (file.endsWith(".optional.sql") && !process.argv.includes("--vector")) { console.log(`Skipped optional migration: ${file} (use --vector)`); continue; }
      const sql = await readFile(new URL(file, directory), "utf8");
      const checksum = createHash("sha256").update(sql.replace(/\r\n/g, "\n")).digest("hex");
      const existing = await client.query("SELECT checksum FROM _chatops_migrations WHERE name=$1", [file]);
      if (existing.rowCount) {
        if (existing.rows[0].checksum !== checksum) throw new Error(`Applied migration changed: ${file}`);
        continue;
      }
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO _chatops_migrations(name,checksum) VALUES($1,$2)", [file, checksum]);
        await client.query("COMMIT");
        console.log(`Applied migration: ${file}`);
      } catch { await client.query("ROLLBACK"); throw new Error(`Migration failed: ${file}. Existing data was preserved; verify prerequisites.`); }
    }
  } finally {
    await client.query("SELECT pg_advisory_unlock(71824,1)").catch(() => undefined);
    client.release();
    await pool.end();
  }
}
main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Migration failed."); process.exitCode = 1; });
