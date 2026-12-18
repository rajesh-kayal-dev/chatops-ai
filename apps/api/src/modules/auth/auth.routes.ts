import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../../config/env.js";
import { pool } from "../../database/pool.js";
import { requireAuth, AuthedRequest } from "../../middleware/auth.js";

export const authRouter = Router();

const credentials = z.object({ email: z.string().email(), password: z.string().min(6) });

authRouter.post("/register", async (req, res, next) => {
  try {
    const body = z.object({ name: z.string().min(1), email: z.string().email(), password: z.string().min(6), phone: z.string().optional() }).parse(req.body);
    const existing = await pool.query("SELECT id FROM users WHERE LOWER(email)=LOWER($1)", [body.email]);
    if (existing.rowCount) return res.status(409).json({ detail: "Email is already registered" });
    const passwordHash = await bcrypt.hash(body.password, 12);
    const result = await pool.query(
      "INSERT INTO users(name,email,phone,password_hash) VALUES($1,$2,$3,$4) RETURNING id,name,email,phone,avatar_url,role,is_active,created_at",
      [body.name, body.email.trim().toLowerCase(), body.phone ?? null, passwordHash],
    );
    res.status(201).json(result.rows[0]);
  } catch (error) { next(error); }
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const body = credentials.parse(req.body);
    const result = await pool.query("SELECT * FROM users WHERE LOWER(email)=LOWER($1)", [body.email]);
    const user = result.rows[0];
    if (!user || !await bcrypt.compare(body.password, user.password_hash) || !user.is_active) {
      return res.status(401).json({ detail: "Invalid credentials" });
    }
    const accessToken = jwt.sign({ id: user.id, role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn as jwt.SignOptions["expiresIn"] });
    res.json({ access_token: accessToken, token_type: "bearer", user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (error) { next(error); }
});

authRouter.get("/me", requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const result = await pool.query("SELECT id,name,email,phone,avatar_url,role,is_active,created_at FROM users WHERE id=$1", [req.user?.id]);
    if (!result.rowCount) return res.status(404).json({ detail: "User not found" });
    res.json(result.rows[0]);
  } catch (error) { next(error); }
});
