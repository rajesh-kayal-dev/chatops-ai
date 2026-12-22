import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { ProviderError } from "@chatops/ai-core";

export class HttpError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (res.headersSent) return res.end();
  if (error instanceof ZodError) return res.status(400).json({ detail: "Invalid request.", issues: error.issues.map(({ path, message }) => ({ path, message })) });
  if (error instanceof HttpError || error instanceof ProviderError) return res.status(error.status).json({ detail: error.message });
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  if (code === "23505") return res.status(409).json({ detail: "That value is already in use." });
  if (code === "LIMIT_FILE_SIZE") return res.status(413).json({ detail: "The uploaded file is too large." });
  if (error instanceof SyntaxError) return res.status(400).json({ detail: "Invalid JSON request." });
  console.error("Request failed", { type: error instanceof Error ? error.name : "UnknownError" });
  res.status(500).json({ detail: "Internal server error." });
};
