"use client";

import { ErrorRecoveryPage } from "./error-recovery-page";
import "./globals.css";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="zh-CN">
      <body>
        <ErrorRecoveryPage error={error} reset={reset} />
      </body>
    </html>
  );
}
