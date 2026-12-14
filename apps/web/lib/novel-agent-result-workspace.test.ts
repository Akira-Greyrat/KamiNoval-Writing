import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { NovelAgentResultWorkspace } from "../app/projects/[projectId]/scenes/novel-agent-result-workspace";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

describe("NovelAgentResultWorkspace", () => {
  it("allows adopting a draft-only option with no artifact patches", () => {
    const markup = renderToStaticMarkup(
      React.createElement(NovelAgentResultWorkspace, {
        onAdoptOption: vi.fn(),
        onApplyArtifactUpdates: vi.fn(),
        onDismiss: vi.fn(),
        onInsertDraft: vi.fn(),
        onReplaceSelection: vi.fn(),
        onSkipArtifactUpdates: vi.fn(),
        result: {
          artifactPatches: [],
          options: [
            {
              artifactPatchIds: [],
              draftText: "option draft",
              id: "option-1",
              label: "Option A",
              rationale: null,
              risks: [],
              summary: null,
              title: "A path",
              uiId: "option-ui-1",
            },
          ],
          reviewMarkdown: null,
          revisionMarkdown: null,
        } as never,
      }),
    );
    const adoptButton = markup.match(/<button([^>]*)>采用这个剧情方向<\/button>/u);

    expect(adoptButton).not.toBeNull();
    expect(adoptButton?.[1]).not.toContain("disabled");
  });

  it("disables every editor-returning action while artifact patches are applying", () => {
    const markup = renderToStaticMarkup(
      React.createElement(NovelAgentResultWorkspace, {
        canReplaceSelection: true,
        isApplyingPatches: true,
        onAdoptOption: vi.fn(),
        onApplyArtifactUpdates: vi.fn(),
        onDismiss: vi.fn(),
        onInsertDraft: vi.fn(),
        onReplaceSelection: vi.fn(),
        onSkipArtifactUpdates: vi.fn(),
        result: {
          artifactPatches: [],
          options: [
            {
              artifactPatchIds: [],
              draftText: "option draft",
              id: "option-1",
              label: "Option A",
              rationale: null,
              risks: [],
              summary: null,
              title: "A path",
              uiId: "option-ui-1",
            },
          ],
          reviewMarkdown: null,
          revisionMarkdown: "revision draft",
        } as never,
      }),
    );

    const editorActionButtons = Array.from(
      markup.matchAll(/<button([^>]*)>(返回编辑器|插入为新段落|替换选中文本)<\/button>/gu),
    );

    expect(editorActionButtons).toHaveLength(5);
    expect(editorActionButtons.every((match) => match[1]?.includes("disabled"))).toBe(true);
  });
});
