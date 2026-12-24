import { apiRequest } from "./api";
import { rememberAccount } from "./accounts";
import type { Account } from "../components/workspace/types";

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
