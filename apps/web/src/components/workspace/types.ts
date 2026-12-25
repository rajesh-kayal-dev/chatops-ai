export interface Account { id: number; name: string; email: string; role: "USER" | "ADMIN"; phone?: string | null; avatar_url?: string | null; }
export interface Conversation { id: number; title: string; updated_at?: string; }
export interface GeneratedImageData {
  id: string;
  prompt: string;
  provider: "gemini" | "cloudflare";
  model: string;
  url: string;
  width: number;
  height: number;
  createdAt: string;
}

export interface MessageMetadata {
  code?: string;
  retryable?: boolean;
  prompt?: string;
  retried?: boolean;
}

export interface Message {
  id: number;
  role: "user" | "assistant";
  content: string;
  kind?: "text" | "image" | "error" | "image-loading";
  image_id?: string | null;
  image?: GeneratedImageData | null;
  metadata?: MessageMetadata | null;
  progress?: number;
  stage?: string;
  created_at?: string;
}
export type ProjectMemory = "default" | "isolated" | "shared";
export interface Project { id: string; name: string; chat_ids: number[]; iconId?: string; color?: string; memory?: ProjectMemory; }
export interface Action { name: string; description: string; args: Record<string, unknown>; }
export interface StreamEvent { type?: string; delta?: string; error?: string; name?: string; result?: Record<string, unknown>; conversation_id?: number; message_id?: number; user_message_id?: number; response?: string; title?: string; title_pending?: boolean; }
export type Mode = "DeepThink" | "Quick Answer" | "Balanced";
