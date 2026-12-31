"use client";

import { FormEvent, useEffect, useState } from "react";
import { Check, Eye, EyeOff, KeyRound, Loader2, X } from "lucide-react";
import { apiRequest, requestError } from "../../lib/api";

export type CustomModelProvider = "gemini" | "openai" | "anthropic" | "freeai";

export interface CustomModelRecord {
  id: string;
  provider: CustomModelProvider;
  model_id: string;
  display_name: string;
  base_url?: string | null;
  key_hint: string;
}

interface DiscoveredModel {
  id: string;
  name: string;
}

interface AddModelModalProps {
  open: boolean;
  token: string;
  onClose: () => void;
  onAdded: (model: CustomModelRecord) => void;
  onRequireAuth?: () => void;
}

const DEFAULT_FREEAI_BASE_URL = "https://www.freeai.com/api/v1";
const DEFAULT_FREEAI_MODEL = "auto/coding:free";

const PROVIDER_LABELS: Record<CustomModelProvider, string> = {
  gemini: "Google Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic Claude",
  freeai: "FreeAI (OpenAI-compatible)",
};

export function AddModelModal({
  open,
  token,
  onClose,
  onAdded,
  onRequireAuth,
}: AddModelModalProps) {
  const [step, setStep] = useState<"key" | "verifying" | "select">("key");
  const [provider, setProvider] = useState<CustomModelProvider>("gemini");
  const [baseUrl, setBaseUrl] = useState(DEFAULT_FREEAI_BASE_URL);
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [models, setModels] = useState<DiscoveredModel[]>([]);
  const [selectedModelId, setSelectedModelId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) {
      setStep("key");
      setBaseUrl(DEFAULT_FREEAI_BASE_URL);
      setApiKey("");
      setShowKey(false);
      setModels([]);
      setSelectedModelId("");
      setSaving(false);
      setError("");
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    if (!token) {
      onClose();
      onRequireAuth?.();
      return;
    }
    const trimmed = apiKey.trim();
    if (trimmed.length < 6) {
      setError("Please enter a valid API key.");
      return;
    }

    setError("");
    setStep("verifying");
    try {
      const res = await apiRequest<{ valid: boolean; models: DiscoveredModel[] }>(
        "/api/workspace/custom-models/verify",
        token,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider,
            apiKey: trimmed,
            ...(provider === "freeai" ? { baseUrl: baseUrl.trim() } : {}),
          }),
        }
      );
      setModels(res.models);
      const preferred =
        provider === "freeai"
          ? res.models.find((m) => m.id === DEFAULT_FREEAI_MODEL)?.id
          : undefined;
      setSelectedModelId(preferred ?? res.models[0]?.id ?? "");
      setStep("select");
    } catch (err) {
      setError(requestError(err));
      setStep("key");
    }
  }

  async function handleSaveModel(e: FormEvent) {
    e.preventDefault();
    if (!selectedModelId || saving) return;
    const chosen = models.find((m) => m.id === selectedModelId);
    const displayName = chosen?.name || selectedModelId;

    setSaving(true);
    setError("");
    try {
      const saved = await apiRequest<CustomModelRecord>(
        "/api/workspace/custom-models",
        token,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider,
            apiKey: apiKey.trim(),
            modelId: selectedModelId,
            displayName,
            ...(provider === "freeai" ? { baseUrl: baseUrl.trim() } : {}),
          }),
        }
      );
      onAdded(saved);
      onClose();
    } catch (err) {
      setError(requestError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="compact-modal-card add-model-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-model-title"
      >
        <button
          type="button"
          className="modal-close-btn"
          aria-label="Close Add Model modal"
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </button>

        <div className="add-model-head">
          <span className="compact-item-icon" aria-hidden="true">
            <KeyRound size={16} />
          </span>
          <div>
            <h2 id="add-model-title" className="compact-modal-title" style={{ margin: 0 }}>
              Add custom model
            </h2>
            <p className="compact-modal-sub" style={{ margin: "2px 0 0" }}>
              Use your own API key (encrypted with AES-256-GCM on the server).
            </p>
          </div>
        </div>

        {step === "key" && (
          <form className="add-model-form" onSubmit={handleVerify}>
            <label>
              Provider
              <select
                value={provider}
                onChange={(e) => {
                  setProvider(e.target.value as CustomModelProvider);
                  setError("");
                }}
              >
                <option value="gemini">{PROVIDER_LABELS.gemini}</option>
                <option value="freeai">{PROVIDER_LABELS.freeai}</option>
                <option value="openai">{PROVIDER_LABELS.openai}</option>
                <option value="anthropic">{PROVIDER_LABELS.anthropic}</option>
              </select>
            </label>

            {provider === "freeai" && (
              <label>
                Base URL
                <input
                  type="url"
                  className="auth-input"
                  placeholder={DEFAULT_FREEAI_BASE_URL}
                  value={baseUrl}
                  onChange={(e) => {
                    setBaseUrl(e.target.value);
                    if (error) setError("");
                  }}
                />
              </label>
            )}

            <label>
              API Key
              <div className="auth-password-wrap">
                <input
                  type={showKey ? "text" : "password"}
                  className="auth-input auth-input-password"
                  placeholder={
                    provider === "gemini"
                      ? "AIza..."
                      : provider === "freeai"
                      ? "fai_..."
                      : provider === "openai"
                      ? "sk-..."
                      : "sk-ant-..."
                  }
                  value={apiKey}
                  autoFocus
                  onChange={(e) => {
                    setApiKey(e.target.value);
                    if (error) setError("");
                  }}
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                  onClick={() => setShowKey((v) => !v)}
                >
                  {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </label>

            {error && (
              <p className="auth-dialog-error" role="alert">
                {error}
              </p>
            )}

            <footer className="add-model-footer">
              <button type="button" className="compact-btn-dark" onClick={onClose}>
                Cancel
              </button>
              <button
                type="submit"
                className="compact-btn-light"
                disabled={apiKey.trim().length < 6}
              >
                Continue
              </button>
            </footer>
          </form>
        )}

        {step === "verifying" && (
          <div className="add-model-verifying" role="status" aria-live="polite">
            <Loader2 size={28} className="tpl-spin" aria-hidden="true" />
            <strong>Verifying API key…</strong>
            <p>Checking access and loading available {PROVIDER_LABELS[provider]} models.</p>
          </div>
        )}

        {step === "select" && (
          <form className="add-model-form" onSubmit={handleSaveModel}>
            <div className="add-model-verified-banner">
              <Check size={14} aria-hidden="true" />
              <span>
                API key verified — {models.length} models available for{" "}
                {PROVIDER_LABELS[provider]}.
              </span>
            </div>

            <label>
              Select model
              <select
                value={selectedModelId}
                onChange={(e) => setSelectedModelId(e.target.value)}
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.id})
                  </option>
                ))}
              </select>
            </label>

            {error && (
              <p className="auth-dialog-error" role="alert">
                {error}
              </p>
            )}

            <footer className="add-model-footer">
              <button
                type="button"
                className="compact-btn-dark"
                onClick={() => setStep("key")}
              >
                Back
              </button>
              <button
                type="submit"
                className="compact-btn-light"
                disabled={!selectedModelId || saving}
              >
                {saving ? "Saving…" : "Submit"}
              </button>
            </footer>
          </form>
        )}
      </section>
    </div>
  );
}
