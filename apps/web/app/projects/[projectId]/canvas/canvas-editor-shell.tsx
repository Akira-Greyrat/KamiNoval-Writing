"use client";

import dynamic from "next/dynamic";

import type {
  ProjectCanvasDocument,
  ProjectThemeMode,
} from "@kaminoval/domain";

import type { ProjectCanvasEntity } from "./project-canvas-editor";

const ProjectCanvasEditor = dynamic(
  () =>
    import("./project-canvas-editor").then(
      (module) => module.ProjectCanvasEditor,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="kv-project-canvas__loading" role="status">
        正在加载自由画布…
      </div>
    ),
  },
);

export function CanvasEditorShell(props: {
  entities: ProjectCanvasEntity[];
  initialDocument: ProjectCanvasDocument;
  projectId: string;
  themeMode: ProjectThemeMode;
}) {
  return <ProjectCanvasEditor {...props} />;
}
