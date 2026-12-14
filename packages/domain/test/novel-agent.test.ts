import { describe, expect, it } from "vitest";

import { createEmptyProject } from "../src/factories";
import { projectDataSchema } from "../src/schemas";
import type {
  ArtifactPatchRecord,
  NovelAgentResultRecord,
  NovelAgentTaskRecord,
} from "../src/models/novel-agent";

describe("novel agent domain model", () => {
  it("uses safe mode B defaults for new projects", () => {
    const project = createEmptyProject({ name: "Agent defaults" });

    expect(project.novelAgentSettings).toEqual({
      enabled: true,
      automationMode: "confirm-artifacts",
      autoMaintainProject: false,
      maxContextCharacters: 24000,
      defaultOptionCount: 3,
    });
    expect(project.novelAgentTasks).toEqual([]);
    expect(project.novelAgentResults).toEqual([]);
    expect(project.artifactPatchHistory).toEqual([]);
  });

  it("allows task and result records without optional fields", () => {
    const task = {
      id: "task_1",
      type: "summarize-draft",
      prompt: "Summarize the current draft.",
      contextManifest: ["project-overview"],
      createdAt: "2026-07-06T00:00:00.000Z",
    } satisfies NovelAgentTaskRecord;
    const result = {
      id: "result_1",
      taskId: task.id,
      options: [
        {
          id: "option_1",
          title: "Compact summary",
          summary: "A concise story-state summary.",
          rationale: "The draft needs orientation before revision.",
          risks: [],
          artifactPatchIds: [],
        },
      ],
      createdAt: "2026-07-06T00:00:00.000Z",
    } satisfies NovelAgentResultRecord;

    expect(Object.keys(task).sort()).toEqual([
      "contextManifest",
      "createdAt",
      "id",
      "prompt",
      "type",
    ]);
    expect(result.options[0]).not.toHaveProperty("draftText");
    expect(result).not.toHaveProperty("reviewMarkdown");
    expect(result).not.toHaveProperty("revisionMarkdown");
  });

  it("starts high-risk artifact patches as proposed", () => {
    const patch = {
      id: "patch_1",
      taskId: "task_1",
      kind: "relationship-graph",
      risk: "high",
      summary: "Merge two character relationship edges.",
      operationsJson: JSON.stringify([{ op: "replace", path: "/characters/0/relationships", value: [] }]),
      status: "proposed",
      createdAt: "2026-07-06T00:00:00.000Z",
    } satisfies ArtifactPatchRecord;

    expect(patch.risk).toBe("high");
    expect(patch.status).toBe("proposed");
    expect(patch).not.toHaveProperty("appliedAt");
  });

  it("keeps AI quality reviews when a project is loaded again", () => {
    const project = createEmptyProject({ name: "Persisted quality review" });
    project.novelAgentTasks.push({
      id: "task_quality_1",
      type: "review-draft",
      chapterId: "act_1",
      plotTreeActId: "act_1",
      prompt: "Review the outline.",
      contextManifest: ["project-overview"],
      createdAt: "2026-07-06T00:00:00.000Z",
    });
    project.novelAgentResults.push({
      id: "result_quality_1",
      taskId: "task_quality_1",
      options: [],
      qualityReview: {
        overallSummary: "The outline has a clear causal chain.",
        items: [
          {
            label: "故事脉络与因果承接",
            score: 88,
            criteria: ["事件有起因、行动与结果"],
            evidence: ["建置与冲突段形成清晰承接。"],
            recommendations: ["补充转折的前置线索。"],
          },
        ],
      },
      storyFacts: {
        summary: "读者从印记看出密函有问题。",
        threadUpdates: [],
        readerKnowledgeUpdates: [
          {
            subject: "密函印记的可信度",
            readerState: "suspected",
            characterKnowledge: [],
            evidence: "印记在灯下显出错位。",
            delivery: "evidence",
          },
        ],
      },
      createdAt: "2026-07-06T00:00:00.000Z",
    });

    const restored = projectDataSchema.parse(project);

    expect(restored.novelAgentResults[0]?.qualityReview).toEqual(
      project.novelAgentResults[0]?.qualityReview,
    );
    expect(restored.novelAgentTasks[0]?.plotTreeActId).toBe("act_1");
    expect(restored.novelAgentResults[0]?.storyFacts?.readerKnowledgeUpdates).toEqual(
      project.novelAgentResults[0]?.storyFacts?.readerKnowledgeUpdates,
    );
  });
});
