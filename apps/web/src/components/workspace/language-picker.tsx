"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Search, X } from "lucide-react";

export interface LanguageOption {
  code: string;
  native: string;
  english: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: "auto", native: "Auto-detect", english: "Automatically match your input" },
  { code: "en-US", native: "English (United States)", english: "English (United States)" },
  { code: "en-GB", native: "English (United Kingdom)", english: "English (United Kingdom)" },
  { code: "hi-IN", native: "हिन्दी (भारत)", english: "Hindi (India)" },
  { code: "bn-IN", native: "বাংলা", english: "Bangla" },
  { code: "bho-IN", native: "भोजपुरी", english: "Bhojpuri" },
  { code: "gu-IN", native: "ગુજરાતી", english: "Gujarati" },
  { code: "mr-IN", native: "मराठी", english: "Marathi" },
  { code: "ta-IN", native: "தமிழ்", english: "Tamil" },
  { code: "te-IN", native: "తెలుగు", english: "Telugu" },
  { code: "ml-IN", native: "മലയാളം", english: "Malayalam" },
  { code: "kn-IN", native: "ಕನ್ನಡ", english: "Kannada" },
  { code: "pa-IN", native: "ਪੰਜਾਬੀ", english: "Punjabi" },
  { code: "am-ET", native: "አማርኛ", english: "Amharic" },
  { code: "zh-CN", native: "中文 (简体)", english: "Chinese (Simplified)" },
  { code: "zh-TW", native: "中文 (繁體)", english: "Chinese (Traditional)" },
  { code: "da-DK", native: "Dansk", english: "Danish" },
  { code: "nl-NL", native: "Nederlands", english: "Dutch" },
  { code: "fil-PH", native: "Filipino", english: "Filipino" },
  { code: "fi-FI", native: "Suomi", english: "Finnish" },
  { code: "fr-FR", native: "Français (France)", english: "French (France)" },
  { code: "de-DE", native: "Deutsch (Deutschland)", english: "German (Germany)" },
  { code: "ha-NG", native: "Hausa", english: "Hausa" },
  { code: "id-ID", native: "Indonesia (Indonesia)", english: "Indonesian (Indonesia)" },
  { code: "it-IT", native: "Italiano (Italia)", english: "Italian (Italy)" },
  { code: "ja-JP", native: "日本語 (日本)", english: "Japanese (Japan)" },
  { code: "ko-KR", native: "한국어 (대한민국)", english: "Korean (South Korea)" },
  { code: "es-ES", native: "Español (España)", english: "Spanish (Spain)" },
  { code: "pt-BR", native: "Português (Brasil)", english: "Portuguese (Brazil)" },
  { code: "ar-SA", native: "العربية", english: "Arabic" },
];

export interface LanguagePrefs {
  app: string;
  voice: string;
  chat: string;
}

export const DEFAULT_LANGUAGE_PREFS: LanguagePrefs = {
  app: "en-US",
  voice: "auto",
  chat: "auto",
};

export function getLanguageLabel(code: string): string {
  const found = LANGUAGE_OPTIONS.find((l) => l.code === code);
  return found ? `${found.native}` : code;
}

export function readLanguagePrefs(): LanguagePrefs {
  if (typeof window === "undefined") return DEFAULT_LANGUAGE_PREFS;
  try {
    const raw = localStorage.getItem("chatops_languages");
    if (!raw) return DEFAULT_LANGUAGE_PREFS;
    const parsed = JSON.parse(raw) as Partial<LanguagePrefs>;
    return {
      app: parsed.app || "en-US",
      voice: parsed.voice || "auto",
      chat: parsed.chat || "auto",
    };
  } catch {
    return DEFAULT_LANGUAGE_PREFS;
  }
}

export function writeLanguagePrefs(prefs: LanguagePrefs): void {
  try {
    localStorage.setItem("chatops_languages", JSON.stringify(prefs));
  } catch {
    /* Storage may be unavailable */
  }
}

export function LanguagePickerModal({
  open,
  title = "Choose your language",
  value,
  onSelect,
  onClose,
}: {
  open: boolean;
  title?: string;
  value: string;
  onSelect: (code: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LANGUAGE_OPTIONS;
    return LANGUAGE_OPTIONS.filter(
      (l) =>
        l.native.toLowerCase().includes(q) ||
        l.english.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
  }, [query]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="lang-picker-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lang-picker-title"
      >
        <header className="lang-picker-header">
          <h2 id="lang-picker-title">{title}</h2>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Close language picker"
            onClick={onClose}
          >
            <X size={17} aria-hidden="true" />
          </button>
        </header>

        <div className="lang-picker-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="text"
            placeholder="Search languages"
            aria-label="Search languages"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="lang-picker-grid" role="listbox" aria-label="Languages">
          {filtered.map((lang) => {
            const selected = lang.code === value;
            return (
              <button
                key={lang.code}
                type="button"
                role="option"
                aria-selected={selected}
                className={`lang-picker-item${selected ? " is-selected" : ""}`}
                onClick={() => {
                  onSelect(lang.code);
                  onClose();
                }}
              >
                <span className="lang-picker-text">
                  <strong>{lang.native}</strong>
                  <small>{lang.english}</small>
                </span>
                {selected && <Check size={16} className="lang-picker-check" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
