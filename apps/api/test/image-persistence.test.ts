import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

process.env.APP_SECRET_KEY ??= randomUUID() + randomUUID();
process.env.DATABASE_URL ??= "postgresql://localhost:5432/chatops_test";
const { pool } = await import("../src/database/pool.js");
const { prepareConversation, saveTurn } = await import("../src/modules/conversations/conversations.repository.js");

test("saves an image turn with the original prompt and image reference", async (t) => {
  const prompt = "A tiger beside Santa in a snowy forest at night";
  const title = prompt.slice(0, 40).trimEnd();
  t.mock.method(pool, "query", async () => ({ rowCount: 1, rows: [{ id: 30, title }] }));
  const statements: { sql: string; values?: unknown[] }[] = [];
  t.mock.method(pool, "connect", async () => ({
    query: async (sql: string, values?: unknown[]) => {
      statements.push({ sql, values });
      if (sql.startsWith("SELECT id,title")) return { rowCount: 1, rows: [{ id: 30, title }] };
      if (sql.startsWith("SELECT id FROM messages")) return { rowCount: 0, rows: [] };
      if (sql.includes("'user'")) return { rows: [{ id: 1 }] };
      if (sql.includes("'assistant'")) return { rows: [{ id: 2 }] };
      return { rows: [] };
    },
    release() {},
  }));
  const snapshot = await prepareConversation(7, { latestId: 0, messages: [] }, prompt);
  assert.equal(snapshot.title, title);
  const turn = await saveTurn(7, snapshot, prompt, "Image generated", undefined, { imageId: "image-id" });
  assert.equal(turn.conversation_id, 30);
  assert.deepEqual(statements.find(({ sql }) => sql.includes("'user'"))?.values, [30, prompt]);
  assert.deepEqual(statements.find(({ sql }) => sql.includes("'assistant'"))?.values, [30, "Image generated", "image-id", "image", null]);
  assert.ok(statements.some(({ sql }) => sql === "COMMIT"));
});
