import express from "express";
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
import { workspaceRouter } from "./modules/workspace/workspace.routes.js";
import { imagesRouter } from "./modules/images/images.routes.js";
import { browserAgentRouter } from "./modules/browser-agent/browser-agent.routes.js";
import { errorHandler } from "./middleware/errors.js";

export const app = express();
app.set("trust proxy", 1);
const allowedOrigins = Array.from(
  new Set([
    env.frontendUrl,
    "https://chatops-ai.vercel.app",
    "http://localhost:3000",
    "http://localhost:5173",
  ].filter(Boolean))
);
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        origin.startsWith("chrome-extension://")
      ) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
  }),
);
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
app.use("/api/workspace", workspaceRouter);
app.use("/api/images", imagesRouter);
app.use("/api/browser-agent", browserAgentRouter);

app.use(errorHandler);
