import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const css = readFileSync(
  new URL("../app/globals.css", import.meta.url),
  "utf8",
);
const finalShellOverrides = css.slice(
  css.lastIndexOf("/* Final shell alignment"),
);
const writingAssistantPanel = readFileSync(
  new URL(
    "../app/projects/[projectId]/scenes/writing-assistant-panel.tsx",
    import.meta.url,
  ),
  "utf8",
);
const novelAgentResultWorkspace = readFileSync(
  new URL(
    "../app/projects/[projectId]/scenes/novel-agent-result-workspace.tsx",
    import.meta.url,
  ),
  "utf8",
);
const useNovelAgent = readFileSync(
  new URL(
    "../app/projects/[projectId]/scenes/use-novel-agent.ts",
    import.meta.url,
  ),
  "utf8",
);
const immersiveWritingForm = readFileSync(
  new URL(
    "../app/projects/[projectId]/scenes/immersive-writing-form.tsx",
    import.meta.url,
  ),
  "utf8",
);
const globalAssistantSidebar = readFileSync(
  new URL("../app/global-assistant-sidebar.tsx", import.meta.url),
  "utf8",
);
const plotTreeWorkspace = readFileSync(
  new URL(
    "../app/projects/[projectId]/plot-tree/plot-tree-workspace.tsx",
    import.meta.url,
  ),
  "utf8",
);

function cssRuleBody(source: string, selector: string) {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const selectorMatch = source.match(
    new RegExp(`(?:^|\\r?\\n)\\s*${escapedSelector}\\s*\\{`, "u"),
  );
  const selectorIndex = selectorMatch?.index ?? -1;
  const openingBraceIndex = source.indexOf("{", selectorIndex);
  const closingBraceIndex = source.indexOf("}", openingBraceIndex);

  expect(selectorIndex).toBeGreaterThanOrEqual(0);
  expect(openingBraceIndex).toBeGreaterThan(selectorIndex);
  expect(closingBraceIndex).toBeGreaterThan(openingBraceIndex);

  return source.slice(openingBraceIndex + 1, closingBraceIndex);
}

describe("final workspace CSS contracts", () => {
  it("keeps project content separated from the center header", () => {
    expect(finalShellOverrides).toMatch(
      /kv-project-workbench--kun:not\(\.kv-project-workbench--writing\)[\s\S]*?padding-top:\s*var\(--kv-workbench-content-gap\)/u,
    );
  });

  it("keeps assistant footer controls balanced and hover popovers visible", () => {
    expect(finalShellOverrides).toMatch(
      /\.kv-writing-assistant__claudian-status\s*\{[\s\S]*?grid-template-columns:[\s\S]*?minmax\(4\.6rem,\s*0\.9fr\)[\s\S]*?minmax\(6\.9rem,\s*1\.35fr\)[\s\S]*?overflow:\s*visible/u,
    );
  });

  it("removes the manual context directory control from the writing assistant", () => {
    for (const removedContextControl of [
      'title="添加上下文目录"',
      "contextPaths",
      "external_context_paths",
      "kv-writing-assistant__context-chips",
      "kv-writing-assistant__context-folder",
    ]) {
      expect(writingAssistantPanel).not.toContain(removedContextControl);
    }

    expect(writingAssistantPanel).toContain("当前会话上下文用量");
    expect(writingAssistantPanel).not.toMatch(/\bprojectId\b/u);
    expect(immersiveWritingForm).not.toMatch(
      /<WritingAssistantPanel[\s\S]*?\bprojectId\s*=/u,
    );
    expect(globalAssistantSidebar).not.toMatch(
      /<WritingAssistantPanel[\s\S]*?\bprojectId\s*=/u,
    );
    expect(css).not.toContain("kv-writing-assistant__context-folder");
    expect(css).not.toContain("kv-writing-assistant__context-chips");
  });

  it("does not render an empty novel agent result workspace", () => {
    expect(novelAgentResultWorkspace).toMatch(
      /if \(!result && !isPending && !error\) \{\s*return null;\s*\}/u,
    );
  });

  it("exposes whether the novel agent has a visible center workspace", () => {
    expect(useNovelAgent).toMatch(
      /const hasVisibleWorkspace = hasVisibleNovelAgentWorkspace\(\{[\s\S]*?isApplyingPatches,[\s\S]*?patchResult,[\s\S]*?result,[\s\S]*?\}\);/u,
    );
    expect(useNovelAgent).toMatch(/return \{[\s\S]*?hasVisibleWorkspace,/u);
  });

  it("switches the writing center to the novel agent workspace when visible", () => {
    const writingCenter = immersiveWritingForm.match(
      /<section\s+className="kv-writing-page">([\s\S]*?)<\/section>/u,
    )?.[1];

    expect(writingCenter).toBeDefined();
    expect(writingCenter).toMatch(
      /\{\s*novelAgentEnabled\s*&&\s*novelAgent\.hasVisibleWorkspace\s*\?\s*\(\s*<div\s+className="[^"]*kv-writing-center-surface--agent[^"]*">[\s\S]*?<NovelAgentResultWorkspace/u,
    );
    expect(writingCenter).toMatch(
      /<\/div>\s*\)\s*:\s*\(\s*<div\b[^>]*className="[^"]*kv-writing-center-surface--editor[^"]*"[^>]*>\s*<EditorContent\s+editor=\{editor\}\s*\/>\s*<\/div>\s*\)\s*\}/u,
    );

    for (const prop of [
      "error",
      "isApplyingPatches",
      "isPending",
      "patchResult",
      "result",
      "taskMeta",
      "canReplaceSelection",
      "onAdoptOption",
      "onApplyArtifactUpdates",
      "onDismiss",
      "onInsertDraft",
      "onReplaceSelection",
      "onSkipArtifactUpdates",
    ]) {
      expect(writingCenter).toMatch(new RegExp(`\\b${prop}\\s*=`));
    }

    expect(writingCenter?.match(/<NovelAgentResultWorkspace\b/gu)).toHaveLength(
      1,
    );
    expect(writingCenter?.match(/<EditorContent\b/gu)).toHaveLength(1);
    expect(writingCenter).toMatch(/onDismiss=\{dismissNovelAgentWorkspace\}/u);
  });

  it("returns to the editor after successful draft insertion or replacement only", () => {
    expect(immersiveWritingForm).toMatch(
      /function insertNovelAgentDraft[\s\S]*?novelAgent\.isApplyingPatches[\s\S]*?const inserted = [\s\S]*?\.run\(\);[\s\S]*?if \(inserted && dismissWorkspace\) \{\s*dismissNovelAgentWorkspace\(\);\s*\}/u,
    );
    expect(immersiveWritingForm).toMatch(
      /function replaceSelectionWithNovelAgentDraft[\s\S]*?const replaced = [\s\S]*?\.run\(\);[\s\S]*?if \(replaced\) \{\s*dismissNovelAgentWorkspace\(\);\s*\}/u,
    );

    const applyArtifactUpdates = immersiveWritingForm.match(
      /function applyNovelAgentArtifactUpdates[\s\S]*?(?=function skipNovelAgentUpdates)/u,
    )?.[0];
    expect(applyArtifactUpdates).toBeDefined();
    expect(applyArtifactUpdates).not.toContain("dismissWorkspace");
  });

  it("renders a return-to-editor control for novel agent results and errors", () => {
    expect(novelAgentResultWorkspace).toMatch(/onDismiss:\s*\(\)\s*=>\s*void/u);
    expect(novelAgentResultWorkspace).toMatch(
      /<button[\s\S]*?onClick=\{onDismiss\}[\s\S]*?>\s*返回编辑器\s*<\/button>/u,
    );
  });

  it("keeps the novel agent center surface opaque, isolated, and scrollable", () => {
    const agentSurface = cssRuleBody(css, ".kv-writing-center-surface--agent");

    expect(agentSurface).toMatch(/overflow:\s*auto\s*;/u);
    expect(agentSurface).toMatch(/isolation:\s*isolate\s*;/u);
    expect(agentSurface).toMatch(
      /background:\s*var\(--kv-app-surface-strong\)\s*;/u,
    );
  });

  it("keeps writing style profile tags compact when library cards have different heights", () => {
    const styleCard = cssRuleBody(css, ".kv-writing-style-card");
    const styleGrid = cssRuleBody(
      css,
      ".kv-writing-style-page .kv-entity-card-grid",
    );
    const styleMeta = cssRuleBody(
      css,
      ".kv-writing-style-card .kv-entity-card__meta",
    );
    const styleTag = cssRuleBody(
      css,
      ".kv-writing-style-card .kv-entity-card__meta > span",
    );

    expect(styleCard).toMatch(/grid-template-rows:\s*auto auto auto\s*;/u);
    expect(styleCard).toMatch(/align-content:\s*start\s*;/u);
    expect(styleGrid).toMatch(/align-items:\s*start\s*;/u);
    expect(styleMeta).toMatch(/align-items:\s*flex-start\s*;/u);
    expect(styleTag).toMatch(/align-self:\s*flex-start\s*;/u);
  });

  it("keeps plot-tree progression actions on one line in their desktop action row", () => {
    const actions = cssRuleBody(
      css,
      ".kv-plot-tree-workspace--act-studio .kv-plot-tree-recommendation-actions > button",
    );

    expect(actions).toMatch(/white-space:\s*nowrap\s*;/u);
  });

  it("renders the plot-tree delete menu in the document portal coordinate space", () => {
    expect(plotTreeWorkspace).toMatch(
      /typeof document !== "undefined" && volumeMenu[\s\S]*?createPortal\([\s\S]*?className="kv-plot-tree-volume-menu"[\s\S]*?document\.body,/u,
    );
  });

  it("provides opaque light and dark agent center theme surfaces", () => {
    const lightAgentSurface = cssRuleBody(
      css,
      'html[data-kv-theme="light"] .kv-writing-center-surface--agent',
    );
    const darkAgentSurface = cssRuleBody(
      css,
      'html[data-kv-theme="dark"] .kv-writing-center-surface--agent',
    );

    expect(lightAgentSurface).toMatch(
      /--kv-app-surface-strong:\s*#[\da-f]{6}\s*;/iu,
    );
    expect(darkAgentSurface).toMatch(
      /--kv-app-surface-strong:\s*#[\da-f]{6}\s*;/iu,
    );
    expect(lightAgentSurface).not.toMatch(/rgba?\(/iu);
    expect(darkAgentSurface).not.toMatch(/rgba?\(/iu);
  });

  it("uses opaque theme surfaces and theme text tokens inside the novel agent workspace", () => {
    const workspace = cssRuleBody(css, ".kv-novel-agent-workspace");
    const cards = cssRuleBody(css, ".kv-novel-agent-patches");
    const errorSurface = cssRuleBody(css, ".kv-novel-agent-workspace__error");
    const darkAgentSurface = cssRuleBody(
      css,
      'html[data-kv-theme="dark"] .kv-writing-center-surface--agent',
    );

    expect(workspace).toMatch(/background:\s*var\(--kv-agent-surface\)\s*;/u);
    expect(workspace).toMatch(/color:\s*var\(--kv-agent-ink\)\s*;/u);
    expect(cards).toMatch(/background:\s*var\(--kv-agent-card-surface\)\s*;/u);
    expect(errorSurface).toMatch(
      /background:\s*var\(--kv-agent-error-surface\)\s*;/u,
    );
    expect(errorSurface).toMatch(/color:\s*var\(--kv-agent-error\)\s*;/u);

    for (const token of [
      "--kv-agent-surface",
      "--kv-agent-card-surface",
      "--kv-agent-muted-surface",
      "--kv-agent-error-surface",
      "--kv-agent-ink",
      "--kv-agent-muted",
    ]) {
      expect(darkAgentSurface).toMatch(
        new RegExp(`${token}:\\s*#[\\da-f]{6}\\s*;`, "iu"),
      );
    }
    expect(darkAgentSurface).not.toMatch(/rgba?\(/iu);
  });
});
