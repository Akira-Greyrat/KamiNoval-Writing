import { describe, expect, it } from "vitest";

import {
  WEB_ACCESS_SKILL_ID,
  createEmptyProject,
  createEmptyWorkspace,
} from "../src/factories";
import type { Scene } from "../src/models";
import { normalizeProjectStructure } from "../src/project-structure";
import { projectDataSchema, workspaceConfigSchema } from "../src/schemas";

function createSceneFixture(): Scene {
  return {
    id: "scene_1",
    title: "Ward breach",
    locationId: "",
    characters: [
      {
        characterId: "character_akari",
        activePeriod: "Exile return",
        emotionalState: "Guarded",
        goals: ["Restore the ward"],
        constraints: ["Cannot reveal the seal"],
      },
    ],
    context: "Akari returns to the damaged shrine gate.",
    conflict: "The captain wants an explanation before allowing her inside.",
    dialogueMode: "guided",
    dialogueScript: "",
    granularity: "scene",
    dialogueHistory: [],
    draftCandidates: [],
    connections: [],
  };
}

describe("domain factories", () => {
  it("creates a valid empty project", () => {
    const project = createEmptyProject({
      name: "Test Project",
      genre: "fantasy",
    });

    expect(project.name).toBe("Test Project");
    expect(project.genre).toBe("fantasy");
    expect(project.status).toBe("idea");
    expect(project.snowflake.currentStage).toBe(1);
    expect(project.snowflake.stage3CharacterSummaries).toEqual([]);
    expect(project.snowflake.stage4ExpandedParagraphs).toEqual([]);
    expect(project.snowflake.stage5CharacterDetails).toEqual([]);
    expect(project.snowflake.stage6SynopsisSections).toEqual([]);
    expect(project.snowflake.stage7SceneList).toEqual([]);
    expect(project.narrative.outlineParagraphs).toEqual([]);
    expect(project.narrative.synopsisSections).toEqual([]);
    expect(project.chapters).toEqual([]);
    expect(normalizeProjectStructure(project).chapters).toEqual([]);
    expect(project.characters).toEqual([]);
    expect(project.novelAgentSettings).toMatchObject({
      enabled: true,
      automationMode: "confirm-artifacts",
      autoMaintainProject: false,
      maxContextCharacters: 24000,
      defaultOptionCount: 3,
    });
    expect(project.novelAgentTasks).toEqual([]);
    expect(project.novelAgentResults).toEqual([]);
    expect(project.artifactPatchHistory).toEqual([]);
    expect(project.chapterGenerationRecords).toEqual([]);
    expect(() => projectDataSchema.parse(project)).not.toThrow();
  });

  it("backfills empty split collections for legacy project manifests", () => {
    const project = createEmptyProject({ name: "Legacy split project" });
    const legacyManifest = { ...project } as Partial<typeof project>;

    delete legacyManifest.characters;
    delete legacyManifest.locations;
    delete legacyManifest.scenes;
    delete legacyManifest.chapterGenerationRecords;

    const parsed = projectDataSchema.parse(legacyManifest);

    expect(parsed.characters).toEqual([]);
    expect(parsed.locations).toEqual([]);
    expect(parsed.scenes).toEqual([]);
    expect(parsed.chapterGenerationRecords).toEqual([]);
  });

  it("repairs recommendation results with more than eight long-line changes", () => {
    const project = createEmptyProject({ name: "Legacy recommendations" });
    project.novelAgentResults.push({
      id: "result_legacy",
      taskId: "task_legacy",
      createdAt: "2026-09-02T00:00:00.000Z",
      options: [
        {
          id: "option_legacy",
          title: "Continue",
          summary: "Continue the act.",
          rationale: "Preserve momentum.",
          risks: [],
          artifactPatchIds: [],
          longLineChanges: Array.from({ length: 9 }, (_, index) => ({
            kind: "suspense" as const,
            title: `Thread ${index + 1}`,
            change: `Advance thread ${index + 1}.`,
            threadIds: [],
          })),
        },
      ],
    });

    const normalized = normalizeProjectStructure(project);

    expect(
      normalized.novelAgentResults[0]?.options[0]?.longLineChanges,
    ).toHaveLength(8);
    expect(() => projectDataSchema.parse(normalized)).not.toThrow();
  });

  it("creates a valid empty workspace", () => {
    const workspace = createEmptyWorkspace();

    expect(workspace.providerConfigs).toEqual([]);
    expect(workspace.userKeyConfigs).toEqual([]);
    expect(workspace.skillDefinitions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: WEB_ACCESS_SKILL_ID,
          promptTemplateId: "builtin:web-access:v1",
        }),
      ]),
    );
    expect(() => workspaceConfigSchema.parse(workspace)).not.toThrow();
  });

  it("backfills worldbuilding for legacy project payloads", () => {
    const project = createEmptyProject({ name: "Legacy Project" });
    const legacyPayload = { ...project };

    delete (legacyPayload as Partial<typeof project>).worldbuilding;

    const parsed = projectDataSchema.parse(legacyPayload);

    expect(parsed.worldbuilding).toMatchObject({
      overview: "",
      rules: "",
      history: "",
      factions: [],
      conflicts: "",
      timeline: [],
      glossary: [],
      openQuestions: [],
    });
    expect(parsed.worldbuilding.modifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/u);
  });

  it("accepts scenes with optional enrichment in project schema", () => {
    const project = createEmptyProject({
      name: "Test Project",
      genre: "fantasy",
    });

    project.scenes.push({
      id: "scene-1",
      title: "Opening scene",
      locationId: "",
      characters: [],
      context: "The hero arrives in a ruined town.",
      conflict: "No one will explain what happened.",
      enrichment: {
        goal: "Find someone willing to talk",
        obstacle: "The townspeople distrust outsiders",
        turn: "A child secretly points toward the old shrine",
        outcome: "The hero gets a lead but attracts attention",
      },
      dialogueMode: "free",
      dialogueScript: "",
      granularity: "scene",
      dialogueHistory: [],
      draftCandidates: [],
      connections: [],
    });

    expect(() => projectDataSchema.parse(project)).not.toThrow();
  });

  it("accepts a structured current dialogue plan and candidate", () => {
    const project = createEmptyProject({ name: "Dialogue planning" });
    const scene = createSceneFixture();

    scene.dialoguePlan = {
      objective: "Force Akari to admit why she returned.",
      pacing: "Deflection, pressure, then a clipped admission.",
      nodes: [
        {
          id: "dialogue_node_1",
          characterId: "character_akari",
          intent: "Hide her fear behind ritual authority.",
          subtext: "She doubts she still belongs here.",
          emotionalShift: "Controlled to defensive.",
          information: "The western ward failed before dawn.",
          exampleLine: "The ward did not ask whether I was welcome.",
        },
      ],
      notes: ["Keep the admission indirect."],
    };
    scene.draftCandidates.push({
      id: "candidate_1",
      sourceSkillId: "novel-stage-9-dialogue-planning",
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      lines: [],
      notes: ["Keep the admission indirect."],
      plan: scene.dialoguePlan,
      createdAt: "2026-06-24T00:00:00.000Z",
    });
    project.scenes.push(scene);

    const parsed = projectDataSchema.parse(project);

    expect(parsed.scenes[0]?.dialoguePlan).toEqual(scene.dialoguePlan);
    expect(parsed.scenes[0]?.draftCandidates[0]?.plan).toEqual(
      scene.dialoguePlan,
    );
  });

  it("keeps line-only dialogue candidates valid", () => {
    const project = createEmptyProject({ name: "Legacy dialogue" });
    const scene = createSceneFixture();
    scene.draftCandidates.push({
      id: "candidate_legacy",
      sourceSkillId: "legacy-dialogue",
      provider: "anthropic",
      model: "legacy-model",
      lines: [
        {
          characterId: "character_akari",
          content: "The gate is already open.",
          emotion: "urgent",
        },
      ],
      notes: [],
      createdAt: "2026-06-24T00:00:00.000Z",
    });
    project.scenes.push(scene);

    expect(() => projectDataSchema.parse(project)).not.toThrow();
  });
});
