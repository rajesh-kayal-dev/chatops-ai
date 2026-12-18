export type UserRole = "USER" | "ADMIN";
export interface User {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  avatar_url?: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}
export interface Conversation { id: number; user_id: number; title: string; created_at: string; updated_at: string; }
export interface Message { id: number; conversation_id: number; role: "user" | "assistant"; content: string; created_at: string; }
