import { Router } from "express";
import { pool } from "../../database/pool.js";
import { requireAdmin, requireAuth } from "../../middleware/auth.js";
import { z } from "zod";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

adminRouter.get("/dashboard", async (_req, res, next) => {
  try {
    const [users, active, blocked] = await Promise.all([
      pool.query("SELECT COUNT(*)::int AS count FROM users"),
      pool.query("SELECT COUNT(*)::int AS count FROM users WHERE is_active=TRUE"),
      pool.query("SELECT COUNT(*)::int AS count FROM users WHERE is_active=FALSE"),
    ]);
    res.json({ total_users: users.rows[0].count, active_users: active.rows[0].count, blocked_users: blocked.rows[0].count });
  } catch (error) { next(error); }
});

adminRouter.get("/users", async (req, res, next) => {
  try {
    const query = z.object({ offset: z.coerce.number().int().min(0).default(0), limit: z.coerce.number().int().min(1).max(100).default(100) }).parse(req.query);
    const result = await pool.query("SELECT id,name,email,phone,avatar_url,role,is_active,created_at FROM users ORDER BY created_at DESC,id DESC OFFSET $1 LIMIT $2", [query.offset, query.limit]);
    res.json(result.rows);
  } catch (error) { next(error); }
});

adminRouter.patch("/users/:id/status", async (req, res, next) => {
  try {
    const active = z.object({ is_active: z.boolean() }).parse(req.body).is_active;
    const id = z.coerce.number().int().positive().parse(req.params.id);
    const result = await pool.query("UPDATE users SET is_active=$1 WHERE id=$2 AND role='USER' RETURNING id,name,email,is_active", [active, id]);
    if (!result.rowCount) return res.status(404).json({ detail: "User not found" });
    res.json(result.rows[0]);
  } catch (error) { next(error); }
});

adminRouter.delete("/users/:id", async (req, res, next) => {
  try {
    const id = z.coerce.number().int().positive().parse(req.params.id);
    const result = await pool.query("DELETE FROM users WHERE id=$1 AND role='USER' RETURNING id", [id]);
    if (!result.rowCount) return res.status(404).json({ detail: "User not found" });
    res.status(204).send();
  } catch (error) { next(error); }
});
