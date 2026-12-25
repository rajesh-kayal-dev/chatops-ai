const CHAT_ROUTE = /^\/chat\/(\d+)\/?$/;

function positiveId(raw: string | null | undefined): number | undefined {
  if (!raw || !/^\d+$/.test(raw)) return undefined;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

export function parseChatId(pathname: string, search: string): number | undefined {
  const match = CHAT_ROUTE.exec(pathname);
  if (match) return positiveId(match[1]);
  return positiveId(new URLSearchParams(search).get("chat"));
}

export function currentChatId(): number | undefined {
  if (typeof window === "undefined") return undefined;
  return parseChatId(window.location.pathname, window.location.search);
}

export function chatIdFromHref(href: string): number | undefined {
  try {
    const url = new URL(href, "http://chatops.local");
    return parseChatId(url.pathname, url.search);
  } catch {
    return undefined;
  }
}

export function chatPath(id: number): string {
  return `/chat/${id}`;
}

export function currentHref(): string {
  if (typeof window === "undefined") return "/";
  return `${window.location.pathname}${window.location.search}`;
}

export function replaceBrowserUrl(path: string): void {
  if (typeof window === "undefined") return;
  if (`${window.location.pathname}${window.location.search}` === path) return;
  window.history.replaceState(window.history.state, "", path);
}

export function pushBrowserUrl(path: string): void {
  if (typeof window === "undefined") return;
  if (`${window.location.pathname}${window.location.search}` === path) return;
  window.history.pushState(null, "", path);
}
