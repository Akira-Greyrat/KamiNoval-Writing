import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { AppSettingsEffects } from "./app-settings-effects";
import { ContextMenuGuard } from "./context-menu-guard";
import { DesktopRuntimeBridge } from "./desktop-runtime-bridge";
import { GlobalAssistantSidebar } from "./global-assistant-sidebar";
import { RuntimeLogBridge } from "./runtime-log-bridge";
import "./globals.css";

export const metadata: Metadata = {
  title: "KamiNoval",
  description: "Novel creation workspace",
  icons: {
    icon: [
      { url: "/kaminoval-icon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/kaminoval-icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/kaminoval-icon-64.png", sizes: "64x64", type: "image/png" },
    ],
    apple: "/kaminoval-icon.png",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <DesktopRuntimeBridge />
        <AppSettingsEffects />
        <RuntimeLogBridge />
        <ContextMenuGuard />
        <Suspense fallback={null}>
          <GlobalAssistantSidebar />
          {children}
        </Suspense>
      </body>
    </html>
  );
}
