import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pool } from "./pool.js";

function redactConnectionSecrets(message: string): string {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  let redacted = databaseUrl ? message.split(databaseUrl).join("[redacted DATABASE_URL]") : message;
  redacted = redacted.replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi, "[redacted connection string]");
  return redacted;
}

function formatError(error: unknown, indent = "", depth = 0): string {
  if (depth > 10) return `${indent}[nested error truncated]`;
  const prefix = (text: string) =>
    text.split(/\r?\n/).map((line) => `${indent}${line}`).join("\n");

  if (error instanceof AggregateError) {
    const lines = [error.stack || `${error.name}: ${error.message}`];
    const code = (error as NodeJS.ErrnoException).code;
    if (code) lines.push(`code: ${code}`);
    if (error.errors.length) {
      lines.push(`AggregateError.errors (${error.errors.length}):`);
      error.errors.forEach((inner, index) => {
        lines.push(`  [${index}]:\n${formatError(inner, "    ", depth + 1)}`);
      });
    } else {
      lines.push("AggregateError.errors: (empty)");
    }
    if (error.cause !== undefined) {
      lines.push(`Caused by:\n${formatError(error.cause, "  ", depth + 1)}`);
    }
    return prefix(lines.join("\n"));
  }

  if (error instanceof Error) {
    const lines = [error.stack || `${error.name}: ${error.message}`];
    const code = (error as NodeJS.ErrnoException).code;
    if (code) lines.push(`code: ${code}`);
    if (error.cause !== undefined) {
      lines.push(`Caused by:\n${formatError(error.cause, "  ", depth + 1)}`);
    }
    return prefix(lines.join("\n"));
  }

  if (typeof error === "string") return prefix(error);
  try {
    return prefix(JSON.stringify(error));
  } catch {
    return prefix(String(error));
  }
}

function logError(context: string, error: unknown): void {
  console.error(redactConnectionSecrets(`${context}\n${formatError(error)}`));
}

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
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw new Error(`Migration failed: ${file}. Existing data was preserved; verify prerequisites.`, { cause: error });
      }
    }
  } finally {
    await client.query("SELECT pg_advisory_unlock(71824,1)").catch(() => undefined);
    client.release();
  }
}

try {
  await main();
} catch (error) {
  logError("Migration failed.", error);
  process.exitCode = 1;
} finally {
  try {
    await pool.end();
  } catch (error) {
    logError("Failed to close database pool.", error);
    process.exitCode = 1;
  }
}
