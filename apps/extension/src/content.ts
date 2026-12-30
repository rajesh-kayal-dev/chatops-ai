import type {
  ActionExecutionResult,
  BrowserAction,
  ContentScriptRequest,
  ContentScriptResponse,
  DomElementSnapshot,
  PageContext,
} from "./lib/types";

const CHATOPS_ID_ATTR = "data-chatops-id";
const INTERACTIVE_SELECTOR = [
  "a[href]",
  "button",
  "input",
  "select",
  "textarea",
  "[role='button']",
  "[role='link']",
  "[role='textbox']",
  "[contenteditable='true']",
].join(", ");

function readVisibleText(): string {
  const body = document.body;
  if (!body) return document.documentElement?.innerText?.trim() ?? "";
  return body.innerText.replace(/\n{3,}/g, "\n\n").trim().slice(0, 35_000);
}

function isElementVisible(el: HTMLElement): boolean {
  const style = window.getComputedStyle(el);
  if (
    style.display === "none" ||
    style.visibility === "hidden" ||
    style.opacity === "0"
  ) {
    return false;
  }
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function collectInteractiveElements(): DomElementSnapshot[] {
  const nodes = Array.from(
    document.querySelectorAll<HTMLElement>(INTERACTIVE_SELECTOR),
  );
  const snapshots: DomElementSnapshot[] = [];

  for (const el of nodes) {
    if (snapshots.length >= 150) break;
    if (!isElementVisible(el)) continue;

    const elementId = `el-${snapshots.length + 1}`;
    el.setAttribute(CHATOPS_ID_ATTR, elementId);

    const inputEl = el as HTMLInputElement;
    const anchorEl = el as HTMLAnchorElement;
    const disabled =
      "disabled" in inputEl
        ? Boolean(inputEl.disabled)
        : el.getAttribute("aria-disabled") === "true";

    const rawText = (el.innerText || el.textContent || "")
      .replace(/\s+/g, " ")
      .trim();
    const snapshot: DomElementSnapshot = {
      elementId,
      tag: el.tagName.toLowerCase(),
      ...(el.getAttribute("role")
        ? { role: el.getAttribute("role") ?? undefined }
        : {}),
      ...(inputEl.type ? { type: inputEl.type } : {}),
      ...(el.getAttribute("name")
        ? { name: el.getAttribute("name") ?? undefined }
        : {}),
      ...(rawText ? { text: rawText.slice(0, 200) } : {}),
      ...(inputEl.placeholder
        ? { placeholder: inputEl.placeholder.slice(0, 150) }
        : {}),
      ...(el.getAttribute("aria-label")
        ? { ariaLabel: el.getAttribute("aria-label")?.slice(0, 150) }
        : {}),
      ...(anchorEl.href ? { href: anchorEl.href.slice(0, 500) } : {}),
      ...(typeof inputEl.value === "string" &&
      inputEl.type !== "password" &&
      inputEl.value
        ? { value: inputEl.value.slice(0, 200) }
        : {}),
      ...(disabled ? { disabled: true } : {}),
    };

    snapshots.push(snapshot);
  }

  return snapshots;
}

function createPageContext(): PageContext {
  return {
    url: window.location.href,
    title: document.title,
    text: readVisibleText(),
    elements: collectInteractiveElements(),
    capturedAt: Date.now(),
  };
}

function setNativeInputValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  value: string,
): void {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
  if (descriptor?.set) {
    descriptor.set.call(el, value);
  } else {
    el.value = value;
  }
}

async function executeBrowserAction(
  action: BrowserAction,
): Promise<ActionExecutionResult> {
  if (action.type === "wait") {
    const ms = Math.min(Math.max(action.ms, 100), 10_000);
    await new Promise((resolve) => setTimeout(resolve, ms));
    return {
      ok: true,
      actionType: "wait",
      message: `Waited ${ms}ms.`,
    };
  }

  if (action.type === "scroll") {
    const amount = action.amount ?? Math.round(window.innerHeight * 0.75);
    if (action.direction === "top") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (action.direction === "bottom") {
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "smooth",
      });
    } else if (action.direction === "up") {
      window.scrollBy({ top: -amount, behavior: "smooth" });
    } else {
      window.scrollBy({ top: amount, behavior: "smooth" });
    }
    return {
      ok: true,
      actionType: "scroll",
      message: `Scrolled ${action.direction}.`,
    };
  }

  if (action.type === "finish") {
    return {
      ok: true,
      actionType: "finish",
      message: action.summary,
    };
  }

  if (action.type === "navigate") {
    return {
      ok: false,
      actionType: "navigate",
      error: "Navigation must be handled by the background service worker.",
    };
  }

  const target = document.querySelector<HTMLElement>(
    `[${CHATOPS_ID_ATTR}="${CSS.escape(action.elementId)}"]`,
  );
  if (!target) {
    return {
      ok: false,
      actionType: action.type,
      error: `Element "${action.elementId}" is no longer present on the page.`,
    };
  }

  if (!isElementVisible(target)) {
    return {
      ok: false,
      actionType: action.type,
      error: `Element "${action.elementId}" is not visible.`,
    };
  }

  target.scrollIntoView({ block: "center", behavior: "instant" });

  if (action.type === "click") {
    target.focus({ preventScroll: true });
    target.click();
    return {
      ok: true,
      actionType: "click",
      message: `Clicked ${action.elementId}.`,
    };
  }

  if (action.type === "select") {
    if (!(target instanceof HTMLSelectElement)) {
      return {
        ok: false,
        actionType: "select",
        error: `Element "${action.elementId}" is not a <select> element.`,
      };
    }
    target.value = action.value;
    target.dispatchEvent(new Event("change", { bubbles: true }));
    return {
      ok: true,
      actionType: "select",
      message: `Selected "${action.value}" in ${action.elementId}.`,
    };
  }

  if (action.type === "type") {
    target.focus({ preventScroll: true });
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement
    ) {
      const nextValue = action.clearFirst
        ? action.text
        : `${target.value}${action.text}`;
      setNativeInputValue(target, nextValue);
      target.dispatchEvent(new Event("input", { bubbles: true }));
      target.dispatchEvent(new Event("change", { bubbles: true }));
    } else if (target.isContentEditable) {
      target.textContent = action.clearFirst
        ? action.text
        : `${target.textContent ?? ""}${action.text}`;
      target.dispatchEvent(new Event("input", { bubbles: true }));
    } else {
      return {
        ok: false,
        actionType: "type",
        error: `Element "${action.elementId}" is not editable.`,
      };
    }

    if (action.pressEnter) {
      target.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true }),
      );
      target.dispatchEvent(
        new KeyboardEvent("keyup", { key: "Enter", code: "Enter", bubbles: true }),
      );
      const form = target.closest("form");
      if (form) {
        form.requestSubmit();
      }
    }

    return {
      ok: true,
      actionType: "type",
      message: `Typed into ${action.elementId}.`,
    };
  }

  return {
    ok: false,
    actionType: "unknown",
    error: "Unsupported action.",
  };
}

function isContentScriptRequest(value: unknown): value is ContentScriptRequest {
  if (value === null || typeof value !== "object" || !("type" in value)) {
    return false;
  }
  const type = (value as { type?: unknown }).type;
  return type === "extract-page-context" || type === "execute-browser-action";
}

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (!isContentScriptRequest(message)) return;

  if (message.type === "extract-page-context") {
    try {
      const response: ContentScriptResponse = {
        type: "page-context-result",
        ok: true,
        page: createPageContext(),
      };
      sendResponse(response);
    } catch (error) {
      const response: ContentScriptResponse = {
        type: "page-context-result",
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Unable to read the visible page content.",
      };
      sendResponse(response);
    }
    return;
  }

  if (message.type === "execute-browser-action") {
    void executeBrowserAction(message.action)
      .then((result): ContentScriptResponse => ({
        type: "action-execution-result",
        ok: true,
        result,
      }))
      .catch((error: unknown): ContentScriptResponse => ({
        type: "action-execution-result",
        ok: false,
        error: error instanceof Error ? error.message : "Action execution failed.",
      }))
      .then((response) => sendResponse(response));
    return true;
  }
});
