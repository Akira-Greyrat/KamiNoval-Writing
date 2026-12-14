import type { Character, Scene } from "@kaminoval/domain";

export interface BuildStage9DialoguePromptInput {
  projectName: string;
  genre?: string;
  stage2OneParagraph?: string;
  scene: Scene;
  characters: Character[];
}

export function buildStage9DialoguePlanningPrompt(
  input: BuildStage9DialoguePromptInput,
) {
  const charactersById = new Map(
    input.characters.map((character) => [character.id, character]),
  );
  const characterContext = input.scene.characters.map((sceneCharacter) => {
    const character = charactersById.get(sceneCharacter.characterId);

    return {
      characterId: sceneCharacter.characterId,
      name: character?.name ?? "Unknown character",
      personality: character?.personality ?? "",
      motivation: character?.motivation ?? "",
      activePeriod: sceneCharacter.activePeriod,
      emotionalState: sceneCharacter.emotionalState,
      goals: sceneCharacter.goals,
      constraints: sceneCharacter.constraints,
    };
  });

  return {
    system: [
      "You are the Stage 9 dialogue-planning skill for a novel-writing application.",
      "Return valid JSON only; do not write final prose or markdown.",
      "Use only the supplied characterId values as speakers.",
      "Create an ordered outline whose nodes contain characterId, intent, subtext, emotionalShift, information, and exampleLine.",
      "Every node must contain one concise exampleLine for inspiration, not a complete scene script.",
    ].join("\n"),
    user: JSON.stringify(
      {
        project: { name: input.projectName, genre: input.genre ?? "" },
        storySummary: input.stage2OneParagraph ?? "",
        scene: {
          title: input.scene.title,
          context: input.scene.context,
          conflict: input.scene.conflict,
          enrichment: input.scene.enrichment ?? null,
        },
        characters: characterContext,
        outputShape: {
          objective: "string",
          pacing: "string",
          nodes: [
            {
              characterId: "one supplied characterId",
              intent: "string",
              subtext: "string",
              emotionalShift: "string",
              information: "string",
              exampleLine: "string",
            },
          ],
          notes: ["string"],
        },
      },
      null,
      2,
    ),
  };
}
