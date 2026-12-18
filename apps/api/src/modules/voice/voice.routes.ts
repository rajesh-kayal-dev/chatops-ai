import { Router } from "express";
import multer from "multer";
import { requireAuth } from "../../middleware/auth.js";
import { env } from "../../config/env.js";

export const voiceRouter = Router();
const upload = multer({ limits: { fileSize: 20 * 1024 * 1024 } });
voiceRouter.use(requireAuth);

voiceRouter.post("/stt", upload.single("audio"), async (req, res) => {
  if (!req.file) return res.status(400).json({ detail: "Audio file is required" });
  if (!env.geminiApiKey) return res.status(501).json({ detail: "GEMINI_API_KEY is not configured" });
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.geminiModel)}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      contents: [{ role: "user", parts: [
        { text: "Transcribe this audio exactly. Return only the transcript." },
        { inline_data: { mime_type: req.file.mimetype || "audio/wav", data: req.file.buffer.toString("base64") } },
      ] }],
    }) },
  );
  if (!response.ok) return res.status(502).json({ detail: "Gemini transcription request failed" });
  const data = await response.json() as any;
  res.json({ text: data.candidates?.[0]?.content?.parts?.map((part: any) => part.text ?? "").join("") ?? "" });
});

voiceRouter.post("/tts", async (req, res) => {
  const text = String(req.body?.text ?? "");
  if (!text) return res.status(400).json({ detail: "text is required" });
  if (!env.geminiApiKey) return res.status(501).json({ detail: "GEMINI_API_KEY is not configured" });
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text }] }],
      generationConfig: { responseModalities: ["AUDIO"] },
    }) },
  );
  if (!response.ok) return res.status(502).json({ detail: "Gemini speech synthesis request failed" });
  const data = await response.json() as any;
  const audio = data.candidates?.[0]?.content?.parts?.find((part: any) => part.inlineData)?.inlineData?.data;
  if (!audio) return res.status(502).json({ detail: "Gemini did not return audio" });
  res.setHeader("Content-Type", "audio/wav");
  res.send(Buffer.from(audio, "base64"));
});
