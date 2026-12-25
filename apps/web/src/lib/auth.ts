import { apiRequest } from "./api";
import { rememberAccount } from "./accounts";
import type { Account } from "../components/workspace/types";

const RETURN_TO_KEY = "chatops_return_to";
const LOGIN_NOTICE_KEY = "chatops_login_notice";

export function safeReturnPath(value: string | null | undefined, fallback = "/"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return fallback;
  }
  try {
    const url = new URL(value, "http://chatops.local");
    if (url.origin !== "http://chatops.local") return fallback;
    if (url.pathname === "/login" || url.pathname.startsWith("/login/")) return fallback;
    return `${url.pathname}${url.search}`;
  } catch {
    return fallback;
  }
}

export function intendedPagePath(): string {
  if (typeof window === "undefined") return "/";
  if (window.location.pathname === "/login") {
    const next = safeReturnPath(new URLSearchParams(window.location.search).get("next"), "");
    if (next) return next;
    try {
      const saved = safeReturnPath(sessionStorage.getItem(RETURN_TO_KEY), "");
      if (saved) return saved;
    } catch {
      /* Storage may be blocked. */
    }
    return "/";
  }
  return `${window.location.pathname}${window.location.search}`;
}

export function rememberIntendedPage(path = intendedPagePath()): void {
  try {
    sessionStorage.setItem(RETURN_TO_KEY, safeReturnPath(path));
  } catch {
    /* Storage may be blocked. */
  }
}

export function readIntendedPage(): string {
  if (typeof window === "undefined") return "/";
  const fromQuery = safeReturnPath(new URLSearchParams(window.location.search).get("next"), "");
  if (fromQuery) return fromQuery;
  try {
    const saved = safeReturnPath(sessionStorage.getItem(RETURN_TO_KEY), "");
    if (saved) return saved;
  } catch {
    /* Storage may be blocked. */
  }
  return "/";
}

export function clearIntendedPage(): void {
  try {
    sessionStorage.removeItem(RETURN_TO_KEY);
  } catch {
    /* Storage may be blocked. */
  }
}

export function rememberLoginNotice(message: string): void {
  try {
    sessionStorage.setItem(LOGIN_NOTICE_KEY, message);
  } catch {
    /* Storage may be blocked. */
  }
}

export function takeLoginNotice(): string {
  try {
    const message = sessionStorage.getItem(LOGIN_NOTICE_KEY);
    if (message) sessionStorage.removeItem(LOGIN_NOTICE_KEY);
    return message ?? "";
  } catch {
    return "";
  }
}

export interface AuthSessionResponse {
  access_token: string;
  token_type: string;
  user: Account;
}

function persistSession(data: AuthSessionResponse): AuthSessionResponse {
  localStorage.setItem("chatops_token", data.access_token);
  if (data.user) {
    rememberAccount(data.user, data.access_token);
  }
  return data;
}

export async function loginWithEmail(
  email: string,
  password: string
): Promise<AuthSessionResponse> {
  const data = await apiRequest<AuthSessionResponse>("/api/auth/login", "", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  return persistSession(data);
}

export async function registerWithEmail(
  name: string,
  email: string,
  password: string
): Promise<AuthSessionResponse> {
  await apiRequest("/api/auth/register", "", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password,
    }),
  });
  return loginWithEmail(email, password);
}

export async function startGoogleAuth(): Promise<void> {
  const { url } = await apiRequest<{ url: string }>("/api/auth/google/url", "");
  if (new URL(url).origin !== "https://accounts.google.com") {
    throw new Error("Invalid Google authorization URL.");
  }
  rememberIntendedPage();
  window.location.assign(url);
}

export async function exchangeGoogleCode(
  code: string
): Promise<AuthSessionResponse> {
  const data = await apiRequest<AuthSessionResponse>(
    "/api/auth/google/exchange",
    "",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    }
  );
  return persistSession(data);
}
