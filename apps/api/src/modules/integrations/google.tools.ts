import { googleRequest } from "./google.service.js";
import { HttpError } from "../../middleware/errors.js";

const gmailBase = "https://gmail.googleapis.com/gmail/v1/users/me";
const calendarBase = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const driveBase = "https://www.googleapis.com/drive/v3/files";
async function json<T>(userId: number, url: string, options?: RequestInit): Promise<T> {
  return (await googleRequest(userId, url, options)).json() as Promise<T>;
}
interface MailPayload { mimeType?: string; body?: { data?: string }; parts?: MailPayload[]; headers?: { name: string; value: string }[]; }
interface Mail { id: string; threadId?: string; snippet?: string; payload?: MailPayload; }
interface Event { id: string; summary?: string; start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string }; location?: string; htmlLink?: string; }

export async function gmailSearch(userId: number, query: string, maxResults: number) {
  const result = await json<{ messages?: { id: string }[] }>(userId, `${gmailBase}/messages?${new URLSearchParams({ q: query, maxResults: String(maxResults) })}`);
  const emails = await Promise.all((result.messages ?? []).map(async ({ id }) => {
    const detail = await json<Mail>(userId, `${gmailBase}/messages/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`);
    const headers = Object.fromEntries((detail.payload?.headers ?? []).map((item) => [item.name.toLowerCase(), item.value]));
    return { id, thread_id: detail.threadId, from: headers.from ?? "", subject: headers.subject ?? "(No Subject)", date: headers.date ?? "", snippet: detail.snippet ?? "" };
  }));
  return { ok: true, count: emails.length, emails };
}

function plainText(payload: MailPayload): string {
  if (payload.mimeType === "text/plain" && payload.body?.data) return Buffer.from(payload.body.data, "base64url").toString("utf8");
  return (payload.parts ?? []).map(plainText).filter(Boolean).join("\n");
}
export async function gmailThread(userId: number, threadId: string) {
  const result = await json<{ messages?: Mail[] }>(userId, `${gmailBase}/threads/${encodeURIComponent(threadId)}?format=full`);
  return { ok: true, thread_id: threadId, messages: (result.messages ?? []).map((item) => ({ id: item.id, body: (plainText(item.payload ?? {}) || item.snippet || "").slice(0, 3000), headers: item.payload?.headers })) };
}

export async function gmailWrite(userId: number, draft: boolean, args: { to: string; subject: string; body: string; thread_id?: string }) {
  if (/[\r\n]/.test(args.to + args.subject)) throw new HttpError(400, "Invalid mail headers.");
  const subject = `=?UTF-8?B?${Buffer.from(args.subject).toString("base64")}?=`;
  const encodedBody = Buffer.from(args.body).toString("base64").match(/.{1,76}/g)?.join("\r\n") ?? "";
  const raw = Buffer.from(`To: ${args.to}\r\nSubject: ${subject}\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${encodedBody}`).toString("base64url");
  const message = { raw, ...(args.thread_id ? { threadId: args.thread_id } : {}) };
  const result = await json<{ id: string; threadId?: string }>(userId, `${gmailBase}/${draft ? "drafts" : "messages/send"}`, { method: "POST", body: JSON.stringify(draft ? { message } : message) });
  return { ok: true, ...(draft ? { draft_id: result.id } : { message_id: result.id, thread_id: result.threadId }), to: args.to, subject: args.subject };
}

export async function calendarList(userId: number, days: number, maxResults: number) {
  const now = new Date();
  const params = new URLSearchParams({ timeMin: now.toISOString(), timeMax: new Date(now.getTime() + days * 86_400_000).toISOString(), maxResults: String(maxResults), singleEvents: "true", orderBy: "startTime" });
  const result = await json<{ items?: Event[] }>(userId, `${calendarBase}?${params}`);
  const events = (result.items ?? []).map((item) => ({ id: item.id, summary: item.summary ?? "(Untitled Event)", start: item.start?.dateTime ?? item.start?.date, end: item.end?.dateTime ?? item.end?.date, location: item.location ?? "", html_link: item.htmlLink ?? "" }));
  return { ok: true, count: events.length, events };
}

export async function calendarCreate(userId: number, args: { summary: string; start_iso: string; end_iso: string; description: string; attendees: string[] }) {
  if (Date.parse(args.end_iso) <= Date.parse(args.start_iso)) throw new HttpError(400, "Event end must be after its start.");
  const result = await json<Event>(userId, calendarBase, { method: "POST", body: JSON.stringify({ summary: args.summary, description: args.description, start: { dateTime: args.start_iso, timeZone: "Asia/Kolkata" }, end: { dateTime: args.end_iso, timeZone: "Asia/Kolkata" }, attendees: args.attendees.map((email) => ({ email })) }) });
  return { ok: true, event_id: result.id, summary: result.summary, start: result.start?.dateTime, end: result.end?.dateTime, html_link: result.htmlLink ?? "" };
}

export async function driveSearch(userId: number, query: string, maxResults: number) {
  const escaped = query.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const params = new URLSearchParams({ q: `${query ? `name contains '${escaped}' and ` : ""}trashed = false`, pageSize: String(maxResults), fields: "files(id,name,mimeType,modifiedTime,webViewLink)" });
  const result = await json<{ files?: Record<string, unknown>[] }>(userId, `${driveBase}?${params}`);
  return { ok: true, files: result.files ?? [] };
}

export async function driveRead(userId: number, fileId: string) {
  const url = `${driveBase}/${encodeURIComponent(fileId)}`;
  const meta = await json<{ mimeType: string }>(userId, `${url}?fields=mimeType`);
  if (meta.mimeType !== "application/vnd.google-apps.document" && !meta.mimeType.startsWith("text/")) return { ok: false, error: "unsupported_mime_type", message: "Only Google Docs and text files can be read." };
  const response = await googleRequest(userId, meta.mimeType === "application/vnd.google-apps.document" ? `${url}/export?mimeType=text/plain` : `${url}?alt=media`);
  const reader = response.body?.getReader();
  if (!reader) throw new HttpError(502, "Google returned no file body.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (size < 64_000) { const { done, value } = await reader.read(); if (done) break; chunks.push(value.slice(0, 64_000 - size)); size += value.length; }
  } finally { await reader.cancel(); reader.releaseLock(); }
  return { ok: true, file_id: fileId, content: Buffer.concat(chunks).toString("utf8").slice(0, 6000) };
}
