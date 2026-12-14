import type { SceneCharacter } from "@kaminoval/domain";

export interface SceneCharacterDraft {
  characterId: string;
  activePeriod: string;
  emotionalState: string;
  goalsText: string;
  constraintsText: string;
}

export function parseSceneCharacterLineList(value: string): string[] {
  return value
    .split(/\r?\n/u)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

export function serializeSceneCharacterLineList(values: string[]): string {
  return values.join("\n");
}

export function createSceneCharacterDraft(
  character: SceneCharacter,
): SceneCharacterDraft {
  return {
    characterId: character.characterId,
    activePeriod: character.activePeriod,
    emotionalState: character.emotionalState,
    goalsText: serializeSceneCharacterLineList(character.goals),
    constraintsText: serializeSceneCharacterLineList(character.constraints),
  };
}

export function normalizeSceneCharacterDraft(
  draft: SceneCharacterDraft,
): SceneCharacter {
  return {
    characterId: draft.characterId,
    activePeriod: draft.activePeriod.trim(),
    emotionalState: draft.emotionalState.trim(),
    goals: parseSceneCharacterLineList(draft.goalsText),
    constraints: parseSceneCharacterLineList(draft.constraintsText),
  };
}

export function getSceneCharacterSummary(character: SceneCharacter) {
  return {
    emotionalStatePreview: character.emotionalState.trim(),
    goalsCountLabel:
      character.goals.length > 0 ? `${character.goals.length} goals` : "",
  };
}
