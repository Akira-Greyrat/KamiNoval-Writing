import { describe, expect, it } from "vitest";

import {
  buildProjectWorkbenchNav,
  buildWorkspaceWorkbenchNav,
  getControlWorkbenchTheme,
} from "./workbench-theme";

describe("workbench theme helpers", () => {
  it("returns route-family theme copy without page transition classes", () => {
    const theme = getControlWorkbenchTheme("projects");

    expect(theme.eyebrow).toBe("项目库");
    expect(theme.heroMotionClassName).toBe("");
    expect(theme.panelMotionClassName).toBe("");
  });

  it("marks the active workspace destination", () => {
    expect(buildWorkspaceWorkbenchNav("projects")[1]).toMatchObject({
      label: "项目库",
      active: true,
      href: "/projects",
    });
  });

  it("marks the active project destination", () => {
    expect(buildProjectWorkbenchNav("world", "project_demo")[0]).toMatchObject({
      label: "The World",
      active: true,
      href: "/projects/project_demo/world",
    });
    expect(buildProjectWorkbenchNav("overview")[1]).toMatchObject({
      label: "总览",
      active: true,
    });
  });

  it("builds project-scoped routes when a project id is present", () => {
    expect(buildProjectWorkbenchNav("scenes", "project_demo")[3]).toMatchObject({
      label: "篇章",
      href: "/projects/project_demo/scenes",
      active: true,
    });
  });

  it("keeps scenes as the canonical chapter workbench route and links snowflake standalone", () => {
    expect(buildProjectWorkbenchNav("scenes", "project_demo")).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          href: "/projects/project_demo/scenes",
          active: true,
        }),
        expect.objectContaining({
          href: "/projects/project_demo/snowflake",
          active: false,
        }),
      ]),
    );
  });
});
