import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ProjectGenreTagsEditor } from "../app/projects/[projectId]/plot-tree/project-genre-tags-editor";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

const router = {
  push: vi.fn(),
  refresh: vi.fn(),
};

vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));

vi.mock("@/components/ui/button", () => ({
  Button: ({ children, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) =>
    React.createElement("button", props, children),
}));

vi.mock("@/components/ui/tags-input-no-edit", () => ({
  TagsInputNoEdit: ({ tags }: { tags: string[] }) =>
    React.createElement("div", null, tags.join("、")),
}));

describe("ProjectGenreTagsEditor", () => {
  it("renders the focused tag editor without plot-tree navigation or inspector", () => {
    const markup = renderToStaticMarkup(
      React.createElement(ProjectGenreTagsEditor, {
        initialTags: ["悬疑", "奇幻"],
        options: ["悬疑", "奇幻", "犯罪"],
        projectId: "project-1",
        saveGenreTagsAction: vi.fn(),
      }),
    );

    expect(markup).toContain("修改作品标签");
    expect(markup).toContain("保存作品标签");
    expect(markup).toContain("返回项目总览");
    expect(markup).not.toContain('aria-label="卷与幕"');
    expect(markup).not.toContain("生成下一幕建议");
  });
});
