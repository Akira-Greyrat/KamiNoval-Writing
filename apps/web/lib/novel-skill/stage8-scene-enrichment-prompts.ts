import type { Character, Scene } from "@kaminoval/domain";

export interface BuildStage8SceneEnrichmentPromptInput {
  projectName: string;
  genre?: string;
  stage2OneParagraph?: string;
  scene: Scene;
  characters: Character[];
}

function normalizeText(value?: string): string {
  return value?.trim().replace(/\s+/g, " ") ?? "";
}

function withFallback(value: string, fallback: string): string {
  return value.length > 0 ? value : fallback;
}

function formatCharacterContext(scene: Scene, characters: Character[]) {
  const byId = new Map(characters.map((entry) => [entry.id, entry]));

  const lines = scene.characters
    .map((entry) => {
      const character = byId.get(entry.characterId);

      if (!character) {
        return null;
      }

      return [
        `- id=${character.id}`,
        `- name=${character.name || "Unknown character"}`,
        character.motivation ? `- motivation=${character.motivation}` : "",
        entry.emotionalState ? `- emotionalState=${entry.emotionalState}` : "",
        entry.goals.length > 0 ? `- sceneGoals=${entry.goals.join(" | ")}` : "",
        entry.constraints.length > 0
          ? `- sceneConstraints=${entry.constraints.join(" | ")}`
          : "",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .filter((entry): entry is string => Boolean(entry));

  return lines.length > 0 ? lines.join("\n\n") : "No linked scene characters.";
}

export function buildStage8SceneEnrichmentPrompt(
  input: BuildStage8SceneEnrichmentPromptInput,
) {
  const projectName = withFallback(normalizeText(input.projectName), "Untitled project");
  const genre = withFallback(normalizeText(input.genre), "Unspecified");
  const stage2OneParagraph = withFallback(
    normalizeText(input.stage2OneParagraph),
    "No Stage 2 paragraph is available yet.",
  );
  const sceneTitle = withFallback(normalizeText(input.scene.title), "Untitled scene");
  const sceneContext = withFallback(normalizeText(input.scene.context), "(empty)");
  const sceneConflict = withFallback(normalizeText(input.scene.conflict), "(empty)");
  const characterContext = formatCharacterContext(input.scene, input.characters);

  return {
    system: [
      "You are a fiction development assistant.",
      "Return only valid JSON.",
      "Output exactly one object.",
      'The object must contain exactly these fields: "goal", "obstacle", "turn", "outcome".',
      '"goal", "obstacle", "turn", and "outcome" must all be strings.',
      "Keep every field concise, concrete, and useful for scene planning instead of prose drafting.",
      "Do not include markdown fences or extra commentary.",
    ].join(" "),
    user: [
      "Task: Enrich one formal scene with a sharper dramatic shape for planning.",
      `Project: ${projectName}`,
      `Genre: ${genre}`,
      `Stage 2 summary: ${stage2OneParagraph}`,
      `Scene title: ${sceneTitle}`,
      `Scene context: ${sceneContext}`,
      `Scene conflict: ${sceneConflict}`,
      "Scene characters:",
      characterContext,
      "Return one strict JSON object.",
      'Use exactly: {"goal":"","obstacle":"","turn":"","outcome":""}.',
      "Interpret the fields this way:",
      '- "goal": what the scene is trying to achieve',
      '- "obstacle": what blocks that goal inside this scene',
      '- "turn": the key shift, reveal, escalation, or reversal',
      '- "outcome": where the scene lands by the end',
    ].join("\n"),
  };
}
