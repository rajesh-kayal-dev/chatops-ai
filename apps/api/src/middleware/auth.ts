import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { pool } from "../database/pool.js";

export type AuthUser = { id: number; role: "USER" | "ADMIN" };
export type AuthedRequest = Request & { user?: AuthUser };

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return res.status(401).json({ detail: "Unauthorized" });
  let userId: number;
  try {
    const decoded = jwt.verify(header.slice(7), env.jwtSecret, { algorithms: ["HS256"] });
    if (typeof decoded !== "object" || !Number.isSafeInteger(decoded.id) || decoded.id <= 0) {
      return res.status(401).json({ detail: "Invalid or expired token" });
    }
    userId = decoded.id;
  } catch {
    return res.status(401).json({ detail: "Invalid or expired token" });
  }

  try {
    // Account status and privileges can change before a signed token expires.
    const result = await pool.query<AuthUser & { is_active: boolean }>(
      "SELECT id,role,is_active FROM users WHERE id=$1",
      [userId],
    );
    const user = result.rows[0];
    if (!user?.is_active || (user.role !== "USER" && user.role !== "ADMIN")) {
      return res.status(401).json({ detail: "Invalid or expired token" });
    }
    req.user = { id: user.id, role: user.role };
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (req.user?.role !== "ADMIN") return res.status(403).json({ detail: "Admin access required" });
  next();
}
