import { z } from "zod";

export const domElementSchema = z.object({
  elementId: z.string().trim().min(1).max(64),
  tag: z.string().trim().min(1).max(32),
  role: z.string().trim().max(64).optional(),
  type: z.string().trim().max(64).optional(),
  name: z.string().trim().max(128).optional(),
  text: z.string().trim().max(300).optional(),
  placeholder: z.string().trim().max(200).optional(),
  ariaLabel: z.string().trim().max(200).optional(),
  href: z.string().trim().max(2048).optional(),
  value: z.string().trim().max(500).optional(),
  disabled: z.boolean().optional(),
});

export const pageObservationSchema = z.object({
  tabId: z.number().int().positive().optional(),
  url: z.string().trim().min(1).max(4096),
  title: z.string().trim().max(512).default(""),
  text: z.string().max(40_000).default(""),
  elements: z.array(domElementSchema).max(200).default([]),
  screenshotBase64: z.string().max(4_000_000).optional(),
  capturedAt: z.number().int().nonnegative().optional(),
});

export const actionExecutionResultSchema = z.object({
  ok: z.boolean(),
  actionType: z.string().trim().min(1).max(32),
  message: z.string().max(1000).optional(),
  error: z.string().max(1000).optional(),
});

const safeHttpUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine((raw) => {
    try {
      const parsed = new URL(raw);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }, "Only http and https URLs are permitted.");

export const browserActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("click"),
    elementId: z.string().trim().min(1).max(64),
    description: z.string().trim().min(1).max(300),
  }),
  z.object({
    type: z.literal("type"),
    elementId: z.string().trim().min(1).max(64),
    text: z.string().max(4000),
    clearFirst: z.boolean().optional().default(true),
    pressEnter: z.boolean().optional().default(false),
    description: z.string().trim().min(1).max(300),
  }),
  z.object({
    type: z.literal("select"),
    elementId: z.string().trim().min(1).max(64),
    value: z.string().max(500),
    description: z.string().trim().min(1).max(300),
  }),
  z.object({
    type: z.literal("scroll"),
    direction: z.enum(["up", "down", "top", "bottom"]),
    amount: z.number().int().min(50).max(5000).optional(),
    description: z.string().trim().min(1).max(300),
  }),
  z.object({
    type: z.literal("navigate"),
    url: safeHttpUrlSchema,
    description: z.string().trim().min(1).max(300),
  }),
  z.object({
    type: z.literal("wait"),
    ms: z.number().int().min(100).max(10_000),
    description: z.string().trim().min(1).max(300),
  }),
  z.object({
    type: z.literal("finish"),
    summary: z.string().trim().min(1).max(4000),
  }),
]);

export const structuredActionPlanSchema = z.object({
  thought: z.string().trim().min(1).max(2000),
  planSummary: z.string().trim().max(1000).optional(),
  action: browserActionSchema,
});

export type DomElementSnapshot = z.infer<typeof domElementSchema>;
export type PageObservation = z.infer<typeof pageObservationSchema>;
export type ActionExecutionResult = z.infer<typeof actionExecutionResultSchema>;
export type BrowserAction = z.infer<typeof browserActionSchema>;
export type StructuredActionPlan = z.infer<typeof structuredActionPlanSchema>;

export function validateAction(
  candidate: unknown,
  observation: PageObservation,
): { ok: true; action: BrowserAction } | { ok: false; error: string } {
  const parsed = browserActionSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues.map((issue) => issue.message).join("; ") || "Invalid browser action.",
    };
  }

  const action = parsed.data;
  if (action.type === "click" || action.type === "type" || action.type === "select") {
    const target = observation.elements.find((el) => el.elementId === action.elementId);
    if (!target) {
      return {
        ok: false,
        error: `Target element "${action.elementId}" was not found in the current page observation.`,
      };
    }
    if (target.disabled) {
      return {
        ok: false,
        error: `Target element "${action.elementId}" is disabled.`,
      };
    }
  }

  return { ok: true, action };
}
