"use client";

import { Children, type ReactNode } from "react";

import { WorkbenchToolrail, WorkbenchToolrailItem } from "./scenes/workbench-toolrail";

const ICONS = ["i", "*", "+"] as const;

export function FloatingOverviewInspector({ children }: { children: ReactNode }) {
  const panels = Children.toArray(children);

  return (
    <WorkbenchToolrail>
      {panels.map((panel, index) => (
        <WorkbenchToolrailItem
          key={`overview-toolrail-${index}`}
          icon={ICONS[index] ?? "."}
          label={`概览工具 ${index + 1}`}
        >
          {panel}
        </WorkbenchToolrailItem>
      ))}
    </WorkbenchToolrail>
  );
}
