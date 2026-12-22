import type { StreamEvent } from "../components/workspace/types";

export async function readChatStream(response: Response, onEvent: (event: StreamEvent) => void) {
  if (!response.body) throw new Error("Missing stream body");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let completed = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      let match: RegExpExecArray | null;
      while ((match = /\r?\n\r?\n/.exec(buffer))) {
        const block = buffer.slice(0, match.index);
        buffer = buffer.slice(match.index + match[0].length);
        const data = block.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
        if (!data || data === "[DONE]") continue;
        const event = JSON.parse(data) as StreamEvent;
        if (event.type === "error" || event.error) throw new Error(event.error ?? "Chat could not be completed.");
        if (event.type === "completed") completed = true;
        onEvent(event);
      }
      if (done) break;
    }
    if (!completed) throw new Error("The connection ended before the reply was saved. Check history before retrying.");
  } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
}
