import "./globals.css";
import "./workspace-theme.css";
import type { ReactNode } from "react";
import { PwaRegistrar } from "../components/pwa/pwa-manager";

export const metadata = {
  title: "ChatOps",
  description: "Cloud-based agentic AI assistant",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/assets/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta name="theme-color" content="#181816" />
      </head>
      <body>
        <PwaRegistrar />
        {children}
      </body>
    </html>
  );
}
