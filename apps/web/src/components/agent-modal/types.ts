// Shared types and copy for the AgentModal demo sequence.

export type AgentMode = "chat" | "agent";

export type DemoScene = "toggle" | "files" | "working" | "progress";

export interface AgentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTryAgent: () => void;
}

export const DEMO_SCENES: { id: DemoScene; durationMs: number }[] = [
  { id: "toggle", durationMs: 2800 },
  { id: "files", durationMs: 3600 },
  { id: "working", durationMs: 3200 },
  { id: "progress", durationMs: 3400 },
];

export const AGENT_BENEFITS = [
  "Give it a folder to work on",
  "It runs in the background",
  "It asks when it needs you",
];

export const PROGRESS_TASKS = [
  "Read meeting recordings",
  "Pull out key points",
  "Find action items",
  "Write summary",
];
