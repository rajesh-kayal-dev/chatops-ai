export type VoiceCallState =
  | "LISTENING"
  | "LOADING_GREETING"
  | "GREETING_PLAYING"
  | "PROCESSING"
  | "SPEAKING"
  | "MUTED"
  | "ENDED";

export type VoiceLanguageCode =
  | "auto"
  | "en-IN"
  | "en-US"
  | "hi-IN"
  | "mr-IN"
  | "bn-IN";

export interface VoiceLanguageOption {
  code: VoiceLanguageCode;
  label: string;
  greeting?: string;
}

export const VOICE_LANGUAGES: VoiceLanguageOption[] = [
  { code: "auto", label: "Auto" },
  {
    code: "en-IN",
    label: "English (India)",
    greeting: "Hi! I'm listening in English. How can I help you?",
  },
  {
    code: "en-US",
    label: "English (US)",
    greeting: "Hey there! I'm ready to help. What's on your mind?",
  },
  {
    code: "hi-IN",
    label: "Hindi",
    greeting: "नमस्ते! मैं सुन रहा हूँ, बताइए कैसे मदद करूँ?",
  },
  {
    code: "mr-IN",
    label: "Marathi",
    greeting: "नमस्कार! मी ऐकत आहे, तुम्हाला कशी मदत करू?",
  },
  {
    code: "bn-IN",
    label: "Bengali",
    greeting: "নমস্কার! আমি শুনছি, কীভাবে সাহায্য করতে পারি?",
  },
];

export function getVoiceLanguage(code: string): VoiceLanguageOption {
  return (
    VOICE_LANGUAGES.find((lang) => lang.code === code) ?? VOICE_LANGUAGES[0]
  );
}

export type VoiceErrorKind =
  | "VOICE_UNAVAILABLE"
  | "RATE_LIMITED"
  | "NETWORK_ERROR"
  | "PLAYBACK_ERROR"
  | "UNKNOWN";

export function formatVoiceError(
  error: VoiceErrorKind | string,
  locale: string
): string {
  const langLabel =
    locale === "auto"
      ? "Selected"
      : getVoiceLanguage(locale).label.replace(/\s*\(.*?\)/g, "");

  if (
    error === "VOICE_UNAVAILABLE" ||
    /unavailable|not supported|language-not-supported/i.test(error)
  ) {
    return `${langLabel} voice isn't available on this device. You can still read the text or switch voices.`;
  }

  if (error === "RATE_LIMITED" || /429|rate.?limit/i.test(error)) {
    return "Voice server is busy right now; using device speech instead.";
  }

  return "Couldn't play audio right now. Try another voice or continue in text.";
}
