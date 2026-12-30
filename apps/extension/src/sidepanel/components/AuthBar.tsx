import { useState, type FormEvent } from "react";
import { LogOut, Plug, PlugZap } from "lucide-react";
import { DEFAULT_API_BASE_URL, loginWithPassword } from "../../lib/api";
import type { AuthSession } from "../../lib/types";

interface AuthBarProps {
  session: AuthSession | null;
  wsConnected: boolean;
  onSessionChange: (session: AuthSession | null) => void;
  onLogout: () => void;
}

export function AuthBar({
  session,
  wsConnected,
  onSessionChange,
  onLogout,
}: AuthBarProps) {
  const [expanded, setExpanded] = useState(false);
  const [apiBaseUrl, setApiBaseUrl] = useState(
    session?.apiBaseUrl ?? DEFAULT_API_BASE_URL,
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const nextSession = await loginWithPassword({
        apiBaseUrl: apiBaseUrl.trim() || DEFAULT_API_BASE_URL,
        email: email.trim(),
        password,
      });
      onSessionChange(nextSession);
      setPassword("");
      setExpanded(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setLoading(false);
    }
  }

  if (session) {
    return (
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line-subtle bg-panel/90 px-4 py-2 text-[10.5px]">
        <div className="flex min-w-0 items-center gap-2">
          <PlugZap
            size={12}
            className={wsConnected ? "shrink-0 text-[#a9c7ad]" : "shrink-0 text-muted"}
            aria-hidden="true"
          />
          <span className="truncate text-subtle">
            {session.user.email}
            <span className="text-muted">
              {" "}
              · {wsConnected ? "Live WS" : "REST"}
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-0.5 text-[10px] text-subtle transition-colors hover:bg-surface-hover hover:text-ink"
        >
          <LogOut size={10} aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    );
  }

  return (
    <div className="shrink-0 border-b border-line-subtle bg-panel/90 px-4 py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10.5px] text-muted">
          <Plug size={12} aria-hidden="true" />
          <span>Not connected to ChatOps API</span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="rounded-md border border-line bg-surface px-2 py-0.5 text-[10px] font-medium text-ink transition-colors hover:bg-surface-hover"
        >
          {expanded ? "Close" : "Connect"}
        </button>
      </div>

      {expanded && (
        <form onSubmit={(e) => void handleLogin(e)} className="mt-2.5 flex flex-col gap-2">
          <input
            type="url"
            value={apiBaseUrl}
            onChange={(e) => setApiBaseUrl(e.target.value)}
            placeholder="http://localhost:8000"
            aria-label="Backend API URL"
            required
            className="rounded-lg border border-line bg-input px-2.5 py-1.5 text-[11px] text-ink outline-none focus:border-line-strong"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            aria-label="Email"
            required
            className="rounded-lg border border-line bg-input px-2.5 py-1.5 text-[11px] text-ink outline-none focus:border-line-strong"
          />
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password"
            aria-label="Password"
            required
            className="rounded-lg border border-line bg-input px-2.5 py-1.5 text-[11px] text-ink outline-none focus:border-line-strong"
          />
          {error && (
            <p role="alert" className="text-[10.5px] text-danger">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-light px-3 py-1.5 text-[11px] font-medium text-on-light transition-colors hover:bg-light-hover disabled:opacity-45"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
      )}
    </div>
  );
}
