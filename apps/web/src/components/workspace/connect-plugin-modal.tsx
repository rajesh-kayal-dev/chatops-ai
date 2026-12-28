"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PluginCatalogItem } from "./plugin-catalog";

export interface ConnectPluginModalProps {
  plugin: PluginCatalogItem;
  onClose: () => void;
  onToast: (message: string) => void;
}

export function ConnectPluginModal({
  plugin,
  onClose,
  onToast,
}: ConnectPluginModalProps) {
  const [connecting, setConnecting] = useState(false);
  const connectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (connectTimerRef.current !== null) {
        window.clearTimeout(connectTimerRef.current);
        connectTimerRef.current = null;
      }
    };
  }, [onClose]);

  const handleConnect = () => {
    if (connecting) return;
    setConnecting(true);
    connectTimerRef.current = window.setTimeout(() => {
      connectTimerRef.current = null;
      setConnecting(false);
      onToast(
        `${plugin.name} is not connected. Please try again after sometime.`
      );
    }, 700);
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="connect-plugin-backdrop bg-black/60 backdrop-blur-[2px]"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="connect-plugin-card rounded-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="connect-plugin-title"
        aria-describedby="connect-plugin-description"
        data-plugin={plugin.id}
      >
        <div className="connect-plugin-header">
          <span
            className="connect-plugin-icon"
            style={{ background: plugin.badgeBg }}
            aria-hidden="true"
          >
            {plugin.icon}
          </span>
          <div className="connect-plugin-title-group">
            <h2 id="connect-plugin-title">Connect {plugin.name}</h2>
            <p id="connect-plugin-description">{plugin.description}</p>
          </div>
          <button
            type="button"
            className="connect-plugin-close"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div
          className="connect-plugin-permissions"
          role="region"
          aria-label={`${plugin.name} permissions`}
        >
          <ul>
            {plugin.bullets.slice(0, 3).map((bullet) => (
              <li key={bullet}>
                <span className="connect-plugin-check" aria-hidden="true">
                  ✓
                </span>
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="connect-plugin-footer">
          <button
            type="button"
            className="connect-plugin-cancel"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="connect-plugin-submit"
            disabled={connecting}
            aria-busy={connecting}
            onClick={handleConnect}
          >
            {connecting ? (
              <>
                <span className="connect-plugin-spinner" aria-hidden="true" />
                <span>Connecting...</span>
              </>
            ) : (
              "Connect"
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
