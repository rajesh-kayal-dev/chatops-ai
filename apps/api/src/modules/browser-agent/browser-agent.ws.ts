import type { Server as HttpServer, IncomingMessage } from "node:http";
import jwt from "jsonwebtoken";
import { WebSocketServer, WebSocket } from "ws";
import { env } from "../../config/env.js";
import { pool } from "../../database/pool.js";
import type { BrowserAgentStepRow, BrowserAgentTaskRow } from "./browser-agent.repository.js";

export type BrowserAgentWsEvent =
  | { type: "connected"; userId: number }
  | { type: "task_updated"; task: BrowserAgentTaskRow }
  | { type: "step_created"; taskId: number; step: BrowserAgentStepRow }
  | { type: "step_updated"; taskId: number; step: BrowserAgentStepRow }
  | { type: "approval_required"; taskId: number; step: BrowserAgentStepRow }
  | { type: "pong" };

const clientsByUser = new Map<number, Set<WebSocket>>();

export function emitBrowserAgentEvent(userId: number, event: BrowserAgentWsEvent): void {
  const sockets = clientsByUser.get(userId);
  if (!sockets?.size) return;
  const payload = JSON.stringify(event);
  for (const socket of sockets) {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(payload);
    }
  }
}

async function authenticateUpgrade(req: IncomingMessage): Promise<number | null> {
  let token: string | null = null;
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    token = authHeader.slice(7);
  } else if (req.url) {
    try {
      const url = new URL(req.url, "http://localhost");
      token = url.searchParams.get("token");
    } catch {
      return null;
    }
  }
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"] });
    if (typeof decoded !== "object" || !Number.isSafeInteger(decoded.id) || decoded.id <= 0) {
      return null;
    }
    const result = await pool.query<{ id: number; role: string; is_active: boolean }>(
      "SELECT id, role, is_active FROM users WHERE id = $1",
      [decoded.id],
    );
    const user = result.rows[0];
    if (!user?.is_active || (user.role !== "USER" && user.role !== "ADMIN")) {
      return null;
    }
    return user.id;
  } catch {
    return null;
  }
}

export function attachBrowserAgentWebSocket(server: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req, socket, head) => {
    const pathname = req.url ? new URL(req.url, "http://localhost").pathname : "";
    if (pathname !== "/ws/browser-agent") {
      return;
    }

    void authenticateUpgrade(req).then((userId) => {
      if (!userId) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        let userSockets = clientsByUser.get(userId);
        if (!userSockets) {
          userSockets = new Set();
          clientsByUser.set(userId, userSockets);
        }
        userSockets.add(ws);

        ws.send(JSON.stringify({ type: "connected", userId } satisfies BrowserAgentWsEvent));

        ws.on("message", (raw) => {
          try {
            const parsed = JSON.parse(raw.toString()) as { type?: string };
            if (parsed.type === "ping") {
              ws.send(JSON.stringify({ type: "pong" } satisfies BrowserAgentWsEvent));
            }
          } catch {
            // Ignore malformed client frames.
          }
        });

        ws.on("close", () => {
          userSockets?.delete(ws);
          if (userSockets && userSockets.size === 0) {
            clientsByUser.delete(userId);
          }
        });
      });
    });
  });

  return wss;
}
