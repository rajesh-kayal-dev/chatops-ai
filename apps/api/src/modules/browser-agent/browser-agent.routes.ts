import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { AuthedRequest, requireAuth } from "../../middleware/auth.js";
import { HttpError } from "../../middleware/errors.js";
import {
  actionExecutionResultSchema,
  pageObservationSchema,
} from "./action-validator.js";
import { getTaskById, listTasksByUser } from "./browser-agent.repository.js";
import {
  cancelBrowserAgentTask,
  continueBrowserAgentTask,
  handleApprovalDecision,
  startBrowserAgentTask,
} from "./orchestrator.service.js";

export const browserAgentRouter = Router();
const browserAgentLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { detail: "Too many browser agent requests. Try again later." },
});
browserAgentRouter.use(browserAgentLimit);
browserAgentRouter.use(requireAuth);

const createTaskBodySchema = z.object({
  goal: z.string().trim().min(1).max(2000),
  observation: pageObservationSchema,
  maxSteps: z.number().int().min(1).max(30).optional(),
  requireAllApprovals: z.boolean().optional(),
});

const observeBodySchema = z.object({
  stepId: z.number().int().positive().optional(),
  executionResult: actionExecutionResultSchema.optional(),
  observation: pageObservationSchema,
});

const approveBodySchema = z.object({
  stepId: z.number().int().positive(),
  decision: z.enum(["approved", "rejected"]),
});

function parseTaskId(raw: string): number {
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new HttpError(400, "Invalid task ID.");
  }
  return id;
}

browserAgentRouter.get("/tasks", async (req: AuthedRequest, res, next) => {
  try {
    const tasks = await listTasksByUser(req.user!.id);
    res.json({ tasks });
  } catch (error) {
    next(error);
  }
});

browserAgentRouter.get("/tasks/:id", async (req: AuthedRequest, res, next) => {
  try {
    const taskId = parseTaskId(String(req.params.id));
    const record = await getTaskById(req.user!.id, taskId);
    if (!record) {
      throw new HttpError(404, "Browser agent task not found.");
    }
    res.json(record);
  } catch (error) {
    next(error);
  }
});

browserAgentRouter.post("/tasks", async (req: AuthedRequest, res, next) => {
  try {
    const body = createTaskBodySchema.parse(req.body);
    const outcome = await startBrowserAgentTask({
      userId: req.user!.id,
      goal: body.goal,
      observation: body.observation,
      maxSteps: body.maxSteps,
      requireAllApprovals: body.requireAllApprovals,
    });
    res.status(201).json(outcome);
  } catch (error) {
    next(error);
  }
});

browserAgentRouter.post("/tasks/:id/observe", async (req: AuthedRequest, res, next) => {
  try {
    const taskId = parseTaskId(String(req.params.id));
    const body = observeBodySchema.parse(req.body);
    const outcome = await continueBrowserAgentTask({
      userId: req.user!.id,
      taskId,
      stepId: body.stepId,
      executionResult: body.executionResult,
      observation: body.observation,
    });
    res.json(outcome);
  } catch (error) {
    next(error);
  }
});

browserAgentRouter.post("/tasks/:id/approve", async (req: AuthedRequest, res, next) => {
  try {
    const taskId = parseTaskId(String(req.params.id));
    const body = approveBodySchema.parse(req.body);
    const result = await handleApprovalDecision({
      userId: req.user!.id,
      taskId,
      stepId: body.stepId,
      decision: body.decision,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

browserAgentRouter.post("/tasks/:id/cancel", async (req: AuthedRequest, res, next) => {
  try {
    const taskId = parseTaskId(String(req.params.id));
    const task = await cancelBrowserAgentTask({
      userId: req.user!.id,
      taskId,
    });
    res.json({ task });
  } catch (error) {
    next(error);
  }
});
