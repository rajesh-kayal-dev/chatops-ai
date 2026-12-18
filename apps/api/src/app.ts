import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { conversationsRouter } from "./modules/conversations/conversations.routes.js";
import { chatRouter } from "./modules/chat/chat.routes.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { integrationsRouter } from "./modules/integrations/integrations.routes.js";
import { ragRouter } from "./modules/knowledge/rag.routes.js";
import { voiceRouter } from "./modules/voice/voice.routes.js";

export const app = express();
app.use(helmet());
app.use(cors({ origin: env.frontendUrl, credentials: false }));
app.use(express.json({ limit: "10mb" }));

app.get("/", (_req, res) => res.json({ name: "ChatOps", message: "Welcome to ChatOps", version: "0.1.0" }));
app.get("/api/health", (_req, res) => res.json({ status: "healthy", service: "ChatOps API" }));
app.use("/api/auth", authRouter);
app.use("/api/conversations", conversationsRouter);
app.use("/api/chat", chatRouter);
app.use("/api/admin", adminRouter);
app.use("/api/integrations", integrationsRouter);
app.use("/api/rag", ragRouter);
app.use("/api/voice", voiceRouter);

app.use((error: any, _req: Request, res: Response, _next: NextFunction) => {
  const status = error?.status ?? (error?.name === "ZodError" ? 400 : 500);
  if (status === 500) console.error(error);
  res.status(status).json({ detail: error?.issues ?? error?.message ?? "Internal server error" });
});