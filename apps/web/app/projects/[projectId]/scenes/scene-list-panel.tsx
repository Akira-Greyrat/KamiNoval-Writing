"use client";

import { useRef } from "react";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { GlassPanel, SectionLabel } from "@kaminoval/ui";

gsap.registerPlugin(useGSAP);

export interface SceneListCardItem {
  id: string;
  href: string;
  title: string;
  summary: string;
  active: boolean;
  characterCount: number;
  dialogueDraftCount: number;
  hasEnrichment: boolean;
}

export function SceneListPanel({
  items,
}: {
  items: SceneListCardItem[];
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      gsap.fromTo(
        ".kv-scene-list-card",
        { autoAlpha: 0, y: 16, scale: 0.985 },
        {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          duration: 0.42,
          stagger: 0.045,
          ease: "power2.out",
        },
      );
    },
    { scope: rootRef, dependencies: [items.map((item) => item.id).join("|")] },
  );

  return (
    <div ref={rootRef}>
      <GlassPanel className="kv-scene-list-panel">
        <div>
          <SectionLabel>{"\u573a\u666f\u5217\u8868"}</SectionLabel>
        </div>

        <div className="mt-4 space-y-3">
          {items.map((scene, index) => (
            <a
              key={scene.id}
              href={scene.href}
              data-active={scene.active ? "true" : "false"}
              className={`kv-scene-list-card block rounded-[22px] border p-4 transition ${
                scene.active
                  ? "border-amber-300/50 bg-amber-300/10"
                  : "border-slate-700/70 bg-slate-950/50 hover:border-amber-300/20"
              }`}
            >
              <div className="kv-scene-list-card__accent" aria-hidden="true" />
              <div className="flex items-start justify-between gap-3">
                <div className="kv-scene-list-card__hero">
                  <span className="kv-scene-list-card__orb" aria-hidden="true">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-[0.24em] text-slate-500">
                      {`\u573a\u666f ${index + 1}`}
                    </p>
                    <h3 className="mt-2 text-sm font-semibold text-slate-100">{scene.title}</h3>
                  </div>
                </div>
                <span className="kv-scene-list-card__status">
                  {scene.hasEnrichment ? "\u5df2\u8865\u5f3a" : "\u5f85\u8865\u5f3a"}
                </span>
              </div>

              <p className="mt-3 text-sm leading-6 text-slate-400">{scene.summary}</p>

              <div className="mt-4 flex items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  <span className="kv-scene-list-card__pill">
                    {`${scene.characterCount} \u89d2\u8272`}
                  </span>
                  <span className="kv-scene-list-card__pill">
                    {`${scene.dialogueDraftCount} \u5bf9\u8bdd\u8349\u6848`}
                  </span>
                  {scene.active ? (
                    <span className="kv-scene-list-card__pill kv-scene-list-card__pill--active">
                      {"\u5f53\u524d\u7f16\u8f91"}
                    </span>
                  ) : null}
                </div>

                <span className="kv-scene-list-card__jump">
                  {scene.active ? "\u7ee7\u7eed" : "\u8fdb\u5165"}
                </span>
              </div>
            </a>
          ))}
        </div>
      </GlassPanel>
    </div>
  );
}
