import type {
  ActionExecutionResult,
  AuthSession,
  BrowserAction,
  BrowserAgentStep,
  BrowserAgentTask,
  PageContext,
} from "./types";

const SESSION_STORAGE_KEY = "chatops_extension_session";
export const DEFAULT_API_BASE_URL = "http://localhost:8000";

export async function loadSession(): Promise<AuthSession | null> {
  const stored = await chrome.storage.local.get(SESSION_STORAGE_KEY);
  const session = stored[SESSION_STORAGE_KEY] as AuthSession | undefined;
  return session?.token ? session : null;
}

export async function saveSession(session: AuthSession): Promise<void> {
  await chrome.storage.local.set({ [SESSION_STORAGE_KEY]: session });
}

export async function clearSession(): Promise<void> {
  await chrome.storage.local.remove(SESSION_STORAGE_KEY);
}

async function apiFetch<T>(
  baseUrl: string,
  path: string,
  init: RequestInit = {},
  token?: string,
): Promise<T> {
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${normalizedBase}${path}`, {
    ...init,
    headers,
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      detail?: string;
      message?: string;
    };
    throw new Error(body.detail || body.message || `HTTP ${response.status}`);
  }

  return (await response.json()) as T;
}

export async function loginWithPassword(input: {
  apiBaseUrl: string;
  email: string;
  password: string;
}): Promise<AuthSession> {
  const result = await apiFetch<{
    access_token: string;
    user: AuthSession["user"];
  }>(input.apiBaseUrl, "/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: input.email, password: input.password }),
  });

  const session: AuthSession = {
    apiBaseUrl: input.apiBaseUrl.replace(/\/+$/, ""),
    token: result.access_token,
    user: result.user,
  };
  await saveSession(session);
  return session;
}

export async function sendChatMessage(
  session: AuthSession,
  input: {
    message: string;
    conversationId?: number;
    pageContext?: PageContext | null;
  },
): Promise<{
  conversation_id?: number;
  message_id: number;
  response: string;
}> {
  const contextPrefix = input.pageContext
    ? `[Current Browser Tab]\nTitle: ${input.pageContext.title}\nURL: ${input.pageContext.url}\nVisible Text:\n${input.pageContext.text.slice(0, 5000)}\n\nUser Question: `
    : "";

  return apiFetch(
    session.apiBaseUrl,
    "/api/chat",
    {
      method: "POST",
      body: JSON.stringify({
        message: `${contextPrefix}${input.message}`,
        conversation_id: input.conversationId,
        mode: "Balanced",
        web_tools: false,
      }),
    },
    session.token,
  );
}

export interface OrchestrationStepResponse {
  task: BrowserAgentTask;
  step: BrowserAgentStep;
  nextAction: BrowserAction | null;
  awaitingApproval: boolean;
}

export async function startAgentTask(
  session: AuthSession,
  input: {
    goal: string;
    observation: PageContext;
    requireAllApprovals?: boolean;
  },
): Promise<OrchestrationStepResponse> {
  return apiFetch(
    session.apiBaseUrl,
    "/api/browser-agent/tasks",
    {
      method: "POST",
      body: JSON.stringify({
        goal: input.goal,
        observation: input.observation,
        requireAllApprovals: input.requireAllApprovals ?? false,
      }),
    },
    session.token,
  );
}

export async function observeAgentStep(
  session: AuthSession,
  taskId: number,
  input: {
    stepId?: number;
    executionResult?: ActionExecutionResult;
    observation: PageContext;
  },
): Promise<OrchestrationStepResponse> {
  return apiFetch(
    session.apiBaseUrl,
    `/api/browser-agent/tasks/${taskId}/observe`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    session.token,
  );
}

export async function approveAgentStep(
  session: AuthSession,
  taskId: number,
  stepId: number,
  decision: "approved" | "rejected",
): Promise<{
  task: BrowserAgentTask;
  step: BrowserAgentStep;
  actionToExecute: BrowserAction | null;
}> {
  return apiFetch(
    session.apiBaseUrl,
    `/api/browser-agent/tasks/${taskId}/approve`,
    {
      method: "POST",
      body: JSON.stringify({ stepId, decision }),
    },
    session.token,
  );
}

export async function cancelAgentTask(
  session: AuthSession,
  taskId: number,
): Promise<{ task: BrowserAgentTask }> {
  return apiFetch(
    session.apiBaseUrl,
    `/api/browser-agent/tasks/${taskId}/cancel`,
    { method: "POST" },
    session.token,
  );
}

export async function listAgentTasks(
  session: AuthSession,
): Promise<{ tasks: BrowserAgentTask[] }> {
  return apiFetch(
    session.apiBaseUrl,
    "/api/browser-agent/tasks",
    { method: "GET" },
    session.token,
  );
}

export type BrowserAgentWsEvent =
  | { type: "connected"; userId: number }
  | { type: "task_updated"; task: BrowserAgentTask }
  | { type: "step_created"; taskId: number; step: BrowserAgentStep }
  | { type: "step_updated"; taskId: number; step: BrowserAgentStep }
  | { type: "approval_required"; taskId: number; step: BrowserAgentStep }
  | { type: "pong" };

export function connectBrowserAgentSocket(
  session: AuthSession,
  onEvent: (event: BrowserAgentWsEvent) => void,
): WebSocket {
  const wsUrl = session.apiBaseUrl
    .replace(/^http:/i, "ws:")
    .replace(/^https:/i, "wss:");
  const socket = new WebSocket(
    `${wsUrl}/ws/browser-agent?token=${encodeURIComponent(session.token)}`,
  );

  socket.addEventListener("message", (event) => {
    try {
      const parsed = JSON.parse(String(event.data)) as BrowserAgentWsEvent;
      onEvent(parsed);
    } catch {
      // Ignore malformed frames
    }
  });

  return socket;
}
