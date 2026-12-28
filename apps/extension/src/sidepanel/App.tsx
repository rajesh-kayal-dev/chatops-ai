import { useEffect, useState, type FormEvent } from "react";
import type {
  BackgroundRequest,
  BackgroundResponse,
  ChatMessage,
  ChatMode,
  PageContext,
  TabSummary,
} from "../lib/types";
import { Composer } from "./components/Composer";
import { Header } from "./components/Header";
import { MessageList } from "./components/MessageList";
import { PageContextStrip } from "./components/PageContextStrip";

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "The extension service worker did not respond.";
}

async function sendBackgroundRequest(
  request: BackgroundRequest,
): Promise<BackgroundResponse> {
  return (await chrome.runtime.sendMessage(request)) as BackgroundResponse;
}

export function App() {
  const [mode, setMode] = useState<ChatMode>("chat");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [tab, setTab] = useState<TabSummary | null>(null);
  const [pageContext, setPageContext] = useState<PageContext | null>(null);
  const [readingPage, setReadingPage] = useState(false);
  const [contextError, setContextError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const refreshActiveTab = async () => {
      try {
        const response = await sendBackgroundRequest({
          type: "get-active-tab",
        });
        if (cancelled) return;
        if (response.type === "active-tab-result" && response.ok) {
          setTab(response.tab);
          setContextError("");
        } else {
          setTab(null);
          if (response.type === "active-tab-result") {
            setContextError(response.error);
          }
        }
      } catch (error) {
        if (cancelled) return;
        setTab(null);
        setContextError(errorMessage(error));
      }
    };

    void refreshActiveTab();

    const handleActivated = () => {
      setPageContext(null);
      setContextError("");
      void refreshActiveTab();
    };

    const handleUpdated = (
      _tabId: number,
      changeInfo: chrome.tabs.OnUpdatedInfo,
      changedTab: chrome.tabs.Tab,
    ) => {
      if (!changedTab.active) return;
      if (changeInfo.status !== "complete" && !changeInfo.url) return;
      if (changeInfo.url) setPageContext(null);
      void refreshActiveTab();
    };

    chrome.tabs.onActivated.addListener(handleActivated);
    chrome.tabs.onUpdated.addListener(handleUpdated);
    return () => {
      cancelled = true;
      chrome.tabs.onActivated.removeListener(handleActivated);
      chrome.tabs.onUpdated.removeListener(handleUpdated);
    };
  }, []);

  async function handleReadPage() {
    setReadingPage(true);
    setContextError("");
    try {
      const response = await sendBackgroundRequest({
        type: "read-active-page",
      });
      if (response.type === "read-active-page-result" && response.ok) {
        setTab(response.tab);
        setPageContext(response.page);
      } else {
        if (response.type === "read-active-page-result") {
          setContextError(response.error);
        }
      }
    } catch (error) {
      setContextError(errorMessage(error));
    } finally {
      setReadingPage(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (!content) return;
    const message: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content,
      createdAt: Date.now(),
    };
    setMessages((current) => [...current, message]);
    setDraft("");
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-canvas text-ink">
      <Header mode={mode} onModeChange={setMode} tab={tab} />
      <PageContextStrip
        tab={tab}
        pageContext={pageContext}
        readingPage={readingPage}
        error={contextError}
        onReadPage={() => void handleReadPage()}
        onClearPageContext={() => setPageContext(null)}
      />
      <main className="chatops-scrollbar min-h-0 flex-1 overflow-y-auto">
        <MessageList
          messages={messages}
          mode={mode}
          hasPageContext={Boolean(pageContext)}
        />
      </main>
      <Composer
        mode={mode}
        draft={draft}
        hasPageContext={Boolean(pageContext)}
        onDraftChange={setDraft}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
