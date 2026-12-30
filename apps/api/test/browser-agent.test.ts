import assert from "node:assert/strict";
import { after, before, mock, test } from "node:test";
import type { AddressInfo } from "node:net";
import express from "express";

process.env.APP_SECRET_KEY = "isolated-browser-agent-test-secret-key";

const { pool } = await import("../src/database/pool.js");
const { validateAction } = await import(
  "../src/modules/browser-agent/action-validator.js"
);
const { evaluateApprovalGate } = await import(
  "../src/modules/browser-agent/approval-gate.js"
);
const {
  startBrowserAgentTask,
  handleApprovalDecision,
  continueBrowserAgentTask,
} = await import("../src/modules/browser-agent/orchestrator.service.js");
const { browserAgentRouter } = await import(
  "../src/modules/browser-agent/browser-agent.routes.js"
);

const app = express();
app.use(express.json());
app.use("/api/browser-agent", browserAgentRouter);
const server = app.listen(0, "127.0.0.1");
let baseUrl = "";

before(async () => {
  if (!server.listening) {
    await new Promise<void>((resolve) => server.once("listening", resolve));
  }
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
  await pool.end();
});

const sampleObservation = {
  tabId: 10,
  url: "https://example.com/dashboard",
  title: "Example Dashboard",
  text: "Welcome to Example Dashboard",
  elements: [
    { elementId: "el-1", tag: "input", type: "search", placeholder: "Search" },
    { elementId: "el-2", tag: "input", type: "password", name: "password" },
    { elementId: "el-3", tag: "button", text: "Delete Account" },
    { elementId: "el-4", tag: "button", text: "Next Page" },
    { elementId: "el-5", tag: "button", text: "Disabled", disabled: true },
  ],
};

test("action-validator enforces valid elementIds, non-disabled targets, and safe HTTP URLs", () => {
  const validClick = validateAction(
    { type: "click", elementId: "el-4", description: "Click Next Page" },
    sampleObservation,
  );
  assert.equal(validClick.ok, true);

  const missingEl = validateAction(
    { type: "click", elementId: "el-999", description: "Missing" },
    sampleObservation,
  );
  assert.equal(missingEl.ok, false);

  const disabledEl = validateAction(
    { type: "click", elementId: "el-5", description: "Click disabled" },
    sampleObservation,
  );
  assert.equal(disabledEl.ok, false);

  const unsafeNav = validateAction(
    { type: "navigate", url: "javascript:alert(1)", description: "XSS" },
    sampleObservation,
  );
  assert.equal(unsafeNav.ok, false);

  const safeNav = validateAction(
    { type: "navigate", url: "https://example.com/next", description: "Go next" },
    sampleObservation,
  );
  assert.equal(safeNav.ok, true);
});

test("approval-gate classifies low, medium, and high risk actions accurately", () => {
  const scrollGate = evaluateApprovalGate(
    { type: "scroll", direction: "down", description: "Scroll down" },
    sampleObservation,
  );
  assert.equal(scrollGate.requiresApproval, false);
  assert.equal(scrollGate.riskLevel, "low");

  const searchTypeGate = evaluateApprovalGate(
    {
      type: "type",
      elementId: "el-1",
      text: "hello",
      clearFirst: true,
      pressEnter: false,
      description: "Type search query",
    },
    sampleObservation,
  );
  assert.equal(searchTypeGate.requiresApproval, false);

  const passwordGate = evaluateApprovalGate(
    {
      type: "type",
      elementId: "el-2",
      text: "secret",
      clearFirst: true,
      pressEnter: false,
      description: "Enter password",
    },
    sampleObservation,
  );
  assert.equal(passwordGate.requiresApproval, true);
  assert.equal(passwordGate.riskLevel, "high");

  const deleteClickGate = evaluateApprovalGate(
    { type: "click", elementId: "el-3", description: "Click Delete Account" },
    sampleObservation,
  );
  assert.equal(deleteClickGate.requiresApproval, true);
  assert.equal(deleteClickGate.riskLevel, "high");

  const sameOriginNav = evaluateApprovalGate(
    { type: "navigate", url: "https://example.com/settings", description: "Go to settings" },
    sampleObservation,
  );
  assert.equal(sameOriginNav.requiresApproval, true);
  assert.equal(sameOriginNav.riskLevel, "medium");

  const externalNav = evaluateApprovalGate(
    { type: "navigate", url: "https://other.example.org/", description: "Go external" },
    sampleObservation,
  );
  assert.equal(externalNav.requiresApproval, true);
  assert.equal(externalNav.riskLevel, "high");

  const forcedGate = evaluateApprovalGate(
    { type: "click", elementId: "el-4", description: "Click Next Page" },
    sampleObservation,
    { requireAllApprovals: true },
  );
  assert.equal(forcedGate.requiresApproval, true);
});

test("orchestrator pauses at approval gate, executes on approval, and finishes on next observation", async () => {
  const now = new Date().toISOString();
  const taskRow = {
    id: 1,
    user_id: 7,
    goal: "Delete the account",
    status: "observing",
    tab_id: 10,
    tab_url: sampleObservation.url,
    tab_title: sampleObservation.title,
    current_step: 0,
    max_steps: 10,
    require_all_approvals: false,
    plan_summary: null as string | null,
    final_result: null as string | null,
    error_message: null as string | null,
    created_at: now,
    updated_at: now,
  };
  const steps: Record<string, unknown>[] = [];
  let stepSeq = 1;

  const queryMock = mock.method(pool, "query", async (sql: string, values?: unknown[]) => {
    if (sql.includes("INSERT INTO browser_agent_tasks")) {
      return { rows: [{ ...taskRow }] };
    }
    if (sql.includes("SELECT * FROM browser_agent_tasks WHERE id = $1")) {
      return { rows: [{ ...taskRow }] };
    }
    if (sql.includes("SELECT * FROM browser_agent_steps WHERE task_id = $1")) {
      return { rows: steps.map((s) => ({ ...s })) };
    }
    if (sql.includes("UPDATE browser_agent_tasks SET")) {
      const setClause = sql.split("SET")[1].split("WHERE")[0];
      const assignments = setClause.split(",").map((s) => s.trim());
      assignments.forEach((assign) => {
        const match = assign.match(/^(\w+)\s*=\s*\$(\d+)/);
        if (!match || !values) return;
        const col = match[1];
        const idx = Number(match[2]) - 1;
        (taskRow as Record<string, unknown>)[col] = values[idx];
      });
      return { rows: [{ ...taskRow }] };
    }
    if (sql.includes("INSERT INTO browser_agent_steps")) {
      const step = {
        id: stepSeq++,
        task_id: values?.[0],
        step_number: values?.[1],
        phase: values?.[2],
        observation_summary: JSON.parse(String(values?.[3] ?? "null")),
        thought: values?.[4],
        proposed_action: JSON.parse(String(values?.[5] ?? "null")),
        approval_status: values?.[6],
        risk_level: values?.[7],
        approval_reason: values?.[8],
        approved_by: null,
        execution_result: null,
        created_at: now,
        updated_at: now,
      };
      steps.push(step);
      return { rows: [{ ...step }] };
    }
    if (sql.includes("UPDATE browser_agent_steps") && sql.includes("approval_status = $1")) {
      const step = steps.find((s) => s.id === values?.[2]);
      if (step) {
        step.approval_status = values?.[0];
        step.approved_by = values?.[1];
        step.phase = values?.[0] === "approved" ? "act" : "approval";
      }
      return { rows: step ? [{ ...step }] : [] };
    }
    if (sql.includes("SELECT * FROM browser_agent_steps WHERE id = $1")) {
      const step = steps.find((s) => s.id === values?.[0]);
      return { rows: step ? [{ ...step }] : [] };
    }
    if (sql.includes("UPDATE browser_agent_steps") && sql.includes("execution_result = $1")) {
      const step = steps.find((s) => s.id === values?.[1]);
      if (step) {
        step.execution_result = JSON.parse(String(values?.[0] ?? "null"));
      }
      return { rows: step ? [{ ...step }] : [] };
    }
    return { rows: [] };
  });

  try {
    const startOutcome = await startBrowserAgentTask(
      {
        userId: 7,
        goal: "Delete the account",
        observation: sampleObservation,
      },
      {
        planner: async () => ({
          thought: "Need to click Delete Account button",
          planSummary: "Click delete and confirm",
          action: {
            type: "click",
            elementId: "el-3",
            description: "Click Delete Account",
          },
        }),
      },
    );

    assert.equal(startOutcome.awaitingApproval, true);
    assert.equal(startOutcome.nextAction, null);
    assert.equal(startOutcome.task.status, "awaiting_approval");
    assert.equal(startOutcome.step.approval_status, "pending");

    const approved = await handleApprovalDecision({
      userId: 7,
      taskId: 1,
      stepId: startOutcome.step.id,
      decision: "approved",
    });

    assert.equal(approved.task.status, "executing");
    assert.equal(approved.actionToExecute?.type, "click");

    const finishOutcome = await continueBrowserAgentTask(
      {
        userId: 7,
        taskId: 1,
        stepId: startOutcome.step.id,
        executionResult: { ok: true, actionType: "click", message: "Clicked el-3" },
        observation: {
          ...sampleObservation,
          text: "Account deleted.",
        },
      },
      {
        planner: async () => ({
          thought: "The account has been deleted.",
          action: {
            type: "finish",
            summary: "Deleted the account successfully.",
          },
        }),
      },
    );

    assert.equal(finishOutcome.task.status, "completed");
    assert.equal(finishOutcome.task.final_result, "Deleted the account successfully.");
  } finally {
    queryMock.mock.restore();
  }
});

test("browser-agent routes require authentication", async () => {
  const res = await fetch(`${baseUrl}/api/browser-agent/tasks`);
  assert.equal(res.status, 401);
});
