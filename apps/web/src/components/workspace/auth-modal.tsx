"use client";

import { FormEvent, useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { apiRequest, requestError } from "../../lib/api";
import {
  loginWithEmail,
  registerWithEmail,
  startGoogleAuth,
} from "../../lib/auth";
import type { InfoModalType } from "./capabilities-footer";
import type { Account } from "./types";

interface AuthModalProps {
  open: boolean;
  initialMode?: "login" | "register";
  resolvedTheme: "dark" | "light";
  onClose: () => void;
  onAuthenticated: (token: string, user: Account) => void;
  onToast?: (message: string) => void;
  onOpenInfo?: (info: InfoModalType) => void;
}

export function AuthModal({
  open,
  initialMode = "login",
  resolvedTheme,
  onClose,
  onAuthenticated,
  onToast,
  onOpenInfo,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [loginStep, setLoginStep] = useState<"email" | "password">("email");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [keepPosted, setKeepPosted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setLoginStep("email");
      setError("");
    } else {
      setError("");
      setPassword("");
      setConfirmPassword("");
      setShowPassword(false);
      setPending(false);
    }
  }, [open, initialMode]);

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

  async function syncNewsletterPreference(token: string) {
    if (!keepPosted) return;
    try {
      await apiRequest("/api/workspace/preferences", token, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newsletter: true }),
      });
    } catch {
      /* Non-blocking preference sync */
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (pending) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (mode === "login") {
      if (loginStep === "email") {
        setError("");
        setLoginStep("password");
        return;
      }
      if (!password) {
        setError("Please enter your password.");
        return;
      }
      setPending(true);
      setError("");
      try {
        const session = await loginWithEmail(trimmedEmail, password);
        await syncNewsletterPreference(session.access_token);
        onAuthenticated(session.access_token, session.user);
        onToast?.("Signed in to ChatOps");
        onClose();
      } catch (err) {
        setError(requestError(err));
      } finally {
        setPending(false);
      }
      return;
    }

    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setPending(true);
    setError("");
    try {
      const session = await registerWithEmail(fullName, trimmedEmail, password);
      await syncNewsletterPreference(session.access_token);
      onAuthenticated(session.access_token, session.user);
      onToast?.("Account created");
      onClose();
    } catch (err) {
      setError(requestError(err));
    } finally {
      setPending(false);
    }
  }

  async function handleGoogleClick() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      await startGoogleAuth();
    } catch (err) {
      setError(requestError(err));
      setPending(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      id="auth-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="modal-dialog auth-dialog"
        id="auth-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
      >
        <button
          type="button"
          className="modal-close-btn"
          aria-label="Close modal"
          onClick={onClose}
        >
          ×
        </button>

        <img
          src={
            resolvedTheme === "light"
              ? "/assets/chatops-logo-light.svg"
              : "/assets/chatops-logo.svg"
          }
          alt="ChatOps"
          className="auth-logo"
          width={42}
          height={42}
        />

        <h2 className="auth-title" id="auth-modal-title">
          {mode === "login" ? "Log In or Create Account" : "Create your account"}
        </h2>

        <button
          type="button"
          className="google-btn"
          disabled={pending}
          onClick={() => void handleGoogleClick()}
        >
          <img
            src="/assets/google-g.svg"
            alt=""
            width={18}
            height={18}
            aria-hidden="true"
          />
          <span>Continue with Google</span>
        </button>

        <div className="auth-divider" aria-hidden="true">
          <span>OR</span>
        </div>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          {mode === "register" && (
            <input
              type="text"
              className="auth-input"
              placeholder="Full name"
              aria-label="Full name"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (error) setError("");
              }}
              required
            />
          )}

          <input
            type="email"
            className="auth-input"
            placeholder="Your email"
            aria-label="Your email"
            value={email}
            readOnly={mode === "login" && loginStep === "password"}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError("");
            }}
            required
          />

          {mode === "login" && loginStep === "password" && (
            <>
              <div className="auth-password-wrap">
                <input
                  type={showPassword ? "text" : "password"}
                  className="auth-input auth-input-password"
                  placeholder="Password"
                  aria-label="Password"
                  autoFocus
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError("");
                  }}
                  required
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? (
                    <EyeOff size={16} aria-hidden="true" />
                  ) : (
                    <Eye size={16} aria-hidden="true" />
                  )}
                </button>
              </div>
              <button
                type="button"
                className="auth-inline-link auth-change-email"
                onClick={() => {
                  setLoginStep("email");
                  setPassword("");
                  setError("");
                }}
              >
                ← Change email
              </button>
            </>
          )}

          {mode === "register" && (
            <>
              <div className="auth-password-wrap">
                <input
                  type={showPassword ? "text" : "password"}
                  className="auth-input auth-input-password"
                  placeholder="Create password"
                  aria-label="Create password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError("");
                  }}
                  minLength={6}
                  required
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? (
                    <EyeOff size={16} aria-hidden="true" />
                  ) : (
                    <Eye size={16} aria-hidden="true" />
                  )}
                </button>
              </div>
              <input
                type={showPassword ? "text" : "password"}
                className="auth-input"
                placeholder="Confirm password"
                aria-label="Confirm password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (error) setError("");
                }}
                required
              />
            </>
          )}

          <p className="auth-error-slot" role="alert" hidden={!error}>
            {error}
          </p>

          <button type="submit" className="auth-submit-btn" disabled={pending}>
            {pending
              ? mode === "login"
                ? "Signing in…"
                : "Creating account…"
              : mode === "login"
              ? loginStep === "email"
                ? "Continue with email"
                : "Sign in"
              : "Create account"}
          </button>
        </form>

        <label className="checkbox-row auth-checkbox-label">
          <input
            type="checkbox"
            checked={keepPosted}
            onChange={(e) => setKeepPosted(e.target.checked)}
          />
          <span>Yes, keep me posted on what&apos;s new</span>
        </label>

        <p className="auth-switch-row">
          {mode === "login" ? (
            <>
              Don&apos;t have an account?{" "}
              <button
                type="button"
                className="auth-inline-link"
                onClick={() => {
                  setMode("register");
                  setLoginStep("email");
                  setError("");
                }}
              >
                Register
              </button>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <button
                type="button"
                className="auth-inline-link"
                onClick={() => {
                  setMode("login");
                  setLoginStep("email");
                  setError("");
                }}
              >
                Log in
              </button>
            </>
          )}
        </p>

        <p className="auth-legal">
          By signing up for this service, you agree to the{" "}
          <button
            type="button"
            className="auth-inline-link"
            onClick={() => onOpenInfo?.("terms")}
          >
            Terms
          </button>{" "}
          and have read our{" "}
          <button
            type="button"
            className="auth-inline-link"
            onClick={() => onOpenInfo?.("privacy")}
          >
            Privacy Policy
          </button>
          .
        </p>
      </section>
    </div>
  );
}
