export interface Account {
  id: number;
  name: string;
  email: string;
  role: "USER" | "ADMIN";
  phone?: string | null;
  avatar_url?: string | null;
}

export interface Conversation {
  id: number;
  title: string;
  projectId: string | null;
  updated_at?: string;
}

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

export type SourceStatus = "Reading" | "Indexed" | "Verified";
export type SourceCategory = "All" | "News" | "Official" | "Wiki";

export interface WebSearchSource {
  id: number;
  title: string;
  url: string;
  domain: string;
  snippet: string;
  status: SourceStatus;
  category: Exclude<SourceCategory, "All">;
}

export interface WebSearchState {
  active: boolean;
  query?: string;
  sources: WebSearchSource[];
  done?: boolean;
}

export interface MessageMetadata {
  code?: string;
  retryable?: boolean;
  prompt?: string;
  retried?: boolean;
  webToolsSnapshot?: boolean;
}

export interface Message {
  id: number;
  role: "user" | "assistant";
  content: string;
  kind?: "text" | "image" | "error" | "image-loading";
  image_id?: string | null;
  image?: GeneratedImageData | null;
  metadata?: MessageMetadata | null;
  webSearch?: WebSearchState;
  progress?: number;
  stage?: string;
  created_at?: string;
}

export type ProjectMemory = "default" | "isolated" | "shared";
export interface Project {
  id: string;
  name: string;
  chat_ids: number[];
  iconId?: string;
  color?: string;
  memory?: ProjectMemory;
}

export interface Action {
  name: string;
  description: string;
  args: Record<string, unknown>;
}

export interface StreamEvent {
  type?: string;
  delta?: string;
  token?: string;
  error?: string;
  name?: string;
  query?: string;
  id?: number;
  status?: SourceStatus;
  source?: WebSearchSource;
  result?: Record<string, unknown>;
  conversation_id?: number;
  message_id?: number;
  user_message_id?: number;
  response?: string;
  title?: string;
  title_pending?: boolean;
}

export type Mode = "DeepThink" | "Quick Answer" | "Balanced";
