import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Sparkles,
  Square,
  X,
  XCircle,
} from "lucide-react";
import type { BrowserAgentStep, BrowserAgentTask } from "../../lib/types";

interface AgentTimelineProps {
  task: BrowserAgentTask | null;
  steps: BrowserAgentStep[];
  busy: boolean;
  onApprove: (step: BrowserAgentStep) => void;
  onReject: (step: BrowserAgentStep) => void;
  onCancel: () => void;
}

function statusLabel(status: BrowserAgentTask["status"]): string {
  switch (status) {
    case "observing":
      return "Observing page";
    case "planning":
      return "Planning next step";
    case "awaiting_approval":
      return "Awaiting approval";
    case "executing":
      return "Executing action";
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
    default:
      return "Pending";
  }
}

export function AgentTimeline({
  task,
  steps,
  busy,
  onApprove,
  onReject,
  onCancel,
}: AgentTimelineProps) {
  if (!task) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-7 py-10 text-center">
        <div className="grid h-11 w-11 place-items-center rounded-2xl border border-line bg-surface text-strong">
          <Sparkles size={19} aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-[14px] font-semibold tracking-[-0.01em] text-strong">
          Browser Agent
        </h2>
        <p className="mt-1.5 max-w-[260px] text-[11.5px] leading-relaxed text-muted">
          Describe a task below. ChatOps observes the active tab, plans each step with Gemini, and pauses at the Approval Gate for sensitive actions.
        </p>
      </div>
    );
  }

  const isTerminal =
    task.status === "completed" ||
    task.status === "failed" ||
    task.status === "cancelled";

  return (
    <div className="flex flex-col gap-3 px-4 py-4">
      <div className="rounded-xl border border-line bg-panel p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              {!isTerminal && (
                <Loader2
                  size={12}
                  className="shrink-0 animate-spin text-subtle"
                  aria-hidden="true"
                />
              )}
              {task.status === "completed" && (
                <CheckCircle2
                  size={12}
                  className="shrink-0 text-[#a9c7ad]"
                  aria-hidden="true"
                />
              )}
              {(task.status === "failed" || task.status === "cancelled") && (
                <XCircle
                  size={12}
                  className="shrink-0 text-danger"
                  aria-hidden="true"
                />
              )}
              <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted">
                {statusLabel(task.status)} · Step {task.current_step}/{task.max_steps}
              </span>
            </div>
            <p className="mt-1 text-[12px] font-medium text-strong">
              {task.goal}
            </p>
          </div>
          {!isTerminal && (
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-[10px] text-subtle transition-colors hover:bg-surface-hover hover:text-ink disabled:opacity-45"
            >
              <Square size={10} aria-hidden="true" />
              <span>Stop</span>
            </button>
          )}
        </div>

        {task.final_result && (
          <div className="mt-2.5 rounded-lg border border-line-subtle bg-canvas/80 p-2.5 text-[11.5px] leading-relaxed text-ink">
            {task.final_result}
          </div>
        )}

        {task.error_message && (
          <div
            role="alert"
            className="mt-2.5 rounded-lg border border-danger/25 bg-danger/10 p-2.5 text-[11px] text-danger"
          >
            {task.error_message}
          </div>
        )}
      </div>

      {steps.map((step) => {
        const isPendingApproval = step.approval_status === "pending";
        const action = step.proposed_action;

        return (
          <article
            key={step.id}
            className={`rounded-xl border p-3 ${
              isPendingApproval
                ? "border-line-strong bg-surface"
                : "border-line-subtle bg-panel/70"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[9.5px] font-medium uppercase tracking-[0.14em] text-muted">
                Step {step.step_number} · {action?.type ?? step.phase}
              </span>
              {step.risk_level && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[9.5px] font-medium uppercase ${
                    step.risk_level === "high"
                      ? "bg-danger/15 text-danger"
                      : step.risk_level === "medium"
                        ? "bg-surface-hover text-ink"
                        : "bg-canvas text-muted"
                  }`}
                >
                  {step.risk_level} risk
                </span>
              )}
            </div>

            {step.thought && (
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-subtle">
                {step.thought}
              </p>
            )}

            {action && (
              <div className="mt-2 rounded-lg border border-line-subtle bg-canvas/70 px-2.5 py-2 text-[11px] text-ink">
                {"description" in action ? action.description : action.summary}
              </div>
            )}

            {isPendingApproval && (
              <div className="mt-2.5 rounded-lg border border-line bg-canvas p-2.5">
                <div className="flex items-start gap-2">
                  <ShieldAlert
                    size={14}
                    className="mt-0.5 shrink-0 text-strong"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-strong">
                      Approval Gate
                    </p>
                    <p className="mt-0.5 text-[10.5px] leading-relaxed text-subtle">
                      {step.approval_reason ||
                        "Confirm before executing this browser action."}
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onApprove(step)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-light px-2.5 py-1.5 text-[11px] font-medium text-on-light transition-colors hover:bg-light-hover disabled:opacity-45"
                  >
                    <Check size={12} aria-hidden="true" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onReject(step)}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11px] font-medium text-ink transition-colors hover:bg-surface-hover disabled:opacity-45"
                  >
                    <X size={12} aria-hidden="true" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            )}

            {step.execution_result && (
              <div className="mt-2 flex items-center gap-1.5 text-[10.5px]">
                {step.execution_result.ok ? (
                  <>
                    <Check size={11} className="shrink-0 text-[#a9c7ad]" aria-hidden="true" />
                    <span className="text-subtle">
                      {step.execution_result.message || "Executed"}
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle size={11} className="shrink-0 text-danger" aria-hidden="true" />
                    <span className="text-danger">
                      {step.execution_result.error || "Action failed"}
                    </span>
                  </>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
