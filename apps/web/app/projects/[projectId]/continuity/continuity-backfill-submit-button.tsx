"use client";

import { ReloadIcon } from "@radix-ui/react-icons";
import React from "react";
import { useFormStatus } from "react-dom";

export function ContinuityBackfillButton({
  className,
  pending,
}: {
  className: string;
  pending: boolean;
}) {
  return (
    <button
      aria-busy={pending}
      className={className}
      disabled={pending}
      type="submit"
    >
      {pending ? <ReloadIcon aria-hidden="true" className="animate-spin" /> : null}
      {pending ? "正在补全连续性…" : "一键补全已写正文的连续性"}
    </button>
  );
}

export function ContinuityBackfillSubmitButton({
  className,
}: {
  className: string;
}) {
  const { pending } = useFormStatus();

  return <ContinuityBackfillButton className={className} pending={pending} />;
}
