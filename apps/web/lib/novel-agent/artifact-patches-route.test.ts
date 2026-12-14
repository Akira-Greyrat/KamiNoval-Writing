import { beforeEach, describe, expect, it, vi } from "vitest";

import { createEmptyProject, type ProjectData } from "@kaminoval/domain";

import { POST } from "../../app/api/projects/[projectId]/novel-agent/[taskId]/artifact-patches/route";

let project: ProjectData;
const storage = {
  loadProject: vi.fn(),
  saveProject: vi.fn(),
};

vi.mock("../storage", () => ({
  getStorage: () => storage,
}));

function createRouteRequest(body: unknown) {
  return new Request(
    "http://localhost/api/projects/project-1/novel-agent/task-1/artifact-patches",
    {
      method: "POST",
      body: JSON.stringify(body),
      headers: {
        "content-type": "application/json",
      },
    },
  );
}

function routeContext() {
  return {
    params: Promise.resolve({
      projectId: "project-1",
      taskId: "task-1",
    }),
  };
}

function addHighRiskWritingStylePatch() {
  project.writingStyles.push({
    id: "style-1",
    name: "Noir",
    summary: "",
    tags: [],
    pointOfView: "",
    tense: "",
    narrativeDistance: "",
    sentenceRhythm: "",
    diction: "",
    languageDensity: "",
    imageryStyle: "",
    dialogueStyle: "",
    pacing: "",
    emotionalTemperature: "",
    preferredPatterns: [],
    avoidances: [],
    sampleExcerpt: "",
    sampleExcerpts: [],
    promptDirectives: "Keep it sharp.",
    createdAt: "2026-07-06T00:00:00.000Z",
    modifiedAt: "2026-07-06T00:00:00.000Z",
  });
  project.activeWritingStyleId = "style-1";
  project.novelAgentTasks.push({
    id: "task-1",
    type: "review-draft",
    prompt: "Review this.",
    contextManifest: [],
    createdAt: "2026-07-06T00:00:00.000Z",
  });
  project.artifactPatchHistory.push({
    id: "patch-high",
    taskId: "task-1",
    optionId: "option-1",
    kind: "writing-style",
    targetId: "style-1",
    risk: "high",
    summary: "Apply a high risk style note.",
    operationsJson: JSON.stringify([
      {
        op: "append-note",
        note: "High-risk style change.",
      },
    ]),
    status: "proposed",
    createdAt: "2026-07-06T00:00:00.000Z",
  });
}

describe("POST novel agent artifact patch application", () => {
  beforeEach(() => {
    project = createEmptyProject({ name: "Route Patch Project" });
    project.id = "project-1";
    addHighRiskWritingStylePatch();
    storage.loadProject.mockResolvedValue(project);
    storage.saveProject.mockResolvedValue(undefined);
    vi.clearAllMocks();
  });

  it("keeps high-risk patches proposed when selected only through patchIds", async () => {
    const response = await POST(
      createRouteRequest({
        patchIds: ["patch-high"],
      }),
      routeContext(),
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.applied).toBe(0);
    expect(payload.proposed).toBe(1);
    expect(payload.patches.find((patch: { id: string }) => patch.id === "patch-high")?.status).toBe(
      "proposed",
    );
    expect(project.writingStyles[0]?.promptDirectives).not.toContain("High-risk style change.");
  });

  it("applies high-risk patches when separately confirmed", async () => {
    const response = await POST(
      createRouteRequest({
        patchIds: ["patch-high"],
        explicitHighRiskPatchIds: ["patch-high"],
      }),
      routeContext(),
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.applied).toBe(1);
    expect(payload.proposed).toBe(0);
    expect(payload.patches.find((patch: { id: string }) => patch.id === "patch-high")?.status).toBe(
      "applied",
    );
    expect(project.writingStyles[0]?.promptDirectives).toContain("High-risk style change.");
  });
});
