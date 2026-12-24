"use client";
import { useEffect, useRef, useState } from "react";
import { apiFetch, apiRequest, requestError } from "../../lib/api";
import { Overlay } from "./overlay";
import { VoiceOrb } from "./voice-orb";

export function Voice({ token, close, send, stopChat, lastReply }: { token: string; close: () => void; send: (text: string, onDelta?: (text: string) => void) => Promise<string>; stopChat: () => void; lastReply: string }) {
  const [state, setState] = useState("Ready to talk"), [error, setError] = useState(""), [muted, setMuted] = useState(false), [running, setRunning] = useState(false);
  const resources = useRef<{ stream?: MediaStream; context?: AudioContext; recorder?: MediaRecorder; audio?: HTMLAudioElement; url?: string; frame?: number; finishAudio?: () => void }>({});
  const generation = useRef(0), controller = useRef<AbortController | null>(null);
  const latestSend = useRef(send);
  latestSend.current = send;
  function stop() {
    generation.current++; controller.current?.abort();
    const r = resources.current;
    r.stream?.getTracks().forEach((track) => track.stop());
    if (r.recorder?.state === "recording") r.recorder.stop();
    if (r.frame) cancelAnimationFrame(r.frame);
    void r.context?.close().catch(() => undefined);
    r.audio?.pause(); r.finishAudio?.(); if (r.url) URL.revokeObjectURL(r.url);
    resources.current = {}; stopChat(); setRunning(false); setMuted(false); setState("Ready to talk");
  }
  useEffect(() => () => stop(), []);

  async function speak(text: string, session: number, signal: AbortSignal) {
    if (!text.trim() || session !== generation.current) return;
    const response = await apiFetch("/api/voice/tts", token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text.slice(0, 4000) }), signal });
    const blob = await response.blob();
    if (session !== generation.current) return;
    const r = resources.current;
    const url = r.url = URL.createObjectURL(blob);
    const audio = r.audio = new Audio(url);
    setState("Speaking");
    try {
      await new Promise<void>((resolve, reject) => {
        r.finishAudio = resolve;
        audio.onended = () => resolve(); audio.onerror = () => reject(new Error("Audio playback failed."));
        void audio.play().catch(reject);
      });
    } finally { URL.revokeObjectURL(url); r.audio = undefined; r.finishAudio = undefined; }
  }

  async function start() {
    if (!token) { setError("Sign in to start a voice conversation."); return; }
    if (running) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { setError("This browser does not support microphone recording."); return; }
    setError(""); setRunning(true);
    const session = ++generation.current;
    const abort = new AbortController(); controller.current = abort;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (session !== generation.current) { stream.getTracks().forEach((track) => track.stop()); return; }
      const context = new AudioContext();
      const analyser = context.createAnalyser(); analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
      resources.current.stream = stream; resources.current.context = context;
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"].find((type) => MediaRecorder.isTypeSupported(type));
      const samples = new Float32Array(analyser.fftSize);
      const listen = () => {
        if (session !== generation.current) return;
        setState("Listening");
        const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
        resources.current.recorder = recorder;
        const chunks: BlobPart[] = [];
        let heard = false, lastSpeech = performance.now();
        const started = performance.now();
        recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
        recorder.onstop = () => { void (async () => {
          if (session !== generation.current) return;
          try {
            if (!heard) { listen(); return; }
            setState("Transcribing");
            const form = new FormData(); form.set("audio", new Blob(chunks, { type: recorder.mimeType }), recorder.mimeType.includes("mp4") ? "voice.mp4" : "voice.webm"); form.set("language_hint", "auto");
            const result = await apiRequest<{ text: string }>("/api/voice/stt", token, { method: "POST", body: form, signal: abort.signal });
            if (session !== generation.current) return;
            if (!result.text.trim()) { listen(); return; }
            setState("Thinking");
            let buffer = "", queued = Promise.resolve(), spoken = false;
            const queue = (sentence: string) => { spoken = true; queued = queued.then(() => speak(sentence, session, abort.signal)); queued.catch(() => undefined); };
            const answer = await latestSend.current(result.text, (delta) => {
              buffer += delta;
              let match: RegExpExecArray | null;
              while ((match = /^([\s\S]*?[.!?。](?:\s|$))/.exec(buffer))) { queue(match[1]); buffer = buffer.slice(match[1].length); }
              if (buffer.length > 1500) { queue(buffer); buffer = ""; }
            });
            if (!answer) throw new Error("The voice reply could not be completed. Check the chat workspace.");
            if (buffer.trim()) queue(buffer);
            if (!spoken) queue(answer);
            await queued;
            if (session === generation.current) listen();
          } catch (error) { if (session === generation.current) { stop(); setError(error instanceof Error && error.name === "NotAllowedError" ? "Microphone permission was denied." : requestError(error)); } }
        })(); };
        recorder.start();
        const inspect = () => {
          if (session !== generation.current || recorder.state !== "recording") return;
          analyser.getFloatTimeDomainData(samples);
          const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
          const now = performance.now();
          if (rms > .018 && stream.getAudioTracks().some((track) => track.enabled)) { heard = true; lastSpeech = now; }
          if ((heard && now - lastSpeech > 1100 && now - started > 1000) || now - started > 15_000) recorder.stop();
          else resources.current.frame = requestAnimationFrame(inspect);
        };
        inspect();
      };
      listen();
    } catch (error) { if (session === generation.current) { stop(); setError(error instanceof Error && error.name === "NotAllowedError" ? "Microphone access was denied. Allow it in your browser to use voice." : "The microphone could not be started."); } }
  }
  return <Overlay title="ChatOps · Voice Mode" className="voice-dialog" close={() => { stop(); close(); }}><div className="voice-center"><VoiceOrb speaking={state === "Speaking"} /><h1>{state}</h1><p>{running ? "Speak naturally. Your reply will play automatically." : "Tap Start conversation to begin"}</p>{error && <p role="alert">{error}</p>}</div><div className="voice-controls"><button disabled={!running} aria-pressed={muted} onClick={() => { const next = !muted; setMuted(next); resources.current.stream?.getAudioTracks().forEach((track) => { track.enabled = !next; }); }}>{muted ? "Unmute mic" : "Mute mic"}</button><button className="primary" onClick={() => void start()} disabled={running}>Start conversation</button><button disabled={!lastReply || running} onClick={async () => { const session = ++generation.current; const abort = new AbortController(); controller.current = abort; try { await speak(lastReply, session, abort.signal); setState("Ready to talk"); } catch (error) { setError(requestError(error)); } }}>Speak reply</button><button className="danger" onClick={stop}>End</button></div><small className="voice-footer">CHATOPS VOICE ASSISTANT</small></Overlay>;
}
