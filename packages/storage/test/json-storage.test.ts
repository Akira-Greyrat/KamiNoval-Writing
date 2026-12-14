import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { createEmptyProject, createEmptyWorkspace, createEmptyWritingStyle } from "@kaminoval/domain";

import { JsonFileStorage } from "../src/local/json-storage";
import { writeJsonFileIfChanged } from "../src/local/filesystem";

describe("JsonFileStorage", () => {
  it("skips atomic rewrites for unchanged JSON artifacts", async () => {
    const baseDir = await mkdtemp(path.join(tmpdir(), "kaminoval-storage-"));
    const filePath = path.join(baseDir, "unchanged.json");

    try {
      await expect(writeJsonFileIfChanged(filePath, { title: "same" })).resolves.toBe(true);
      await expect(writeJsonFileIfChanged(filePath, { title: "same" })).resolves.toBe(false);
      await expect(writeJsonFileIfChanged(filePath, { title: "changed" })).resolves.toBe(true);
      await expect(readFile(filePath, "utf8")).resolves.toContain("changed");
    } finally {
      await rm(baseDir, { recursive: true, force: true });
    }
  });

  it("round-trips project and workspace data", async () => {
    const baseDir = await mkdtemp(path.join(tmpdir(), "kaminoval-storage-"));

    try {
      const storage = new JsonFileStorage({ baseDir });
      const project = createEmptyProject({
        name: "Storage Test Project",
        description: "Round trip",
        genre: "mystery",
      });
      const workspace = createEmptyWorkspace({
        directoryPath: "D:\\Writing\\novelTest",
      });
      project.workspaceId = workspace.id;
      project.theme = {
        ...project.theme,
        mode: "dark",
        primary: "#111827",
        accent: "#e5e7eb",
        canvasBackground: "#07101a",
        grainOpacity: 0.12,
      };
      project.onboarding.completed.map = true;
      project.onboarding.dismissedAt.timeline = "2026-07-28T03:00:00.000Z";
      project.snowflake.stage3CharacterSummaries.push({
        id: "stage3_1",
        name: "Akari",
        role: "Protagonist",
        motivation: "Protect the last shrine ward.",
        conflict: "She doubts she deserves the god's trust.",
        summary:
          "A failed acolyte forced to shoulder divine responsibility before the city collapses.",
      });
      project.snowflake.stage4ExpandedParagraphs.push({
        id: "stage4_1",
        title: "The city begins to fail",
        content:
          "Akari returns to the capital just as the outer wards collapse, forcing her into a role she no longer believes she can carry.",
        coreConflict:
          "She must act like a chosen guardian while privately believing she is the wrong person for the task.",
        outcome:
          "Akari accepts the first step of the burden and draws dangerous attention from the court.",
      });
      project.narrative.outlineParagraphs.push({
        id: "stage4_1",
        title: "The city begins to fail",
        content:
          "Akari returns to the capital just as the outer wards collapse, forcing her into a role she no longer believes she can carry.",
        coreConflict:
          "She must act like a chosen guardian while privately believing she is the wrong person for the task.",
        outcome:
          "Akari accepts the first step of the burden and draws dangerous attention from the court.",
      });
      project.snowflake.stage5CharacterDetails.push({
        id: "stage5_1",
        sourceStage3SummaryId: "stage3_1",
        linkedCharacterId: "character_1",
        name: "Akari",
        role: "Protagonist",
        motivation: "Protect the last shrine ward.",
        conflict: "She doubts she deserves the god's trust.",
        backstory:
          "Once a promising acolyte, Akari left the capital in disgrace and has spent years avoiding the gods she failed.",
        arc:
          "She grows from self-exile and shame into a guardian willing to accept visible responsibility.",
      });
      project.snowflake.stage6SynopsisSections.push({
        id: "stage6_1",
        sourceStage4ParagraphId: "stage4_1",
        title: "Akari answers the collapse",
        summary:
          "Akari is forced back into the capital's spiritual crisis and can no longer avoid the burden she once rejected.",
        beats: [
          "Akari witnesses the wards failing faster than the court can contain the panic.",
          "She is publicly identified as the only surviving acolyte with a viable claim to the shrine's authority.",
          "Choosing to intervene paints a target on her back but gives the city one last hope.",
        ],
        characterIds: ["character_1"],
        outcome:
          "Akari steps into the guardian role and becomes a political and spiritual focal point.",
      });
      project.narrative.synopsisSections.push({
        id: "synopsis_1",
        sourceStage4ParagraphId: "stage4_1",
        title: "Akari answers the collapse",
        summary:
          "Akari is forced back into the capital's spiritual crisis and can no longer avoid the burden she once rejected.",
        beats: [
          "Akari witnesses the wards failing faster than the court can contain the panic.",
          "She is publicly identified as the only surviving acolyte with a viable claim to the shrine's authority.",
          "Choosing to intervene paints a target on her back but gives the city one last hope.",
        ],
        characterIds: ["character_1"],
        outcome:
          "Akari steps into the guardian role and becomes a political and spiritual focal point.",
      });
      project.snowflake.stage7SceneList.push({
        id: "scene_1",
        sourceStage6SectionId: "stage6_1",
        title: "Akari sees the wards fail",
        summary:
          "Akari returns in time to witness the capital's spiritual defenses collapsing in front of a terrified crowd.",
        characterIds: ["character_1"],
        conflict:
          "She wants to stay invisible, but the public failure of the wards forces her back into the center of the crisis.",
        outcome:
          "Akari is recognized as someone who can intervene and loses the option of remaining uninvolved.",
      });
      project.chapters.push({
        id: "chapter_stage6_1",
        title: "Akari answers the collapse",
        summary:
          "Akari is forced back into the capital's spiritual crisis and can no longer avoid the burden she once rejected.",
        sourceStage6SectionId: "stage6_1",
        sceneIds: ["scene_1"],
      });
      project.characters.push({
        id: "character_1",
        name: "Akari",
        imagePath: "",
        appearance: "A failed acolyte with a cracked shrine charm.",
        personality: "Guarded, dutiful, ashamed",
        backstory:
          "Once a promising acolyte, Akari left the capital in disgrace and has spent years avoiding the gods she failed.",
        motivation: "Protect the last shrine ward.",
        flavorTags: [],
        capabilities: [],
        periods: [],
        relationships: [],
      });
      project.locations.push({
        id: "location_1",
        name: "Capital Shrine",
        imagePath: "",
        description: "The last stable shrine ward in the capital.",
        atmosphere: "Cracked bells, incense smoke, failing light",
        visualTags: ["shrine", "ward", "collapse"],
        connectedTo: [],
      });
      project.scenes.push({
        id: "scene_1",
        title: "Akari sees the wards fail",
        chapterId: "chapter_stage6_1",
        locationId: "location_1",
        characters: [],
        context:
          "Akari returns in time to witness the capital's spiritual defenses collapsing in front of a terrified crowd.",
        conflict:
          "She wants to stay invisible, but the public failure of the wards forces her back into the center of the crisis.",
        dialogueMode: "free",
        dialogueScript:
          "Akari grips the cracked charm and steps into the broken ward light.",
        granularity: "scene",
        dialogueHistory: [],
        draftCandidates: [],
        connections: [],
      });
      project.workspaceItems.push(
        {
          id: "note_1",
          kind: "note",
          title: "First note",
          body: "A loose line that may become a motif.",
          sourceType: "project",
          sourceId: project.id,
          createdAt: "2026-01-01T00:00:00.000Z",
          modifiedAt: "2026-01-01T00:00:00.000Z",
        },
        {
          id: "research_1",
          kind: "research",
          title: "Shrine research",
          body: "Reference notes for ward mechanics.",
          sourceType: "project",
          sourceId: project.id,
          createdAt: "2026-01-02T00:00:00.000Z",
          modifiedAt: "2026-01-02T00:00:00.000Z",
        },
        {
          id: "trash_1",
          kind: "trash",
          archivedFromKind: "note",
          title: "Archived fragment",
          body: "A discarded but recoverable fragment.",
          sourceType: "project",
          sourceId: project.id,
          createdAt: "2026-01-03T00:00:00.000Z",
          modifiedAt: "2026-01-03T00:00:00.000Z",
        },
      );
      const writingStyle = createEmptyWritingStyle({ name: "Rainy Noir" });
      writingStyle.id = "style_1";
      project.writingStyles.push(writingStyle);
      project.plotTree.volumes.push({ id: "volume_1", title: "Volume One", order: 1 });
      project.plotTree.acts.push({
        id: "act_1",
        volumeId: "volume_1",
        title: "The ward breaks",
        summary: "Akari discovers the ward has failed.",
        chapterStart: 1,
        chapterEnd: 1,
        beats: [
          { id: "beat_1", label: "Setup", content: "The ward flickers." },
          { id: "beat_2", label: "Conflict", content: "Akari must intervene." },
          { id: "beat_3", label: "Resolution", content: "The ward is stabilized." },
        ],
        longLineChanges: [],
        outlineConfirmed: true,
        createdAt: "2026-01-03T00:00:00.000Z",
        updatedAt: "2026-01-03T00:00:00.000Z",
      });
      project.narrativeThreads.push({
        id: "thread_1",
        title: "The broken ward",
        kind: "rule",
        statement: "The ward only opens for a marked charm.",
        status: "active",
        evidence: ["Akari's charm cracks."],
        updatedAt: "2026-01-03T00:00:00.000Z",
      });

      workspace.providerConfigs.push({
        id: "provider_1",
        provider: "openai",
        label: "OpenAI Main",
        baseUrl: "https://api.openai.com/v1",
        model: "gpt-4.1",
        apiKeyRef: "secret://openai/main",
        capabilities: ["chat", "json"],
        priority: 1,
        enabled: true,
      });

      workspace.ai.activeProvider = "anthropic";
      workspace.ai.activeModel = "claude-sonnet-4-20250514";
      workspace.ai.providers.anthropic.apiKey = "sk-ant-test";
      workspace.ai.generationDefaults.temperature = 0.7;
      workspace.ai.generationDefaults.maxTokens = 800;

      await storage.saveWorkspaceConfig(workspace);
      await storage.saveProject(project);

      let projectDir = path.join(workspace.directoryPath, "projects", `${project.name}__${project.id}`);
      const manifest = JSON.parse(
        await readFile(path.join(projectDir, "project.json"), "utf8"),
      ) as {
        chapters: unknown[];
        characters: unknown[];
        locations: unknown[];
        scenes: unknown[];
        writingStyles: unknown[];
        workspaceItems: unknown[];
        storageLayout?: {
          version?: number;
          collections?: Record<string, string[]>;
        };
        theme?: {
          mode?: string;
          primary?: string;
        };
        onboarding?: {
          completed?: { map?: boolean };
          dismissedAt?: { timeline?: string };
        };
      };
      const sceneIndex = JSON.parse(
        await readFile(path.join(projectDir, "indexes", "scenes.json"), "utf8"),
      ) as { ids?: string[] };
      const noteIndex = JSON.parse(
        await readFile(path.join(projectDir, "indexes", "notes.json"), "utf8"),
      ) as { ids?: string[] };
      const writingStyleIndex = JSON.parse(
        await readFile(path.join(projectDir, "indexes", "writing-styles.json"), "utf8"),
      ) as { ids?: string[] };
      const splitScene = JSON.parse(
        await readFile(
          path.join(projectDir, "scenes", "Akari sees the wards fail__scene_1.json"),
          "utf8",
        ),
      ) as { dialogueScript?: string };
      const splitChapter = JSON.parse(
        await readFile(
          path.join(projectDir, "chapters", "1_Akari answers the collapse_chapter_stage6_1.json"),
          "utf8",
        ),
      ) as { id?: string };
      const splitNote = JSON.parse(
        await readFile(path.join(projectDir, "notes", "First note__note_1.json"), "utf8"),
      ) as { title?: string };
      const splitResearch = JSON.parse(
        await readFile(
          path.join(projectDir, "research", "Shrine research__research_1.json"),
          "utf8",
        ),
      ) as { title?: string };
      const splitTrash = JSON.parse(
        await readFile(
          path.join(projectDir, "trash", "Archived fragment__trash_1.json"),
          "utf8",
        ),
      ) as { title?: string };
      const splitWritingStyle = JSON.parse(
        await readFile(
          path.join(projectDir, "writing-styles", "Rainy Noir__style_1.json"),
          "utf8",
        ),
      ) as { name?: string };
      const plotTreeIndex = JSON.parse(
        await readFile(path.join(projectDir, "plot-tree", "index.json"), "utf8"),
      ) as { actIds?: string[]; version?: number };
      const splitPlotTreeAct = JSON.parse(
        await readFile(path.join(projectDir, "plot-tree", "1_The ward breaks_act_1.json"), "utf8"),
      ) as { id?: string; summary?: string };
      await expect(
        readFile(path.join(projectDir, "plot-tree", "outline.json"), "utf8"),
      ).rejects.toMatchObject({ code: "ENOENT" });
      const continuityThreads = JSON.parse(
        await readFile(path.join(projectDir, "continuity", "narrative-threads.json"), "utf8"),
      ) as Array<{ id?: string }>;

      const loadedProject = await storage.loadProject(project.id);
      const loadedWorkspace = await storage.loadWorkspaceConfig();
      const listedProjects = await storage.listProjects();

      expect(manifest.chapters).toBeUndefined();
      expect(manifest.characters).toBeUndefined();
      expect(manifest.locations).toBeUndefined();
      expect(manifest.scenes).toBeUndefined();
      expect(manifest.writingStyles).toBeUndefined();
      expect(manifest.workspaceItems).toBeUndefined();
      expect(manifest.storageLayout?.version).toBe(5);
      expect(manifest.storageLayout?.collections).toBeUndefined();
      expect(manifest.theme).toMatchObject({
        mode: "dark",
        primary: "#111827",
      });
      expect(manifest.onboarding).toMatchObject({
        completed: { map: true },
        dismissedAt: { timeline: "2026-07-28T03:00:00.000Z" },
      });
      expect(sceneIndex.ids).toEqual(["scene_1"]);
      expect(noteIndex.ids).toEqual(["note_1"]);
      expect(writingStyleIndex.ids).toEqual(["style_1"]);
      expect(splitScene.dialogueScript).toBe(
        "Akari grips the cracked charm and steps into the broken ward light.",
      );
      expect(splitChapter.id).toBe("chapter_stage6_1");
      expect(splitNote.title).toBe("First note");
      expect(splitResearch.title).toBe("Shrine research");
      expect(splitTrash.title).toBe("Archived fragment");
      expect(splitWritingStyle.name).toBe("Rainy Noir");
      expect(plotTreeIndex.version).toBe(1);
      expect(plotTreeIndex.actIds).toEqual(["act_1"]);
      expect(splitPlotTreeAct).toMatchObject({
        id: "act_1",
        summary: "Akari discovers the ward has failed.",
      });
      expect(continuityThreads[0]?.id).toBe("thread_1");
      expect(loadedProject?.id).toBe(project.id);
      expect(loadedProject?.name).toBe(project.name);
      expect(loadedProject?.theme).toEqual(project.theme);
      expect(loadedProject?.onboarding).toEqual(project.onboarding);
      expect(loadedProject?.chapters[0]?.id).toBe("chapter_stage6_1");
      expect(loadedProject?.characters[0]?.id).toBe("character_1");
      expect(loadedProject?.locations[0]?.id).toBe("location_1");
      expect(loadedProject?.scenes[0]?.id).toBe("scene_1");
      expect(loadedProject?.writingStyles[0]?.name).toBe("Rainy Noir");
      expect(loadedProject?.narrativeThreads[0]?.id).toBe("thread_1");
      expect(loadedProject?.plotTree.version).toBe(1);
      expect(loadedProject?.plotTree.acts.map((act) => act.id)).toEqual(["act_1"]);
      expect(loadedProject?.workspaceItems.map((item) => item.id)).toEqual([
        "note_1",
        "research_1",
        "trash_1",
      ]);
      expect(loadedProject?.snowflake.stage3CharacterSummaries[0]).toEqual({
        id: "stage3_1",
        name: "Akari",
        role: "Protagonist",
        motivation: "Protect the last shrine ward.",
        conflict: "She doubts she deserves the god's trust.",
        summary:
          "A failed acolyte forced to shoulder divine responsibility before the city collapses.",
      });
      expect(loadedProject?.snowflake.stage4ExpandedParagraphs[0]).toEqual({
        id: "stage4_1",
        title: "The city begins to fail",
        content:
          "Akari returns to the capital just as the outer wards collapse, forcing her into a role she no longer believes she can carry.",
        coreConflict:
          "She must act like a chosen guardian while privately believing she is the wrong person for the task.",
        outcome:
          "Akari accepts the first step of the burden and draws dangerous attention from the court.",
      });
      expect(loadedProject?.snowflake.stage5CharacterDetails[0]).toEqual({
        id: "stage5_1",
        sourceStage3SummaryId: "stage3_1",
        linkedCharacterId: "character_1",
        name: "Akari",
        role: "Protagonist",
        motivation: "Protect the last shrine ward.",
        conflict: "She doubts she deserves the god's trust.",
        backstory:
          "Once a promising acolyte, Akari left the capital in disgrace and has spent years avoiding the gods she failed.",
        arc:
          "She grows from self-exile and shame into a guardian willing to accept visible responsibility.",
      });
      expect(loadedProject?.snowflake.stage6SynopsisSections[0]).toEqual({
        id: "stage6_1",
        sourceStage4ParagraphId: "stage4_1",
        title: "Akari answers the collapse",
        summary:
          "Akari is forced back into the capital's spiritual crisis and can no longer avoid the burden she once rejected.",
        beats: [
          "Akari witnesses the wards failing faster than the court can contain the panic.",
          "She is publicly identified as the only surviving acolyte with a viable claim to the shrine's authority.",
          "Choosing to intervene paints a target on her back but gives the city one last hope.",
        ],
        characterIds: ["character_1"],
        outcome:
          "Akari steps into the guardian role and becomes a political and spiritual focal point.",
      });
      expect(loadedProject?.narrative.outlineParagraphs[0]?.id).toBe("stage4_1");
      expect(loadedProject?.narrative.synopsisSections[0]).toEqual({
        id: "synopsis_1",
        sourceStage4ParagraphId: "stage4_1",
        title: "Akari answers the collapse",
        summary:
          "Akari is forced back into the capital's spiritual crisis and can no longer avoid the burden she once rejected.",
        beats: [
          "Akari witnesses the wards failing faster than the court can contain the panic.",
          "She is publicly identified as the only surviving acolyte with a viable claim to the shrine's authority.",
          "Choosing to intervene paints a target on her back but gives the city one last hope.",
        ],
        characterIds: ["character_1"],
        outcome:
          "Akari steps into the guardian role and becomes a political and spiritual focal point.",
      });
      expect(loadedProject?.snowflake.stage7SceneList[0]).toEqual({
        id: "scene_1",
        sourceStage6SectionId: "stage6_1",
        title: "Akari sees the wards fail",
        summary:
          "Akari returns in time to witness the capital's spiritual defenses collapsing in front of a terrified crowd.",
        characterIds: ["character_1"],
        conflict:
          "She wants to stay invisible, but the public failure of the wards forces her back into the center of the crisis.",
        outcome:
          "Akari is recognized as someone who can intervene and loses the option of remaining uninvolved.",
      });
      expect(loadedWorkspace?.providerConfigs).toHaveLength(1);
      expect(loadedWorkspace?.ai.activeProvider).toBe("anthropic");
      expect(loadedWorkspace?.ai.activeModel).toBe("claude-sonnet-4-20250514");
      expect(loadedWorkspace?.ai.providers.anthropic.apiKey).toBe("sk-ant-test");
      expect(loadedWorkspace?.ai.generationDefaults.maxTokens).toBe(800);
      expect(listedProjects.map((item) => item.id)).toContain(project.id);

      project.name = "Renamed Storage Project";
      project.characters[0]!.name = "Renamed Akari";
      await storage.saveProject(project);
      projectDir = path.join(workspace.directoryPath, "projects", `${project.name}__${project.id}`);

      await expect(
        readFile(path.join(projectDir, "characters", "Renamed Akari__character_1.json"), "utf8"),
      ).resolves.toContain("Renamed Akari");
      await expect(storage.getProjectDataDirectoryPath(project.id)).resolves.toBe(projectDir);

      project.characters = [];
      await storage.saveProject(project);

      await expect(
        readFile(path.join(projectDir, "characters", "Renamed Akari__character_1.json"), "utf8"),
      ).rejects.toMatchObject({ code: "ENOENT" });

      const loadedAfterCharacterDelete = await storage.loadProject(project.id);

      expect(loadedAfterCharacterDelete?.characters).toEqual([]);

      await storage.deleteProject(project.id);

      const deletedProject = await storage.loadProject(project.id);
      const afterDeleteList = await storage.listProjects();

      expect(deletedProject).toBeNull();
      expect(afterDeleteList.map((item) => item.id)).not.toContain(project.id);
    } finally {
      await rm(baseDir, { recursive: true, force: true });
    }
  });

  it("loads legacy projects stored as a single project file", async () => {
    const baseDir = await mkdtemp(path.join(tmpdir(), "kaminoval-storage-"));

    try {
      const storage = new JsonFileStorage({ baseDir });
      const project = createEmptyProject({
        name: "Legacy Project",
        description: "Single file project",
        genre: "fantasy",
      });
      const workspace = createEmptyWorkspace({
        directoryPath: "D:\\Writing\\novelTest",
      });
      project.workspaceId = workspace.id;
      await storage.saveWorkspaceConfig(workspace);

      project.characters.push({
        id: "character_legacy",
        name: "Legacy Hero",
        imagePath: "",
        appearance: "A hero preserved in the original project file.",
        personality: "Patient",
        backstory: "They existed before split storage.",
        motivation: "Keep old projects readable.",
        flavorTags: [],
        capabilities: [],
        periods: [],
        relationships: [],
      });

      const projectDir = path.join(workspace.directoryPath, "projects", project.id);
      await mkdir(projectDir, { recursive: true });
      await writeFile(
        path.join(projectDir, "project.json"),
        `${JSON.stringify(project, null, 2)}\n`,
        "utf8",
      );

      const loadedProject = await storage.loadProject(project.id);
      const migratedProjectDir = path.join(
        workspace.directoryPath,
        "projects",
        `Legacy Project__${project.id}`,
      );

      expect(loadedProject?.name).toBe("Legacy Project");
      expect(loadedProject?.characters[0]?.name).toBe("Legacy Hero");
      await expect(
        readFile(path.join(migratedProjectDir, "characters", "Legacy Hero__character_legacy.json"), "utf8"),
      ).resolves.toContain("Legacy Hero");
    } finally {
      await rm(baseDir, { recursive: true, force: true });
    }
  });

  it("refuses to clear multiple populated collections from an incomplete snapshot", async () => {
    const baseDir = await mkdtemp(path.join(tmpdir(), "kaminoval-storage-"));

    try {
      const storage = new JsonFileStorage({ baseDir });
      const project = createEmptyProject({
        name: "Protected Project",
        description: "Keep complete project collections on disk",
        genre: "mystery",
      });
      const workspace = createEmptyWorkspace({
        directoryPath: path.join(baseDir, "protected-workspace"),
        id: "workspace_protected",
        name: "Protected workspace",
      });
      project.workspaceId = workspace.id;
      await storage.saveWorkspaceConfig(workspace);
      project.characters.push({
        id: "character_guarded",
        name: "Guarded Character",
        imagePath: "",
        appearance: "",
        personality: "",
        backstory: "",
        motivation: "",
        flavorTags: [],
        capabilities: [],
        periods: [],
        relationships: [],
      });
      project.locations.push({
        id: "location_guarded",
        name: "Guarded Location",
        imagePath: "",
        description: "",
        atmosphere: "",
        visualTags: [],
        connectedTo: [],
      });
      await storage.saveProject(project);

      const incompleteSnapshot = structuredClone(project);
      incompleteSnapshot.characters = [];
      incompleteSnapshot.locations = [];

      await expect(storage.saveProject(incompleteSnapshot)).rejects.toThrow(
        "Refusing to clear multiple populated project collections",
      );

      const preservedProject = await storage.loadProject(project.id);
      expect(preservedProject?.characters.map((item) => item.id)).toEqual(["character_guarded"]);
      expect(preservedProject?.locations.map((item) => item.id)).toEqual(["location_guarded"]);

      project.characters = [];
      await expect(storage.saveProject(project)).resolves.toBeUndefined();
      expect((await storage.loadProject(project.id))?.characters).toEqual([]);
    } finally {
      await rm(baseDir, { recursive: true, force: true });
    }
  });

  it("uses the owning workspace folder over a stale project workspace id", async () => {
    const baseDir = await mkdtemp(path.join(tmpdir(), "kaminoval-storage-"));
    const secondaryDirectory = path.join(baseDir, "second-workspace");

    try {
      const storage = new JsonFileStorage({ baseDir });
      const primaryWorkspace = createEmptyWorkspace({ directoryPath: baseDir });
      const secondaryWorkspace = createEmptyWorkspace({
        directoryPath: secondaryDirectory,
        id: "workspace_second",
        name: "Second workspace",
      });
      await storage.saveWorkspaceConfig(primaryWorkspace);
      await storage.saveWorkspaceConfig(secondaryWorkspace);

      const project = createEmptyProject({
        name: "Folder-owned legacy project",
        description: "The folder is the source of truth for an old project.",
        genre: "mystery",
      });
      const legacyProjectDir = path.join(secondaryDirectory, "projects", project.id);
      const legacyManifest = { ...project } as Record<string, unknown>;
      await mkdir(legacyProjectDir, { recursive: true });
      await writeFile(
        path.join(legacyProjectDir, "project.json"),
        `${JSON.stringify(legacyManifest, null, 2)}\n`,
        "utf8",
      );

      const listed = await storage.listProjects();
      const loaded = await storage.loadProject(project.id);

      expect(listed).toContainEqual(expect.objectContaining({
        id: project.id,
        workspaceId: secondaryWorkspace.id,
      }));
      expect(loaded?.workspaceId).toBe(secondaryWorkspace.id);
      await expect(
        readFile(
          path.join(
            secondaryDirectory,
            "projects",
            `Folder-owned legacy project__${project.id}`,
            "project.json",
          ),
          "utf8",
        ),
      ).resolves.toContain(`"workspaceId": "${secondaryWorkspace.id}"`);
    } finally {
      await rm(baseDir, { recursive: true, force: true });
    }
  });
});
