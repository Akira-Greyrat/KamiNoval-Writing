"use client";

import { useRouter } from "next/navigation";
import { MagnifyingGlassIcon } from "@radix-ui/react-icons";
import { useEffect, useState } from "react";

import { RadixFormSelect, type RadixFormSelectOption } from "./radix-form-select";

export function ContinuityChapterLocator({
  chapterId,
  chapters,
  initialQuery,
  projectId,
}: {
  chapterId: string;
  chapters: RadixFormSelectOption[];
  initialQuery: string;
  projectId: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [selectedChapterId, setSelectedChapterId] = useState(chapterId);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setSelectedChapterId(chapterId);
  }, [chapterId]);

  return (
    <form
      className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(220px,0.72fr)_auto] md:items-end"
      onSubmit={(event) => {
        event.preventDefault();
        const params = new URLSearchParams();
        if (query.trim()) params.set("q", query.trim());
        if (selectedChapterId) params.set("chapter", selectedChapterId);
        router.push(`/projects/${encodeURIComponent(projectId)}/continuity?${params.toString()}`, { scroll: false });
      }}
    >
      <div className="relative min-w-0">
        <MagnifyingGlassIcon aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input aria-label="搜索章节号、标题或摘要" className="w-full rounded-[12px] border border-stone-300/80 bg-white/80 py-2 pl-10 pr-3 text-sm text-stone-800 outline-none placeholder:text-stone-400 focus:border-amber-500" onChange={(event) => setQuery(event.currentTarget.value)} placeholder="例如：120 / 失踪 / 旧城" value={query} />
      </div>
      <RadixFormSelect ariaLabel="选择章节" className="w-full rounded-[12px] border border-stone-300/80 bg-white/80 px-3 py-2 text-sm text-stone-800 outline-none focus:border-amber-500" defaultValue={chapterId} name="chapter" onValueChange={setSelectedChapterId} options={chapters} />
      <button className="inline-flex items-center justify-center rounded-[12px] bg-amber-300 px-3.5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-200" type="submit">定位章节</button>
    </form>
  );
}
