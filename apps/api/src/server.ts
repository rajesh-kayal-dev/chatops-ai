import { app } from "./app.js";
import { env } from "./config/env.js";
import { checkDatabaseConnection, pool } from "./database/pool.js";
import { attachBrowserAgentWebSocket } from "./modules/browser-agent/browser-agent.ws.js";

function databaseFailureReason(error: unknown): string {
  if (error && typeof error === "object" && "code" in error) {
    const code = String((error as { code?: unknown }).code);
    if (code === "28P01") return "authentication failed";
    if (code === "3D000") return "database does not exist";
    if (code === "ECONNREFUSED") return "server refused the connection";
    if (code === "ENOTFOUND") return "database host could not be resolved";
  }

  return "unable to connect to PostgreSQL";
}

async function start(): Promise<void> {
  if (!env.cloudinaryCloud || /[A-Z\s]/.test(env.cloudinaryCloud)) {
    console.warn(
      "CLOUDINARY_CLOUD_NAME looks wrong. Use the lowercase cloud name from the Cloudinary dashboard."
    );
  }

  if (!env.databaseUrl) {
    console.error("PostgreSQL connection failed: DATABASE_URL is not configured");
    await pool.end();
    process.exit(1);
  }

  if (/^DATABASE_URL=/i.test(env.databaseUrl)) {
    console.error("PostgreSQL connection failed: DATABASE_URL is malformed");
    await pool.end();
    process.exit(1);
  }

  try {
    await checkDatabaseConnection();
  } catch (error) {
    console.error(`PostgreSQL connection failed: ${databaseFailureReason(error)}`);
    await pool.end();
    process.exit(1);
  }

  console.log("PostgreSQL connected successfully");
  const server = app.listen(env.port, () => console.log(`ChatOps API listening on port ${env.port}`));
  attachBrowserAgentWebSocket(server);
}

void start();