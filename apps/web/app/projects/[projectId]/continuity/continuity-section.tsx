import type { ReactNode } from "react";

/** Keep form fields mounted when folded so unsaved edits survive toggling. */
export function ContinuitySection({
  children,
  title,
  className = "",
}: {
  children: ReactNode;
  title: ReactNode;
  className?: string;
}) {
  return (
    <details className={`group/continuity ${className}`} open>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-lg py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-500 [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">{title}</div>
        <svg
          aria-hidden="true"
          className="size-4 shrink-0 text-stone-500 transition-transform group-open/continuity:rotate-90"
          viewBox="0 0 16 16"
          fill="none"
        >
          <path
            d="m6 3 5 5-5 5"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </summary>
      {children}
    </details>
  );
}
