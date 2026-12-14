import { beforeEach, describe, expect, it, vi } from "vitest";

import { createEmptyProject } from "@kaminoval/domain";

const navigationMock = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
  redirect: vi.fn((href: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { href });
  }),
}));

const storageMock = vi.hoisted(() => ({
  loadProject: vi.fn(),
  saveProject: vi.fn(),
}));

vi.mock("next/navigation", () => navigationMock);
vi.mock("./storage", () => ({
  getStorage: () => storageMock,
}));

import {
  buildSnowflakePostSaveHref,
  saveSnowflakeTargetChapterCountAction,
} from "../app/projects/[projectId]/snowflake/actions";

describe("snowflake target chapter count action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("builds a same-project post-save route from trusted server inputs", () => {
    expect(
      buildSnowflakePostSaveHref({
        projectId: "project demo",
        stage: "6",
      }),
    ).toBe("/projects/project%20demo/snowflake?stage=6");

    expect(
      buildSnowflakePostSaveHref({
        projectId: "project_demo",
        stage: "https://evil.example/steal",
      }),
    ).toBe("/projects/project_demo/snowflake?stage=1");
  });

  it("ignores forged redirect targets while saving the normalized chapter count", async () => {
    const project = createEmptyProject({ name: "Demo" });
    const formData = new FormData();

    project.id = "project_demo";
    formData.set("projectId", "project_demo");
    formData.set("targetChapterCount", "99");
    formData.set("stage", "7");
    formData.set("redirectTo", "https://evil.example/steal");
    storageMock.loadProject.mockResolvedValue(project);
    storageMock.saveProject.mockResolvedValue(undefined);

    await expect(saveSnowflakeTargetChapterCountAction(formData)).rejects.toMatchObject({
      href: "/projects/project_demo/snowflake?stage=7",
    });

    expect(project.snowflake.targetChapterCount).toBe(20);
    expect(storageMock.saveProject).toHaveBeenCalledWith(project);
    expect(navigationMock.redirect).toHaveBeenCalledWith(
      "/projects/project_demo/snowflake?stage=7",
    );
    expect(navigationMock.redirect).not.toHaveBeenCalledWith(
      "https://evil.example/steal",
    );
  });
});
