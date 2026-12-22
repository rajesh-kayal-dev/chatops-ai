import type { Account } from "../components/workspace/types";

export interface SavedAccount { user: Account; token: string; }
export function savedAccounts(): SavedAccount[] {
  try {
    const value = JSON.parse(sessionStorage.getItem("chatops_accounts") ?? "[]") as SavedAccount[];
    return Array.isArray(value) ? value.filter((item) => typeof item.token === "string" && Number.isSafeInteger(item.user?.id)) : [];
  } catch { return []; }
}
export function rememberAccount(user: Account, token: string) {
  sessionStorage.setItem("chatops_accounts", JSON.stringify([{ user, token }, ...savedAccounts().filter((item) => item.user.id !== user.id)].slice(0, 8)));
}
