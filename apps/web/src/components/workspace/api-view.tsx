"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Copy, KeyRound, RotateCw, Trash2 } from "lucide-react";
import { apiRequest, requestError } from "../../lib/api";

interface ApiKeyRow {
  id: string;
  name: string;
  key_prefix: string;
  expires_at: string | null;
  created_at: string;
  last_used_at: string | null;
}

interface ApiViewProps {
  token: string;
  resolvedTheme: "dark" | "light";
  onBack: () => void;
  onRequireAuth: () => void;
  onToast: (message: string) => void;
}

export function ApiView({
  token,
  resolvedTheme,
  onBack,
  onRequireAuth,
  onToast,
}: ApiViewProps) {
  const [screen, setScreen] = useState<"landing" | "auth" | "keys">("landing");
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [keyName, setKeyName] = useState("");
  const [expiresInDays, setExpiresInDays] = useState<string>("30");
  const [createdPlaintext, setCreatedPlaintext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const loadKeys = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      const rows = await apiRequest<ApiKeyRow[]>("/api/workspace/api-keys", token);
      setKeys(rows);
    } catch (err) {
      setError(requestError(err));
    } finally {
      setBusy(false);
    }
  }, [token]);

  useEffect(() => {
    if (token && screen === "auth") {
      setScreen("keys");
    }
    if (token && screen === "keys") {
      void loadKeys();
    }
  }, [token, screen, loadKeys]);

  // Exact radial wave curves + floating square nodes canvas from template
  useEffect(() => {
    if (screen !== "landing") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let t = 0;

    const curves = 16;
    const nodes = Array.from({ length: 12 }, (_, i) => ({
      curve: (i * 3) % curves,
      speed: 0.08 + (i % 4) * 0.025,
      offset: (i * 0.17) % 1,
      size: 4 + (i % 2) * 2,
    }));

    const render = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || window.innerWidth || 1200;
      const h = canvas.clientHeight || window.innerHeight || 640;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const isLight = resolvedTheme === "light";
      const lineBase = isLight ? "20, 20, 18" : "242, 241, 235";
      const midY = h * 0.5;

      for (let i = 0; i < curves; i += 1) {
        const norm = (i / (curves - 1)) * 2 - 1;
        const amp = norm * h * 0.48 + Math.sin(t + i * 0.35) * 10;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 12) {
          const u = (x / w) * 2 - 1;
          const env = Math.pow(Math.max(0, 1 - u * u), 1.65);
          const y = midY + amp * env;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        const alpha = (isLight ? 0.09 : 0.1) + (1 - Math.abs(norm)) * 0.06;
        ctx.strokeStyle = `rgba(${lineBase}, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      nodes.forEach((n) => {
        const norm = (n.curve / (curves - 1)) * 2 - 1;
        const amp = norm * h * 0.48 + Math.sin(t + n.curve * 0.35) * 10;
        const p = (n.offset + t * n.speed) % 1;
        const x = p * w;
        const u = (x / w) * 2 - 1;
        const env = Math.pow(Math.max(0, 1 - u * u), 1.65);
        const y = midY + amp * env;
        const alpha = (isLight ? 0.28 : 0.32) * Math.sin(p * Math.PI);
        ctx.fillStyle = `rgba(${lineBase}, ${alpha.toFixed(3)})`;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-n.size / 2, -n.size / 2, n.size, n.size);
        ctx.restore();
      });
    };

    render();
    if (reduced) return;
    const tick = () => {
      t += 0.012;
      render();
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [screen, resolvedTheme]);

  async function handleCreateKey(e: React.FormEvent) {
    e.preventDefault();
    if (!keyName.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const days = expiresInDays === "never" ? null : Number(expiresInDays);
      const created = await apiRequest<ApiKeyRow & { plaintext_key: string }>(
        "/api/workspace/api-keys",
        token,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: keyName.trim(), expires_in_days: days }),
        }
      );
      setCreatedPlaintext(created.plaintext_key);
      setKeyName("");
      setKeys((prev) => [created, ...prev]);
      onToast("API key created");
    } catch (err) {
      setError(requestError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleRegenerate(item: ApiKeyRow) {
    if (busy) return;
    if (!window.confirm(`Regenerate "${item.name}"? The old key will stop working immediately.`)) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const updated = await apiRequest<ApiKeyRow & { plaintext_key: string }>(
        `/api/workspace/api-keys/${item.id}/regenerate`,
        token,
        { method: "POST" }
      );
      setCreatedPlaintext(updated.plaintext_key);
      setKeys((prev) => prev.map((k) => (k.id === item.id ? updated : k)));
      onToast("API key regenerated");
    } catch (err) {
      setError(requestError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(id: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/api/workspace/api-keys/${id}`, token, {
        method: "DELETE",
      });
      setKeys((prev) => prev.filter((k) => k.id !== id));
      onToast("API key revoked");
    } catch (err) {
      setError(requestError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="tpl-api-shell" aria-label="ChatOps API">
      <header className="tpl-api-topbar">
        <div className="tpl-api-brand">
          <img
            src={
              resolvedTheme === "light"
                ? "/assets/chatops-logo-light.svg"
                : "/assets/chatops-logo.svg"
            }
            alt=""
            width={20}
            height={20}
          />
          <strong>ChatOps</strong>
          <span className="tpl-api-badge">API</span>
        </div>
        <div className="tpl-api-nav">
          {screen === "keys" && (
            <button
              type="button"
              className="tpl-api-text-btn"
              onClick={() => setScreen("landing")}
            >
              Overview
            </button>
          )}
          <button type="button" className="tpl-api-outline-btn" onClick={onBack}>
            Back to Chat
          </button>
        </div>
      </header>

      {screen === "landing" && (
        <div className="tpl-api-landing" id="api-landing-view">
          <canvas
            ref={canvasRef}
            className="tpl-api-wave-canvas"
            aria-hidden="true"
          />
          <div className="tpl-api-hero">
            <span className="tpl-api-eyebrow">CHATOPS API</span>
            <h1>Any model in any harness</h1>
            <p>
              Build with frontier models from the top AI labs in your favorite
              harness through one reliable API, with no markup
            </p>
            <button
              type="button"
              className="tpl-api-cta"
              onClick={() => setScreen(token ? "keys" : "auth")}
            >
              Get started
            </button>
          </div>
        </div>
      )}

      {screen === "auth" && (
        <div className="api-auth-view" id="api-auth-view" style={{ maxWidth: 860, margin: "40px auto" }}>
          <div className="api-auth-left">
            <h2>Sign in to manage API keys</h2>
            <p>
              Authenticate with your ChatOps account to generate, inspect, and
              revoke secret API keys.
            </p>
            <button
              type="button"
              className="btn-light api-cta-btn"
              onClick={onRequireAuth}
            >
              Sign in / Create account
            </button>
          </div>
          <div className="api-auth-right">
            <img
              src="/assets/api-auth-art.svg"
              alt="ChatOps API architecture"
              className="api-auth-art"
            />
          </div>
        </div>
      )}

      {screen === "keys" && (
        <div className="tpl-keys-page" id="api-keys-view">
          <div className="tpl-keys-heading">
            <h1>
              <KeyRound size={20} aria-hidden="true" />
              <span>API Keys</span>
            </h1>
            <p>Create and manage your API keys. Workspace permissions apply to every key.</p>
          </div>

          <form className="tpl-keys-create-card" onSubmit={handleCreateKey}>
            <strong>Create a new key</strong>
            <label htmlFor="api-key-name">App / Key name</label>
            <input
              id="api-key-name"
              type="text"
              placeholder="My API Key"
              value={keyName}
              maxLength={80}
              onChange={(e) => setKeyName(e.target.value)}
            />
            <label htmlFor="api-key-expiry">Expiration</label>
            <select
              id="api-key-expiry"
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(e.target.value)}
              style={{
                maxWidth: 420,
                height: 38,
                padding: "0 12px",
                border: "1px solid var(--border-default)",
                borderRadius: 8,
                background: "var(--bg-input)",
                color: "var(--text-primary)",
                fontSize: 13,
              }}
            >
              <option value="7">7 days</option>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
              <option value="365">1 year</option>
              <option value="never">Never expires</option>
            </select>
            <div className="tpl-keys-create-actions">
              <button
                type="submit"
                className="compact-btn-light"
                disabled={!keyName.trim() || busy}
              >
                Create
              </button>
              <button
                type="button"
                className="compact-btn-dark"
                onClick={() => setKeyName("")}
              >
                Cancel
              </button>
            </div>
          </form>

          {createdPlaintext && (
            <div className="api-key-reveal" role="status">
              <div>
                <strong>Save your new secret key now</strong>
                <code>{createdPlaintext}</code>
              </div>
              <button
                type="button"
                className="api-copy-btn"
                onClick={() => {
                  void navigator.clipboard?.writeText(createdPlaintext);
                  onToast("Copied API key");
                }}
              >
                <Copy size={13} aria-hidden="true" />
                <span>Copy</span>
              </button>
            </div>
          )}

          {error && <p role="alert">{error}</p>}

          <div className="tpl-keys-list-card">
            {keys.length === 0 ? (
              <div className="tpl-keys-empty">
                <span className="tpl-keys-empty-icon">
                  <KeyRound size={18} aria-hidden="true" />
                </span>
                <strong>No API keys yet</strong>
                <p>
                  Create a key to connect a coding tool or call the API. You will
                  see the full key once, so copy it then.
                </p>
              </div>
            ) : (
              <div className="api-keys-list">
                {keys.map((item) => {
                  const expiryLabel = item.expires_at
                    ? new Date(item.expires_at).getTime() < Date.now()
                      ? "Expired"
                      : `Expires ${new Date(item.expires_at).toLocaleDateString()}`
                    : "Never expires";
                  return (
                    <div key={item.id} className="api-key-row">
                      <div className="api-key-meta">
                        <KeyRound size={15} aria-hidden="true" />
                        <div>
                          <strong>{item.name}</strong>
                          <small>
                            {item.key_prefix} · {expiryLabel}
                          </small>
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button
                          type="button"
                          className="compact-btn-dark"
                          disabled={busy}
                          onClick={() => void handleRegenerate(item)}
                          style={{ display: "inline-flex", alignItems: "center", gap: 5 }}
                        >
                          <RotateCw size={13} aria-hidden="true" />
                          <span>Regenerate</span>
                        </button>
                        <button
                          type="button"
                          className="api-revoke-btn"
                          disabled={busy}
                          onClick={() => void handleRevoke(item.id)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          <span>Revoke</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="tpl-keys-setup">
              <strong>Setting up a coding tool?</strong>
              <p>Run setup on your computer. It connects your tools and creates a key for you.</p>
              <div className="tpl-keys-cmd">
                <code>curl -fsSL https://platform.chatops.ai/setup.sh | bash</code>
                <button
                  type="button"
                  className="compact-btn-dark"
                  onClick={() => {
                    void navigator.clipboard?.writeText(
                      "curl -fsSL https://platform.chatops.ai/setup.sh | bash"
                    );
                    onToast("Setup command copied");
                  }}
                >
                  Copy
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
