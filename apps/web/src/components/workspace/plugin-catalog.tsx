import type { ReactNode } from "react";
import { Globe } from "lucide-react";

export interface PluginCatalogItem {
  id: string;
  name: string;
  description: string;
  badgeBg: string;
  icon: ReactNode;
  bullets: string[];
}

function GitHubLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="#181816" aria-hidden="true">
      <path d="M12 .5a12 12 0 0 0-3.79 23.4c.6.11.82-.26.82-.58v-2.02c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.09-.75.08-.74.08-.74 1.2.09 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.5 1 .11-.78.42-1.31.76-1.61-2.67-.3-5.47-1.34-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.17 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.65.24 2.87.12 3.17.77.84 1.24 1.91 1.24 3.22 0 4.6-2.81 5.62-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.69.83.57A12 12 0 0 0 12 .5Z" />
    </svg>
  );
}

function SlackLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#E01E5A" d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" />
      <path fill="#36C5F0" d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" />
      <path fill="#2EB67D" d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" />
      <path fill="#ECB22E" d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" />
    </svg>
  );
}

function LinearLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <rect width="24" height="24" rx="6" fill="#5E6AD2" />
      <path
        d="M5.3 14.8 9.2 18.7M5 11.2l7.8 7.8M6.1 7.7l10.2 10.2M9.1 5l9.9 9.9M12.8 4.6l6.6 6.6"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

function GmailLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#EA4335" d="M20 18h-2V9.25L12 13 6 9.25V18H4V6h1.2l6.8 4.25L18.8 6H20z" />
      <path fill="#4285F4" d="M4 6h2v12H4z" />
      <path fill="#34A853" d="M18 6h2v12h-2z" />
      <path fill="#FBBC05" d="M12 13 4 8V6l8 5 8-5v2z" />
    </svg>
  );
}

function CalendarLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="4" width="18" height="17" rx="3" fill="#FFFFFF" stroke="#4285F4" strokeWidth="1.5" />
      <path d="M3 8a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v1H3V8Z" fill="#4285F4" />
      <text x="12" y="17.5" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1967D2" fontFamily="Arial, sans-serif">31</text>
    </svg>
  );
}

function DriveLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#34A853" d="M8.7 4h6.6l6.2 10.7-3.3 5.7L12 9.7 8.7 4Z" />
      <path fill="#FBBC05" d="M2.5 14.7 8.7 4l3.3 5.7-6.2 10.7-3.3-5.7Z" />
      <path fill="#4285F4" d="M5.8 20.4 9.1 14.7h12.4l-3.3 5.7H5.8Z" />
    </svg>
  );
}

function NotionLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="3" fill="#FFFFFF" stroke="#181816" strokeWidth="1.6" />
      <path d="M7.5 16.5V7.5h2.1l4.9 6.3V7.5h2v9h-2.1l-4.9-6.3v6.3h-2Z" fill="#181816" />
    </svg>
  );
}

function FirecrawlLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#F97316"
        d="M12.6 2.2c.2 2.9-1.1 4.9-2.8 6.8C8 11 6.2 13.1 6.2 16a5.8 5.8 0 0 0 11.6 0c0-2.5-1.3-4.6-2.9-6.1.1 1.6-.6 2.9-1.7 3.7.3-2.5-.5-4.9-.6-11.4Z"
      />
      <path
        fill="#FDE047"
        d="M12.2 12.2c-.8 1.2-1.9 2.3-1.9 4a2.9 2.9 0 0 0 5.8 0c0-1.4-.8-2.4-1.6-3.2-.1.9-.6 1.5-1.2 1.8.2-1-.4-1.9-1.1-2.6Z"
      />
    </svg>
  );
}

function ExaLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" fill="#1F40FF" />
      <path d="M7 7.5h10M7 12h7.5M7 16.5h10" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

export const PLUGIN_CATALOG: PluginCatalogItem[] = [
  {
    id: "github",
    name: "GitHub",
    description: "Browse repositories, issues, and pull requests",
    badgeBg: "#f4f4f5",
    icon: <GitHubLogo />,
    bullets: [
      "Search code, issues, and pull requests in your repos",
      "Summarize PR diffs and review comments",
      "Draft issue descriptions and release notes",
    ],
  },
  {
    id: "slack",
    name: "Slack",
    description: "Search channels, messages, and team context",
    badgeBg: "#fdf2f8",
    icon: <SlackLogo />,
    bullets: [
      "Search channels, threads, and direct messages",
      "Summarize conversations and decisions",
      "Draft status updates for your team",
    ],
  },
  {
    id: "linear",
    name: "Linear",
    description: "Track issues, projects, and product cycles",
    badgeBg: "#eef2ff",
    icon: <LinearLogo />,
    bullets: [
      "Search issues, projects, and cycles",
      "Summarize sprint progress and blockers",
      "Draft issue descriptions and release updates",
    ],
  },
  {
    id: "gmail",
    name: "Gmail",
    description: "Read and manage Gmail messages",
    badgeBg: "#fef2f2",
    icon: <GmailLogo />,
    bullets: [
      "Search and summarize email threads",
      "Draft replies for your review before sending",
      "Read attachments referenced in chats",
    ],
  },
  {
    id: "calendar",
    name: "Google Calendar",
    description: "Read and manage calendar events",
    badgeBg: "#eff6ff",
    icon: <CalendarLogo />,
    bullets: [
      "Check upcoming meetings and availability",
      "Create and update calendar events with your confirmation",
      "Summarize your daily and weekly schedule",
    ],
  },
  {
    id: "drive",
    name: "Google Drive",
    description: "Search and read files in Google Drive",
    badgeBg: "#f0fdf4",
    icon: <DriveLogo />,
    bullets: [
      "Find documents, sheets, and PDFs across Drive",
      "Pull relevant context directly into conversations",
      "Respect your Google account sharing permissions",
    ],
  },
  {
    id: "notion",
    name: "Notion",
    description: "Search pages, databases, and team wikis",
    badgeBg: "#f5f5f4",
    icon: <NotionLogo />,
    bullets: [
      "Search and read your Notion workspace pages",
      "Pull specs and meeting notes directly into chat",
      "Create structured summaries and drafts",
    ],
  },
  {
    id: "web",
    name: "Web & Travel Search",
    description: "Live web search, flights, hotels, and movies",
    badgeBg: "#e0f2fe",
    icon: <Globe size={19} color="#0284c7" aria-hidden="true" />,
    bullets: [
      "Search live web results with source citations",
      "Look up flights, hotels, and movie showtimes",
      "Available automatically when server keys are configured",
    ],
  },
  {
    id: "firecrawl",
    name: "Firecrawl",
    description: "Crawl and extract clean markdown from any URL",
    badgeBg: "#fff7ed",
    icon: <FirecrawlLogo />,
    bullets: [
      "Turn any webpage into clean LLM-ready markdown",
      "Extract structured data across documentation sites",
      "Bypass noisy layouts and pull core content fast",
    ],
  },
  {
    id: "exa",
    name: "Exa",
    description: "Neural web search for developers and AI agents",
    badgeBg: "#eef2ff",
    icon: <ExaLogo />,
    bullets: [
      "Find semantically relevant technical articles and papers",
      "Search repos, docs, and blogs with high precision",
      "Retrieve clean page highlights for grounded answers",
    ],
  },
];
