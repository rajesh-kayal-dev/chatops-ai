import assert from "node:assert/strict";
import { after, before, test, mock } from "node:test";
import type { AddressInfo } from "node:net";
import express from "express";
import jwt from "jsonwebtoken";
import type { AuthedRequest } from "../src/middleware/auth.js";

process.env.APP_SECRET_KEY = "isolated-auth-regression-test-secret";
const { env } = await import("../src/config/env.js");
const { pool } = await import("../src/database/pool.js");
const { requireAuth, requireAdmin } = await import("../src/middleware/auth.js");
const { conversationsRouter } = await import("../src/modules/conversations/conversations.routes.js");
const app = express();
app.use("/conversations", conversationsRouter);
app.get("/private", requireAuth, (req: AuthedRequest, res) => res.json(req.user));
app.get("/admin", requireAuth, requireAdmin, (_req, res) => res.json({ allowed: true }));
app.use((_error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  res.status(500).json({ detail: "Internal server error" });
});
const server = app.listen(0, "127.0.0.1");
let url: string;
before(async () => {
  if (!server.listening) await new Promise<void>((resolve) => server.once("listening", resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await pool.end();
});

function token(payload: object, options: jwt.SignOptions = {}) {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: "1h", ...options });
}

async function get(path: string, credential?: string) {
  return fetch(`${url}${path}`, { headers: credential ? { Authorization: `Bearer ${credential}` } : {} });
}

test("rejects missing, expired, malformed and invalid identity tokens before querying the database", async () => {
  const query = mock.method(pool, "query", async () => { throw new Error("Database should not be called"); });
  try {
    for (const credential of [undefined, "invalid", token({ id: 1 }, { expiresIn: -1 }), token({ id: -1 }), token({ id: "1" }), token({ role: "ADMIN" })]) {
      assert.equal((await get("/private", credential)).status, 401);
    }
    assert.equal(query.mock.callCount(), 0);
  } finally { query.mock.restore(); }
});

test("rechecks blocking, deletion and unsupported roles for existing sessions", async () => {
  for (const rows of [[], [{ id: 1, role: "USER", is_active: false }], [{ id: 1, role: "OTHER", is_active: true }]]) {
    const query = mock.method(pool, "query", async () => ({ rows }));
    try {
      assert.equal((await get("/private", token({ id: 1, role: "ADMIN" }))).status, 401);
    } finally { query.mock.restore(); }
  }
});

test("uses current database role rather than privileges cached in a token", async () => {
  const query = mock.method(pool, "query", async (_sql: string, values: unknown[]) => {
    assert.deepEqual(values, [42]);
    return { rows: [{ id: 42, role: "USER", is_active: true }] };
  });
  try {
    const credential = token({ id: 42, role: "ADMIN" });
    assert.deepEqual(await (await get("/private", credential)).json(), { id: 42, role: "USER" });
    assert.equal((await get("/admin", credential)).status, 403);
  } finally { query.mock.restore(); }
});

test("allows a current active admin and propagates database failures without authorizing", async () => {
  const query = mock.method(pool, "query", async () => ({ rows: [{ id: 1, role: "ADMIN", is_active: true }] }));
  try {
    assert.equal((await get("/admin", token({ id: 1 }))).status, 200);
    query.mock.mockImplementation(async () => { throw new Error("Database unavailable"); });
    assert.equal((await get("/private", token({ id: 1 }))).status, 500);
  } finally { query.mock.restore(); }
});

test("does not expose another account's conversation or query its messages", async () => {
  const query = mock.method(pool, "query", async (sql: string, values: unknown[]) => {
    if (sql.includes("FROM users")) return { rows: [{ id: 42, role: "USER", is_active: true }] };
    assert.ok(sql.includes("FROM conversations") && sql.includes("user_id=$2"));
    assert.deepEqual(values, ["20", 42]);
    return { rows: [], rowCount: 0 };
  });
  try {
    assert.equal((await get("/conversations/20", token({ id: 42 }))).status, 404);
    assert.equal(query.mock.callCount(), 2);
  } finally { query.mock.restore(); }
});
