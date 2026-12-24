import "./globals.css";
import "./workspace-theme.css";
import type { ReactNode } from "react";

export const metadata = { title: "ChatOps", description: "Cloud-based agentic AI assistant" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
