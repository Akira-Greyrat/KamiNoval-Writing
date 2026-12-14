"use client";

import { ErrorRecoveryPage } from "./error-recovery-page";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorRecoveryPage error={error} reset={reset} />;
}
