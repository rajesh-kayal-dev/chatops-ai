import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  approveAgentStep,
  cancelAgentTask,
  clearSession,
  connectBrowserAgentSocket,
  loadSession,
  observeAgentStep,
  sendChatMessage,
  startAgentTask,
  type OrchestrationStepResponse,
} from "../lib/api";
import type {
  AuthSession,
  BackgroundRequest,
  BackgroundResponse,
  BrowserAction,
  BrowserAgentStep,
  BrowserAgentTask,
  ChatMessage,
  ChatMode,
  PageContext,
  TabSummary,
} from "../lib/types";
import { AgentTimeline } from "./components/AgentTimeline";
import { AuthBar } from "./components/AuthBar";
import { Composer } from "./components/Composer";
import { Header } from "./components/Header";
import { MessageList } from "./components/MessageList";
import { PageContextStrip } from "./components/PageContextStrip";

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "An unexpected error occurred.";
}

async function sendBackgroundRequest(
  request: BackgroundRequest,
): Promise<BackgroundResponse> {
  return (await chrome.runtime.sendMessage(request)) as BackgroundResponse;
}

function upsertStep(
  list: BrowserAgentStep[],
  next: BrowserAgentStep,
): BrowserAgentStep[] {
  const index = list.findIndex((item) => item.id === next.id);
  if (index === -1) return [...list, next];
  const copy = [...list];
  copy[index] = next;
  return copy;
}

export function App() {
  const [mode, setMode] = useState<ChatMode>("chat");
  const [session, setSession] = useState<AuthSession | null>(null);
  const [wsConnected, setWsConnected] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<number | undefined>(
    undefined,
  );
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const [tab, setTab] = useState<TabSummary | null>(null);
  const [pageContext, setPageContext] = useState<PageContext | null>(null);
  const [readingPage, setReadingPage] = useState(false);
  const [contextError, setContextError] = useState("");

  const [agentTask, setAgentTask] = useState<BrowserAgentTask | null>(null);
  const [agentSteps, setAgentSteps] = useState<BrowserAgentStep[]>([]);
  const [requireAllApprovals, setRequireAllApprovals] = useState(false);

  const activeTaskIdRef = useRef<number | null>(null);
  activeTaskIdRef.current = agentTask?.id ?? null;

  useEffect(() => {
    void loadSession().then((saved) => {
      if (saved) setSession(saved);
    });
  }, []);

  useEffect(() => {
    if (!session) {
      setWsConnected(false);
      return;
    }

    const socket = connectBrowserAgentSocket(session, (event) => {
      if (event.type === "connected") {
        setWsConnected(true);
        return;
      }
      if (event.type === "task_updated") {
        if (activeTaskIdRef.current === event.task.id) {
          setAgentTask(event.task);
        }
        return;
      }
      if (
        event.type === "step_created" ||
        event.type === "step_updated" ||
        event.type === "approval_required"
      ) {
        if (activeTaskIdRef.current === event.taskId) {
          setAgentSteps((current) => upsertStep(current, event.step));
        }
      }
    });

    const handleClose = () => setWsConnected(false);
    socket.addEventListener("close", handleClose);
    socket.addEventListener("error", handleClose);

    return () => {
      socket.removeEventListener("close", handleClose);
      socket.removeEventListener("error", handleClose);
      socket.close();
    };
  }, [session]);

  useEffect(() => {
    let cancelled = false;

    const refreshActiveTab = async () => {
      try {
        const response = await sendBackgroundRequest({
          type: "get-active-tab",
        });
        if (cancelled) return;
        if (response.type === "active-tab-result" && response.ok) {
          setTab(response.tab);
          setContextError("");
        } else {
          setTab(null);
          if (response.type === "active-tab-result") {
            setContextError(response.error);
          }
        }
      } catch (error) {
        if (cancelled) return;
        setTab(null);
        setContextError(errorMessage(error));
      }
    };

    void refreshActiveTab();

    const handleActivated = () => {
      setPageContext(null);
      setContextError("");
      void refreshActiveTab();
    };

    const handleUpdated = (
      _tabId: number,
      changeInfo: chrome.tabs.OnUpdatedInfo,
      changedTab: chrome.tabs.Tab,
    ) => {
      if (!changedTab.active) return;
      if (changeInfo.status !== "complete" && !changeInfo.url) return;
      if (changeInfo.url) setPageContext(null);
      void refreshActiveTab();
    };

    chrome.tabs.onActivated.addListener(handleActivated);
    chrome.tabs.onUpdated.addListener(handleUpdated);
    return () => {
      cancelled = true;
      chrome.tabs.onActivated.removeListener(handleActivated);
      chrome.tabs.onUpdated.removeListener(handleUpdated);
    };
  }, []);

  const captureObservation = useCallback(
    async (includeScreenshot: boolean): Promise<PageContext | null> => {
      setReadingPage(true);
      setContextError("");
      try {
        const response = await sendBackgroundRequest({
          type: "read-active-page",
          tabId: tab?.id,
          includeScreenshot,
        });
        if (response.type === "read-active-page-result" && response.ok) {
          setTab(response.tab);
          setPageContext(response.page);
          return response.page;
        }
        if (response.type === "read-active-page-result") {
          setContextError(response.error);
        }
        return null;
      } catch (error) {
        setContextError(errorMessage(error));
        return null;
      } finally {
        setReadingPage(false);
      }
    },
    [tab?.id],
  );

  const runActionLoop = useCallback(
    async (
      activeSession: AuthSession,
      initialOutcome: OrchestrationStepResponse,
      targetTabId?: number,
    ) => {
      let outcome = initialOutcome;
      setAgentTask(outcome.task);
      setAgentSteps((current) => upsertStep(current, outcome.step));

      while (
        outcome.nextAction &&
        outcome.nextAction.type !== "finish" &&
        !outcome.awaitingApproval
      ) {
        const execResponse = await sendBackgroundRequest({
          type: "execute-action",
          tabId: targetTabId,
          action: outcome.nextAction,
        });

        if (execResponse.type !== "execute-action-result" || !execResponse.ok) {
          const err =
            execResponse.type === "execute-action-result"
              ? execResponse.error
              : "Action execution failed.";
          setContextError(err);
          break;
        }

        setPageContext(execResponse.page);
        outcome = await observeAgentStep(activeSession, outcome.task.id, {
          stepId: outcome.step.id,
          executionResult: execResponse.result,
          observation: execResponse.page,
        });
        setAgentTask(outcome.task);
        setAgentSteps((current) => upsertStep(current, outcome.step));
      }
    },
    [],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || busy) return;

    if (!session) {
      setContextError("Connect to your ChatOps backend above before sending.");
      return;
    }

    setDraft("");
    setBusy(true);
    setContextError("");

    try {
      if (mode === "chat") {
        const userMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: "user",
          content,
          createdAt: Date.now(),
        };
        setMessages((current) => [...current, userMsg]);

        const reply = await sendChatMessage(session, {
          message: content,
          conversationId,
          pageContext,
        });
        if (reply.conversation_id) {
          setConversationId(reply.conversation_id);
        }
        const assistantMsg: ChatMessage = {
          id: String(reply.message_id || crypto.randomUUID()),
          role: "assistant",
          content: reply.response,
          createdAt: Date.now(),
        };
        setMessages((current) => [...current, assistantMsg]);
      } else {
        const observation = await captureObservation(true);
        if (!observation) return;

        setAgentSteps([]);
        const initialOutcome = await startAgentTask(session, {
          goal: content,
          observation,
          requireAllApprovals,
        });
        await runActionLoop(session, initialOutcome, observation.tabId ?? tab?.id);
      }
    } catch (error) {
      setContextError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove(step: BrowserAgentStep) {
    if (!session || !agentTask || busy) return;
    setBusy(true);
    setContextError("");
    try {
      const result = await approveAgentStep(
        session,
        agentTask.id,
        step.id,
        "approved",
      );
      setAgentTask(result.task);
      setAgentSteps((current) => upsertStep(current, result.step));

      if (result.actionToExecute && result.actionToExecute.type !== "finish") {
        const action: BrowserAction = result.actionToExecute;
        const execResponse = await sendBackgroundRequest({
          type: "execute-action",
          tabId: agentTask.tab_id ?? tab?.id,
          action,
        });
        if (execResponse.type !== "execute-action-result" || !execResponse.ok) {
          setContextError(
            execResponse.type === "execute-action-result"
              ? execResponse.error
              : "Action execution failed.",
          );
          return;
        }
        setPageContext(execResponse.page);
        const nextOutcome = await observeAgentStep(session, agentTask.id, {
          stepId: result.step.id,
          executionResult: execResponse.result,
          observation: execResponse.page,
        });
        await runActionLoop(session, nextOutcome, agentTask.tab_id ?? tab?.id);
      }
    } catch (error) {
      setContextError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleReject(step: BrowserAgentStep) {
    if (!session || !agentTask || busy) return;
    setBusy(true);
    try {
      const result = await approveAgentStep(
        session,
        agentTask.id,
        step.id,
        "rejected",
      );
      setAgentTask(result.task);
      setAgentSteps((current) => upsertStep(current, result.step));
    } catch (error) {
      setContextError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelTask() {
    if (!session || !agentTask || busy) return;
    setBusy(true);
    try {
      const result = await cancelAgentTask(session, agentTask.id);
      setAgentTask(result.task);
    } catch (error) {
      setContextError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    await clearSession();
    setSession(null);
    setWsConnected(false);
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-canvas text-ink">
      <Header mode={mode} onModeChange={setMode} tab={tab} />
      <AuthBar
        session={session}
        wsConnected={wsConnected}
        onSessionChange={setSession}
        onLogout={() => void handleLogout()}
      />
      <PageContextStrip
        tab={tab}
        pageContext={pageContext}
        readingPage={readingPage}
        error={contextError}
        onReadPage={() => void captureObservation(false)}
        onClearPageContext={() => setPageContext(null)}
      />
      <main className="chatops-scrollbar min-h-0 flex-1 overflow-y-auto">
        {mode === "chat" ? (
          <MessageList
            messages={messages}
            mode={mode}
            hasPageContext={Boolean(pageContext)}
          />
        ) : (
          <AgentTimeline
            task={agentTask}
            steps={agentSteps}
            busy={busy}
            onApprove={(step) => void handleApprove(step)}
            onReject={(step) => void handleReject(step)}
            onCancel={() => void handleCancelTask()}
          />
        )}
      </main>
      <Composer
        mode={mode}
        draft={draft}
        hasPageContext={Boolean(pageContext)}
        busy={busy}
        requireAllApprovals={requireAllApprovals}
        onToggleRequireAllApprovals={setRequireAllApprovals}
        onDraftChange={setDraft}
        onSubmit={(e) => void handleSubmit(e)}
      />
    </div>
  );
}
