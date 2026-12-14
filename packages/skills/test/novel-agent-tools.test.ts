import { describe, expect, it } from "vitest";

import { createEmptyProject, createEmptyWritingStyle } from "@kaminoval/domain";

import {
  serializeActiveWritingStyle,
  serializeAssistantMemory,
  serializeCharacterCanonPolicy,
  serializeCharacterDossiers,
  serializeChapterCanvas,
  serializeProjectOverview,
  serializePlotTreeContext,
  serializeRelationshipGraph,
  serializeStorySystemMemory,
  serializeTimelineContext,
  serializeWorldbuilding,
} from "../src";

function createProjectFixture() {
  const project = createEmptyProject({
    name: "Mist Archive",
    description: "A sealed city keeps forgetting its dead.",
    genre: "fantasy mystery",
  });
  project.snowflake.stage1OneSentence =
    "A shrine archivist hunts a stolen memory bell.";
  project.snowflake.stage2OneParagraph =
    "The bell is missing, and each witness remembers a different culprit.";
  project.chapters = [
    {
      id: "chapter_1",
      title: "The Bell Goes Silent",
      summary: "Akari discovers the archive seal has failed.",
      sceneIds: ["scene_1"],
    },
  ];
  project.characters = [
    {
      id: "character_akari",
      name: "Akari",
      appearance: "Silver travel cloak",
      personality: "Controlled and suspicious",
      backstory: "Exiled from the archive guard",
      motivation: "Restore her family name",
      flavorTags: [
        {
          name: "ward-sense",
          intensity: 4,
          description: "Feels damaged seals",
        },
      ],
      capabilities: [
        {
          name: "Sealcraft",
          level: 3,
          description: "Mends wards",
          unlocks: [],
        },
      ],
      periods: [],
      relationships: [
        {
          targetId: "character_ren",
          type: "rival",
          intensity: 5,
          history: ["Ren reported Akari's exile."],
        },
      ],
    },
    {
      id: "character_ren",
      name: "Ren",
      appearance: "",
      personality: "Smiling, evasive",
      backstory: "",
      motivation: "Keep the archive council stable",
      flavorTags: [],
      capabilities: [],
      periods: [],
      relationships: [],
    },
  ];
  project.locations = [
    {
      id: "location_gate",
      name: "North Gate",
      description: "A lacquered gate below broken bells.",
      atmosphere: "Cold mist and iron chimes",
      visualTags: ["mist", "bells"],
      connectedTo: [],
    },
  ];
  project.scenes = [
    {
      id: "scene_1",
      title: "Broken Bell",
      chapterId: "chapter_1",
      locationId: "location_gate",
      characters: [
        {
          characterId: "character_akari",
          activePeriod: "Return",
          emotionalState: "Guarded",
          goals: ["Inspect the bell"],
          constraints: ["Cannot accuse Ren"],
        },
      ],
      context: "Akari returns as the bells go quiet.",
      conflict: "Ren blocks her entry.",
      dialogueMode: "guided",
      dialogueScript: "",
      granularity: "scene",
      dialogueHistory: [],
      draftCandidates: [],
      connections: [
        {
          targetSceneId: "scene_2",
          type: "branch",
          condition: "Trust Ren",
          label: "Alliance",
        },
      ],
    },
  ];
  project.workspaceItems = [
    {
      id: "note_1",
      kind: "note",
      title: "Bell rule",
      body: "A bell can only erase a name once.",
      createdAt: "2026-07-06T00:00:00.000Z",
      modifiedAt: "2026-07-06T00:00:00.000Z",
    },
  ];
  project.assistantSessions = [
    {
      id: "session_1",
      scope: "scene",
      sceneId: "scene_1",
      messages: [
        {
          id: "message_1",
          role: "user",
          content: "Keep Ren ambiguous.",
          createdAt: "2026-07-06T00:00:00.000Z",
        },
      ],
      createdAt: "2026-07-06T00:00:00.000Z",
      updatedAt: "2026-07-06T00:00:00.000Z",
    },
  ];
  const style = createEmptyWritingStyle({
    name: "Cold Bells",
    summary: "restrained, sensory, tense",
  });
  style.sampleExcerpt = "The bell did not ring. It remembered.";
  project.writingStyles = [style];
  project.activeWritingStyleId = style.id;
  return { project, scene: project.scenes[0] };
}

describe("novel agent context serializers", () => {
  it("serializes project overview, style, and scene character dossiers", () => {
    const { project, scene } = createProjectFixture();

    expect(serializeProjectOverview(project)).toMatchObject({
      id: "project-overview",
      title: "Project Overview",
      priority: 100,
    });
    expect(serializeProjectOverview(project).content).toContain("Mist Archive");
    expect(serializeActiveWritingStyle(project).content).toContain(
      "Cold Bells",
    );
    expect(serializeCharacterDossiers(project, scene).content).toContain(
      "Akari",
    );
    expect(serializeCharacterDossiers(project, scene).content).not.toContain(
      "Ren\n",
    );
  });

  it("serializes graph, worldbuilding, timeline, canvas, and assistant memory", () => {
    const { project } = createProjectFixture();

    expect(serializeRelationshipGraph(project).content).toContain(
      "Akari -> Ren",
    );
    expect(serializeWorldbuilding(project).content).toContain("North Gate");
    expect(serializeTimelineContext(project).content).toContain("Broken Bell");
    expect(serializeChapterCanvas(project).content).toContain(
      "The Bell Goes Silent",
    );
    expect(serializeAssistantMemory(project, "scene_1").content).toContain(
      "Keep Ren ambiguous",
    );
  });

  it("uses a concealed character's alias in narrative policy and relationship context", () => {
    const { project, scene } = createProjectFixture();
    const ren = project.characters.find((character) => character.id === "character_ren")!;
    ren.name = "Ren Arclight";
    ren.narrativeAlias = "the smiling archivist";
    ren.identityStatus = "concealed";
    scene.characters.push({
      characterId: ren.id,
      activePeriod: "",
      emotionalState: "",
      goals: [],
      constraints: [],
    });

    const canon = serializeCharacterCanonPolicy(project).content;
    const dossiers = serializeCharacterDossiers(project, scene).content;
    const graph = serializeRelationshipGraph(project).content;

    expect(canon).toContain("the smiling archivist");
    expect(canon).not.toContain("Allowed character names: Akari、Ren Arclight");
    expect(dossiers).toContain("Use only the alias “the smiling archivist”");
    expect(graph).toContain("Akari -> the smiling archivist");
  });

  it("serializes the story contract, act history, and unresolved required threads", () => {
    const { project } = createProjectFixture();
    project.narrativeThreads = [
      {
        id: "thread_bell",
        title: "失窃的记忆铃",
        kind: "clue",
        statement: "找回被盗走的铃铛。",
        status: "active",
        evidence: ["钟声停止"],
        updatedAt: "2026-07-06T00:00:00.000Z",
      },
    ];
    project.plotTree.storyContract = {
      lengthMode: "target-range",
      targetChapterMin: 12,
      targetChapterMax: 16,
      endingMode: "closed",
      mainOutcome: "找回铃铛并揭露窃贼。",
      protagonistDestination: "阿卡里恢复守档人身份。",
      mustResolveThreadIds: ["thread_bell"],
      sequelThreadIds: [],
      endingStatus: "active",
    };
    project.plotTree.acts = [
      {
        id: "act_1",
        volumeId: "volume_1",
        title: "钟声沉默",
        summary: "阿卡里发现封印失效。",
        chapterStart: 1,
        chapterEnd: 4,
        beats: [
          { id: "beat_1", label: "触发", content: "钟声停止。" },
          { id: "beat_2", label: "冲突", content: "仁阻拦调查。" },
          { id: "beat_3", label: "收束", content: "铃铛被盗。" },
        ],
        storyPhase: "opening",
        longLineChanges: [
          {
            kind: "suspense",
            title: "失窃的记忆铃",
            change: "确认铃铛失窃。",
            threadIds: ["thread_bell"],
          },
        ],
        outlineConfirmed: true,
        createdAt: "2026-07-06T00:00:00.000Z",
        updatedAt: "2026-07-06T00:00:00.000Z",
      },
    ];

    const context = serializePlotTreeContext(project, "act_1").content;

    expect(context).toContain("12-16 chapters");
    expect(context).toContain("失窃的记忆铃 (thread_bell, active)");
    expect(context).toContain("threads: thread_bell");
  });

  it("serializes only accepted story memory for later generation", () => {
    const { project } = createProjectFixture();
    project.storySystem.memory.push({
      id: "memory_1",
      commitId: "commit_1",
      chapterId: "chapter_1",
      content: "钟塔钥匙已由阿卡里取得。",
      threadIds: ["thread_bell"],
      createdAt: "2026-07-06T00:00:00.000Z",
    });

    expect(
      serializeStorySystemMemory(project, ["thread_bell"]).content,
    ).toContain("钟塔钥匙已由阿卡里取得。");
    expect(
      serializeStorySystemMemory(project, ["thread_other"]).content,
    ).not.toContain("钟塔钥匙已由阿卡里取得。");
  });
});
