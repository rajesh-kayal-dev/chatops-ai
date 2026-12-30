import type { BrowserAction, PageObservation } from "./action-validator.js";

export type RiskLevel = "low" | "medium" | "high";

export interface ApprovalDecision {
  requiresApproval: boolean;
  riskLevel: RiskLevel;
  reason: string;
}

const HIGH_RISK_ACTION_PATTERN =
  /\b(delete|remove|destroy|erase|purge|submit|send|pay|purchase|buy|checkout|order|confirm|publish|post|transfer|wire|withdraw|authorize|grant|revoke|unsubscribe|logout|sign\s*out|deactivate|cancel\s+account)\b/i;

const SENSITIVE_FIELD_PATTERN =
  /\b(password|passcode|pin|secret|token|ssn|social\s*security|card\s*number|cvv|cvc|iban|routing|account\s*number|otp|2fa)\b/i;

export function evaluateApprovalGate(
  action: BrowserAction,
  observation: PageObservation,
  options?: { requireAllApprovals?: boolean },
): ApprovalDecision {
  if (action.type === "finish" || action.type === "wait" || action.type === "scroll") {
    return {
      requiresApproval: false,
      riskLevel: "low",
      reason: `${action.type} is a non-destructive read/navigation aid.`,
    };
  }

  if (options?.requireAllApprovals) {
    return {
      requiresApproval: true,
      riskLevel: "medium",
      reason: "Task requires human approval for every interactive step.",
    };
  }

  if (action.type === "navigate") {
    let sameOrigin: boolean;
    try {
      sameOrigin = new URL(action.url).origin === new URL(observation.url).origin;
    } catch {
      sameOrigin = false;
    }
    return {
      requiresApproval: true,
      riskLevel: sameOrigin ? "medium" : "high",
      reason: sameOrigin
        ? `Navigating within origin to ${action.url}.`
        : `Navigating to external origin ${action.url}.`,
    };
  }

  const target = observation.elements.find((el) => el.elementId === action.elementId);
  const targetSignals = [
    action.description,
    target?.text,
    target?.ariaLabel,
    target?.placeholder,
    target?.name,
    target?.type,
    target?.role,
    target?.href,
  ]
    .filter(Boolean)
    .join(" ");

  if (action.type === "type") {
    if (target?.type === "password" || SENSITIVE_FIELD_PATTERN.test(targetSignals)) {
      return {
        requiresApproval: true,
        riskLevel: "high",
        reason: "Typing into a sensitive or credential field requires explicit approval.",
      };
    }
    if (action.pressEnter && HIGH_RISK_ACTION_PATTERN.test(targetSignals)) {
      return {
        requiresApproval: true,
        riskLevel: "high",
        reason: "Submitting a potentially mutating form requires explicit approval.",
      };
    }
    return {
      requiresApproval: false,
      riskLevel: "low",
      reason: "Typing into a standard non-sensitive input field.",
    };
  }

  if (action.type === "click" || action.type === "select") {
    if (target?.type === "submit" || HIGH_RISK_ACTION_PATTERN.test(targetSignals)) {
      return {
        requiresApproval: true,
        riskLevel: "high",
        reason: `Action "${action.description}" may submit, mutate, or trigger an irreversible operation.`,
      };
    }
    return {
      requiresApproval: false,
      riskLevel: "low",
      reason: "Standard UI interaction with no destructive or submission signals.",
    };
  }

  return {
    requiresApproval: true,
    riskLevel: "medium",
    reason: "Unclassified action requires approval.",
  };
}
