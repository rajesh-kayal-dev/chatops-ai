import { pool } from "../../database/pool.js";
import type {
  ActionExecutionResult,
  BrowserAction,
  PageObservation,
} from "./action-validator.js";
import type { RiskLevel } from "./approval-gate.js";

export type BrowserTaskStatus =
  | "pending"
  | "observing"
  | "planning"
  | "awaiting_approval"
  | "executing"
  | "completed"
  | "failed"
  | "cancelled";

export type BrowserStepPhase = "observe" | "plan" | "approval" | "act";
export type ApprovalStatus = "not_required" | "pending" | "approved" | "rejected";

export interface BrowserAgentTaskRow {
  id: number;
  user_id: number;
  goal: string;
  status: BrowserTaskStatus;
  tab_id: number | null;
  tab_url: string | null;
  tab_title: string | null;
  current_step: number;
  max_steps: number;
  require_all_approvals: boolean;
  plan_summary: string | null;
  final_result: string | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface BrowserAgentStepRow {
  id: number;
  task_id: number;
  step_number: number;
  phase: BrowserStepPhase;
  observation_summary: {
    url: string;
    title: string;
    elementCount: number;
    textLength: number;
    hasScreenshot: boolean;
  } | null;
  thought: string | null;
  proposed_action: BrowserAction | null;
  approval_status: ApprovalStatus;
  risk_level: RiskLevel | null;
  approval_reason: string | null;
  approved_by: number | null;
  execution_result: ActionExecutionResult | null;
  created_at: string;
  updated_at: string;
}

export function summarizeObservation(observation: PageObservation) {
  return {
    url: observation.url,
    title: observation.title,
    elementCount: observation.elements.length,
    textLength: observation.text.length,
    hasScreenshot: Boolean(observation.screenshotBase64),
  };
}

export async function createTask(input: {
  userId: number;
  goal: string;
  tabId?: number;
  tabUrl?: string;
  tabTitle?: string;
  maxSteps?: number;
  requireAllApprovals?: boolean;
}): Promise<BrowserAgentTaskRow> {
  const result = await pool.query<BrowserAgentTaskRow>(
    `INSERT INTO browser_agent_tasks (
       user_id, goal, status, tab_id, tab_url, tab_title, max_steps, require_all_approvals
     ) VALUES ($1, $2, 'observing', $3, $4, $5, $6, $7)
     RETURNING *`,
    [
      input.userId,
      input.goal,
      input.tabId ?? null,
      input.tabUrl ?? null,
      input.tabTitle ?? null,
      input.maxSteps ?? 15,
      input.requireAllApprovals ?? false,
    ],
  );
  return result.rows[0];
}

export async function listTasksByUser(
  userId: number,
  limit = 25,
): Promise<BrowserAgentTaskRow[]> {
  const result = await pool.query<BrowserAgentTaskRow>(
    `SELECT * FROM browser_agent_tasks
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [userId, limit],
  );
  return result.rows;
}

export async function getTaskById(
  userId: number,
  taskId: number,
): Promise<{ task: BrowserAgentTaskRow; steps: BrowserAgentStepRow[] } | null> {
  const taskResult = await pool.query<BrowserAgentTaskRow>(
    `SELECT * FROM browser_agent_tasks WHERE id = $1 AND user_id = $2`,
    [taskId, userId],
  );
  const task = taskResult.rows[0];
  if (!task) return null;

  const stepsResult = await pool.query<BrowserAgentStepRow>(
    `SELECT * FROM browser_agent_steps WHERE task_id = $1 ORDER BY step_number ASC, id ASC`,
    [taskId],
  );
  return { task, steps: stepsResult.rows };
}

export async function updateTaskState(
  taskId: number,
  patch: {
    status?: BrowserTaskStatus;
    tabUrl?: string;
    tabTitle?: string;
    currentStep?: number;
    planSummary?: string;
    finalResult?: string;
    errorMessage?: string;
  },
): Promise<BrowserAgentTaskRow> {
  const fields: string[] = [];
  const values: unknown[] = [];

  if (patch.status !== undefined) {
    values.push(patch.status);
    fields.push(`status = $${values.length}`);
  }
  if (patch.tabUrl !== undefined) {
    values.push(patch.tabUrl);
    fields.push(`tab_url = $${values.length}`);
  }
  if (patch.tabTitle !== undefined) {
    values.push(patch.tabTitle);
    fields.push(`tab_title = $${values.length}`);
  }
  if (patch.currentStep !== undefined) {
    values.push(patch.currentStep);
    fields.push(`current_step = $${values.length}`);
  }
  if (patch.planSummary !== undefined) {
    values.push(patch.planSummary);
    fields.push(`plan_summary = $${values.length}`);
  }
  if (patch.finalResult !== undefined) {
    values.push(patch.finalResult);
    fields.push(`final_result = $${values.length}`);
  }
  if (patch.errorMessage !== undefined) {
    values.push(patch.errorMessage);
    fields.push(`error_message = $${values.length}`);
  }

  fields.push(`updated_at = NOW()`);
  values.push(taskId);

  const result = await pool.query<BrowserAgentTaskRow>(
    `UPDATE browser_agent_tasks SET ${fields.join(", ")} WHERE id = $${values.length} RETURNING *`,
    values,
  );
  return result.rows[0];
}

export async function createStep(input: {
  taskId: number;
  stepNumber: number;
  phase: BrowserStepPhase;
  observationSummary: ReturnType<typeof summarizeObservation> | null;
  thought: string;
  proposedAction: BrowserAction;
  approvalStatus: ApprovalStatus;
  riskLevel: RiskLevel;
  approvalReason: string;
}): Promise<BrowserAgentStepRow> {
  const result = await pool.query<BrowserAgentStepRow>(
    `INSERT INTO browser_agent_steps (
       task_id, step_number, phase, observation_summary, thought,
       proposed_action, approval_status, risk_level, approval_reason
     ) VALUES ($1, $2, $3, $4::jsonb, $5, $6::jsonb, $7, $8, $9)
     RETURNING *`,
    [
      input.taskId,
      input.stepNumber,
      input.phase,
      input.observationSummary ? JSON.stringify(input.observationSummary) : null,
      input.thought,
      JSON.stringify(input.proposedAction),
      input.approvalStatus,
      input.riskLevel,
      input.approvalReason,
    ],
  );
  return result.rows[0];
}

export async function getStepById(
  taskId: number,
  stepId: number,
): Promise<BrowserAgentStepRow | null> {
  const result = await pool.query<BrowserAgentStepRow>(
    `SELECT * FROM browser_agent_steps WHERE id = $1 AND task_id = $2`,
    [stepId, taskId],
  );
  return result.rows[0] ?? null;
}

export async function resolveStepApproval(input: {
  stepId: number;
  decision: "approved" | "rejected";
  approvedBy: number;
}): Promise<BrowserAgentStepRow> {
  const result = await pool.query<BrowserAgentStepRow>(
    `UPDATE browser_agent_steps
     SET approval_status = $1,
         approved_by = $2,
         phase = CASE WHEN $1 = 'approved' THEN 'act' ELSE 'approval' END,
         updated_at = NOW()
     WHERE id = $3
     RETURNING *`,
    [input.decision, input.approvedBy, input.stepId],
  );
  return result.rows[0];
}

export async function recordStepExecutionResult(
  stepId: number,
  executionResult: ActionExecutionResult,
): Promise<BrowserAgentStepRow> {
  const result = await pool.query<BrowserAgentStepRow>(
    `UPDATE browser_agent_steps
     SET execution_result = $1::jsonb,
         phase = 'act',
         updated_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [JSON.stringify(executionResult), stepId],
  );
  return result.rows[0];
}
