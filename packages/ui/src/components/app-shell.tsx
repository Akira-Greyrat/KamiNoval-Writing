import type { ReactNode } from "react";

export function AppShell({
  title,
  children
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-transparent text-slate-100">
      <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6 py-10 sm:px-8 lg:px-10">
        <header className="mb-10">
          <p className="text-sm uppercase tracking-[0.35em] text-amber-300/90">
            KamiNoval Workspace
          </p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-white">
            {title}
          </h1>
        </header>
        {children}
      </div>
    </main>
  );
}
