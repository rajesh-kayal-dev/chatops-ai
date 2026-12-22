import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { generate } from "@chatops/ai-core";
import { requireAuth } from "../../middleware/auth.js";
import { env } from "../../config/env.js";
import { HttpError } from "../../middleware/errors.js";
import { pcmToWav, speechText } from "./voice.service.js";

export const voiceRouter = Router();
const upload = multer({ limits: { fileSize: 20 * 1024 * 1024, files: 1 } });
voiceRouter.use(requireAuth);
voiceRouter.post("/stt", upload.single("audio"), async (req, res) => {
  if (!req.file?.size) throw new HttpError(400, "An audio recording is required.");
  const mime = req.file.mimetype.split(";")[0].trim();
  if (!["audio/webm", "audio/wav", "audio/x-wav", "audio/mpeg", "audio/ogg", "audio/mp4"].includes(mime)) throw new HttpError(415, "Unsupported recording format.");
  const hint = z.string().max(40).default("auto").parse(req.body.language_hint);
  const content = await generate({ apiKey: env.geminiApiKey, model: env.sttModel }, {
    contents: [{ role: "user", parts: [{ text: `Transcribe verbatim in the spoken language. Preserve English, Malayalam script, or Manglish exactly. Do not translate or invent words. Silence or noise only: return empty text. Language hint: ${hint}. Return only the transcript.` }, { inlineData: { mimeType: mime === "audio/x-wav" ? "audio/wav" : mime, data: req.file.buffer.toString("base64") } }] }],
    generationConfig: { temperature: 0 },
  });
  const raw = content.parts.map((part) => part.text ?? "").join("").trim();
  const text = /^(?:\[?(?:silence|inaudible|noise)\]?|\.\.\.)$/i.test(raw) ? "" : raw;
  res.json({ text, transcript: text, language_hint: hint });
});
voiceRouter.post("/tts", async (req, res) => {
  const body = z.object({ text: z.string().trim().min(1).max(4000), voice_name: z.enum(["Kore", "Aoede", "Leda", "Zephyr", "Puck", "Charon", "Fenrir", "Orus"]).default("Kore") }).parse(req.body);
  const text = speechText(body.text);
  if (!text) throw new HttpError(400, "No speakable text remains after formatting cleanup.");
  const content = await generate({ apiKey: env.geminiApiKey, model: env.ttsModel }, {
    contents: [{ role: "user", parts: [{ text }] }],
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: body.voice_name } } } },
  });
  const audio = content.parts.find((part) => part.inlineData)?.inlineData;
  if (!audio?.data) throw new HttpError(502, "The speech provider returned no audio.");
  let bytes: Buffer = Buffer.from(audio.data, "base64");
  let mime = audio.mimeType.toLowerCase();
  if (/pcm|l16/.test(mime)) {
    const rate = Number(/rate=(\d+)/.exec(mime)?.[1] ?? 24000);
    bytes = pcmToWav(bytes, rate);
    mime = "audio/wav";
  } else if (!["audio/wav", "audio/mpeg", "audio/ogg"].includes(mime)) throw new HttpError(502, "The speech provider returned an unsupported audio format.");
  res.set({ "Content-Type": mime, "X-Voice-Name": body.voice_name, "Cache-Control": "no-store" }).send(bytes);
});
