"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, CheckCheck, Inbox as InboxIcon } from "lucide-react";
import { apiRequest, requestError } from "../../lib/api";

interface InboxItem {
  id: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export function InboxView({
  token,
  onBack,
}: {
  token: string;
  onBack: () => void;
}) {
  const [items, setItems] = useState<InboxItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      const rows = await apiRequest<InboxItem[]>("/api/workspace/inbox", token);
      setItems(rows);
    } catch (err) {
      setError(requestError(err));
    } finally {
      setBusy(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function markRead(id: string) {
    try {
      await apiRequest(`/api/workspace/inbox/${id}/read`, token, {
        method: "PATCH",
      });
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, is_read: true } : item))
      );
    } catch (err) {
      setError(requestError(err));
    }
  }

  return (
    <section className="inbox-view" aria-label="Inbox">
      <header className="inbox-header">
        <div className="inbox-title-wrap">
          <InboxIcon size={18} aria-hidden="true" />
          <h1>Inbox</h1>
        </div>
        <button type="button" className="api-back-btn" onClick={onBack}>
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Back to Chat</span>
        </button>
      </header>

      {error && <p role="alert">{error}</p>}

      {busy && items.length === 0 ? (
        <p className="inbox-empty">Loading notifications…</p>
      ) : items.length === 0 ? (
        <div className="inbox-empty-card">
          <InboxIcon size={24} aria-hidden="true" />
          <strong>You&apos;re all caught up</strong>
          <p>Agent check-ins and workspace activity will appear here.</p>
        </div>
      ) : (
        <div className="inbox-list">
          {items.map((item) => (
            <article
              key={item.id}
              className={`inbox-card${item.is_read ? " is-read" : ""}`}
            >
              <div>
                <strong>{item.title}</strong>
                <p>{item.body}</p>
              </div>
              {!item.is_read && (
                <button
                  type="button"
                  className="inbox-read-btn"
                  onClick={() => void markRead(item.id)}
                >
                  <CheckCheck size={14} aria-hidden="true" />
                  <span>Mark read</span>
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
