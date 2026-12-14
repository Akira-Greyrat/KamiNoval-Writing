import { createEmptyProject, projectDataSchema, type ProjectData } from "@kaminoval/domain";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";

import {
  allocateUniquePath,
  buildProjectExportEntries,
  createArchiveFilename,
  createEntityMarkdownFilename,
  exportProjectZip,
  orderProjectScenes,
  safeArchiveSegment,
} from "../src";

function createExportProjectFixture(): ProjectData {
  const project = createEmptyProject({ name: "Export Test", genre: "fantasy" });
  project.description = "A ward keeper returns to a divided shrine.";
  project.status = "outlining";
  project.snowflake.currentStage = 2;
  project.snowflake.stage1OneSentence = "An exile must restore a failing shrine.";
  project.snowflake.stage2OneParagraph = "She returns, confronts an old rival, and discovers a deeper breach.";
  project.characters = [
    {
      id: "character-akari-one",
      name: "Akari",
      imagePath: "",
      appearance: "Travel-stained ceremonial robes.",
      personality: "Guarded but decisive.",
      backstory: "Exiled after the previous ward failure.",
      motivation: "Restore the ward network.",
      tags: [],
      behaviorPatterns: ["Protects civilians before explaining the danger."],
      flavorTags: [{ name: "restrained", intensity: 0.4, description: "Speaks indirectly." }],
      capabilities: [{
        name: "Ward sight",
        level: 3,
        description: "Reads damaged seals.",
        unlocks: ["Trace breach"],
      }],
      periods: [{
        name: "Return from exile",
        triggerCondition: "Enters the shrine grounds",
        triggerAuto: true,
        personalityShift: "Becomes openly commanding.",
        skillChanges: [{ target: "Ward sight", newLevel: 4, newTags: ["unstable"] }],
        keyEvents: ["The outer ward collapses."],
        promptModifier: "Use clipped, formal speech.",
      }],
      relationships: [{
        targetId: "character-akari-two",
        type: "rival",
        intensity: 0.2,
        history: ["Competed during training."],
      }],
    },
    {
      id: "character-akari-two",
      name: "Akari",
      imagePath: "",
      appearance: "Formal guard armor.",
      personality: "Direct and suspicious.",
      backstory: "Stayed at the shrine after the exile.",
      motivation: "Protect the inner shrine.",
      tags: [],
      behaviorPatterns: ["Challenges unfamiliar claims before cooperating."],
      flavorTags: [],
      capabilities: [],
      periods: [],
      relationships: [],
    },
  ];
  project.locations = [{
    id: "location-shrine-gate",
    imagePath: "",
    name: "神社 大门",
    description: "The outer ritual gate.",
    atmosphere: "Tense and rain-soaked.",
    visualTags: ["cracked wards", "red lanterns"],
    connectedTo: ["location-missing"],
  }];

  const baseScene = {
    locationId: "location-shrine-gate",
    characters: [],
    context: "",
    conflict: "",
    dialogueMode: "guided" as const,
    dialogueScript: "",
    granularity: "scene" as const,
    dialogueHistory: [],
    draftCandidates: [],
    connections: [],
  };
  project.scenes = [
    { ...baseScene, id: "scene-a", title: "Arrival" },
    {
      ...baseScene,
      id: "scene-b",
      title: "Gate / Confrontation",
      characters: [{
        characterId: "character-akari-one",
        activePeriod: "Return from exile",
        emotionalState: "Guarded",
        goals: ["Enter the shrine"],
        constraints: ["Cannot reveal the hidden seal"],
      }],
      context: "Akari reaches the damaged gate.",
      conflict: "The guard refuses her entry.",
      enrichment: {
        goal: "Gain entry.",
        obstacle: "The guard distrusts her.",
        turn: "Another ward fails.",
        outcome: "She receives temporary access.",
      },
      dialoguePlan: {
        objective: "Redirect suspicion toward the crisis.",
        pacing: "Brief challenge followed by reluctant agreement.",
        nodes: [{
          id: "dialogue-node-1",
          characterId: "character-akari-one",
          intent: "Establish urgency.",
          subtext: "She fears another rejection.",
          emotionalShift: "Defensive to commanding.",
          information: "The inner ward will fail next.",
          exampleLine: "Argue with me after the shrine survives.",
        }],
        notes: ["Keep the exchange concise."],
      },
      dialogueScript: "Akari: Open the gate.",
      draftCandidates: [{
        id: "dialogue_candidate_secret",
        sourceSkillId: "novel-stage-9-dialogue-planning",
        provider: "anthropic",
        model: "test-model",
        lines: [],
        notes: ["Candidate-only note."],
        createdAt: "2026-06-24T00:00:00.000Z",
      }],
    },
    { ...baseScene, id: "scene-c", title: "Aftermath" },
  ];
  project.narrative.sceneOrder = ["scene-b", "missing", "scene-b", "scene-a"];
  return project;
}

describe("project export paths", () => {
  it.each([
    ["  神社 大门  ", "fallback", "神社-大门"],
    ["A/B:C*D?", "fallback", "A-B-C-D"],
    ["CON", "fallback", "_CON"],
    ["...", "fallback", "fallback"],
    ["", "scene-1234", "scene-1234"],
  ])("normalizes %s into an archive-safe segment", (input, fallback, expected) => {
    expect(safeArchiveSegment(input, fallback)).toBe(expected);
  });

  it("uses a readable project archive filename", () => {
    expect(createArchiveFilename("Ward Keepers", "project_1234"))
      .toBe("Ward-Keepers-project.zip");
  });

  it("includes an id suffix in entity filenames", () => {
    expect(createEntityMarkdownFilename("Akari", "character_abcdefgh"))
      .toBe("Akari--abcdefgh.md");
  });

  it("allocates deterministic suffixes when preferred paths collide", () => {
    const used = new Set<string>();
    expect(allocateUniquePath("characters/Akari--same.md", used))
      .toBe("characters/Akari--same.md");
    expect(allocateUniquePath("characters/Akari--same.md", used))
      .toBe("characters/Akari--same--2.md");
    expect(allocateUniquePath("characters/Akari--same.md", used))
      .toBe("characters/Akari--same--3.md");
  });
});

describe("project scene ordering", () => {
  it("uses narrative order once, ignores unknown ids, then appends remaining scenes", () => {
    const scenes = [
      { id: "scene_a", title: "A" },
      { id: "scene_b", title: "B" },
      { id: "scene_c", title: "C" },
    ];

    expect(orderProjectScenes(scenes, ["scene_b", "missing", "scene_b", "scene_a"]))
      .toEqual([scenes[1], scenes[0], scenes[2]]);
  });
});

describe("project export entries", () => {
  it("creates overview, JSON, and separate entity Markdown files", () => {
    const entries = buildProjectExportEntries(createExportProjectFixture());
    const paths = entries.map((entry) => entry.path);

    expect(paths).toContain("README.md");
    expect(paths).toContain("project.json");
    expect(paths.filter((path) => path.startsWith("characters/") && path.endsWith(".md")))
      .toHaveLength(2);
    expect(paths.filter((path) => path.startsWith("locations/") && path.endsWith(".md")))
      .toHaveLength(1);
    expect(paths.filter((path) => path.startsWith("scenes/") && path.endsWith(".md")))
      .toHaveLength(3);
  });

  it("orders scenes from narrative order and appends unlisted scenes", () => {
    const scenePaths = buildProjectExportEntries(createExportProjectFixture())
      .map((entry) => entry.path)
      .filter((path) => /^scenes\/\d{3}-/u.test(path));
    expect(scenePaths[0]).toContain("scene-b");
    expect(scenePaths[1]).toContain("scene-a");
    expect(scenePaths[2]).toContain("scene-c");
  });

  it("renders complete readable content and final relative links", () => {
    const entries = buildProjectExportEntries(createExportProjectFixture());
    const readme = entries.find((entry) => entry.path === "README.md")?.content;
    const character = entries.find((entry) => entry.path.includes("kari-one"))?.content;
    const location = entries.find((entry) => entry.path.includes("ine-gate"))?.content;

    expect(readme).toContain("Stage 1");
    expect(readme).toContain("characters/Akari--kari-one.md");
    expect(readme).toContain("locations/%E7%A5%9E%E7%A4%BE-%E5%A4%A7%E9%97%A8--ine-gate.md");
    expect(character).toContain("Ward sight");
    expect(character).toContain("Return from exile");
    expect(character).toContain("Akari");
    expect(location).toContain("location-missing");
  });

  it("renders adopted scene planning but omits candidate history from all Markdown", () => {
    const markdown = buildProjectExportEntries(createExportProjectFixture())
      .filter((entry) => entry.path.endsWith(".md"))
      .map((entry) => entry.content)
      .join("\n");
    expect(markdown).toContain("## Dialogue plan");
    expect(markdown).toContain("Example line");
    expect(markdown).toContain("## Dialogue script");
    expect(markdown).not.toContain("dialogue_candidate_secret");
    expect(markdown).not.toContain("Candidate-only note.");
    expect(markdown).not.toContain("test-model");
  });

  it("writes project JSON that round-trips through the domain schema", () => {
    const project = createExportProjectFixture();
    const json = buildProjectExportEntries(project)
      .find((entry) => entry.path === "project.json")?.content;
    expect(projectDataSchema.parse(JSON.parse(json ?? ""))).toEqual(project);
    expect(json?.endsWith("\n")).toBe(true);
  });
});

describe("project ZIP artifact", () => {
  it("encodes every manifest entry as UTF-8 ZIP content", () => {
    const project = createExportProjectFixture();
    const artifact = exportProjectZip(project);
    const files = unzipSync(artifact.bytes);

    expect(artifact.filename).toBe("Export-Test-project.zip");
    expect(Object.keys(files)).toEqual(expect.arrayContaining([
      "README.md",
      "project.json",
      "characters/",
      "locations/",
      "scenes/",
    ]));
    expect(strFromU8(files["README.md"]!)).toContain(`# ${project.name}`);
    expect(projectDataSchema.parse(JSON.parse(strFromU8(files["project.json"]!))))
      .toEqual(project);
  });

  it("rejects a schema-invalid project instead of producing bytes", () => {
    const project = createExportProjectFixture();
    expect(() => exportProjectZip({ ...project, status: "invalid" } as never)).toThrow();
  });

  it("exports an empty project with explicit entity directories", () => {
    const empty = createEmptyProject({ name: "Empty" });
    const files = unzipSync(exportProjectZip(empty).bytes);
    expect(Object.keys(files)).toEqual(expect.arrayContaining([
      "characters/",
      "locations/",
      "scenes/",
    ]));
  });
});
