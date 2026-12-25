export interface Account { id: number; name: string; email: string; role: "USER" | "ADMIN"; phone?: string | null; avatar_url?: string | null; }
export interface Conversation { id: number; title: string; updated_at?: string; }
export interface GeneratedImageItem { id: string; prompt: string; provider: "gemini" | "cloudflare"; model: string; url: string; width: number; height: number; createdAt: string; }
export interface ImageFailureInfo { code: "IMAGE_UNAVAILABLE" | "QUOTA_LIMIT"; message: string; retryable: boolean; prompt: string; model: "auto" | "gemini" | "cloudflare"; }
export interface Message { id: number; role: "user" | "assistant"; content: string; kind?: "text" | "image" | "error"; createdAt?: string; imageId?: string | null; image?: GeneratedImageItem | null; imageProgress?: number; metadata?: { imageError?: ImageFailureInfo } | null; }
export type ProjectMemory = "default" | "isolated" | "shared";
export interface Project { id: string; name: string; chat_ids: number[]; iconId?: string; color?: string; memory?: ProjectMemory; }
export interface Action { name: string; description: string; args: Record<string, unknown>; }
export interface StreamEvent { type?: string; kind?: "text" | "image" | "error"; delta?: string; error?: string; name?: string; result?: Record<string, unknown>; conversation_id?: number; message_id?: number; user_message_id?: number; response?: string; title?: string; title_pending?: boolean; }
export type Mode = "DeepThink" | "Quick Answer" | "Balanced";
