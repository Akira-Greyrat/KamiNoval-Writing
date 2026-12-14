import { createEmptyProject, projectDataSchema } from "@kaminoval/domain";
import story from "./examples/fog-clocktower.json";

/** Only the manuscript and story records are bundled. Build a new local
 * project so every installation owns its own ID, defaults and timestamps. */
export function createExampleProject() {
  const project = createEmptyProject();
  const now = project.createdAt;
  const scenes = story.chapters.map((chapter) => ({
    id: chapter.sceneIds[0],
    chapterId: chapter.id,
    title: chapter.title,
    context: chapter.content,
    richContent: chapter.richContent,
    granularity: "chapter",
    locationId: "",
    characters: [],
    conflict: "",
    dialogueMode: "guided",
    dialogueScript: "",
    dialogueHistory: [],
    draftCandidates: [],
    connections: [],
  }));
  const stamp = <T extends object>(record: T) => ({ ...record, updatedAt: now });
  return projectDataSchema.parse({
    ...project,
    ...story,
    characters: story.characters.map((character) => ({
      ...character,
      periods: character.periods.map((period) => ({ ...period, promptModifier: "" })),
    })),
    worldbuilding: { ...project.worldbuilding, ...story.worldbuilding },
    snowflake: { ...project.snowflake, ...story.snowflake },
    plotTree: {
      ...project.plotTree,
      volumes: story.plotTree.volumes,
      acts: story.plotTree.acts.map((act) => ({ ...stamp(act), createdAt: now })),
    },
    scenes,
    narrative: { ...project.narrative, sceneOrder: scenes.map((scene) => scene.id) },
    chapterControlCards: story.chapterControlCards.map(stamp),
    currentStateEntries: story.currentStateEntries.map(stamp),
    narrativeThreads: story.narrativeThreads.map(stamp),
  });
}
