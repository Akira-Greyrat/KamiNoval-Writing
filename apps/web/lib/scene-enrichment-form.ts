import type { Scene, SceneEnrichment } from "@kaminoval/domain";

import {
  createSceneCharacterDraft,
  normalizeSceneCharacterDraft,
  type SceneCharacterDraft,
} from "./scene-character-details-form";

export interface SceneDraft {
  title: string;
  locationId: string;
  context: string;
  conflict: string;
  enrichment: SceneEnrichment;
  characters: SceneCharacterDraft[];
}

export function createEmptySceneEnrichment(): SceneEnrichment {
  return {
    goal: "",
    obstacle: "",
    turn: "",
    outcome: "",
  };
}

export function normalizeSceneDraft(scene: Scene): SceneDraft {
  return {
    title: scene.title,
    locationId: scene.locationId,
    context: scene.context,
    conflict: scene.conflict,
    enrichment: scene.enrichment
      ? {
          goal: scene.enrichment.goal,
        obstacle: scene.enrichment.obstacle,
        turn: scene.enrichment.turn,
        outcome: scene.enrichment.outcome,
      }
      : createEmptySceneEnrichment(),
    characters: scene.characters.map((entry) => createSceneCharacterDraft(entry)),
  };
}

export function hasSceneEnrichment(enrichment: SceneEnrichment): boolean {
  return Boolean(
    enrichment.goal.trim() ||
      enrichment.obstacle.trim() ||
      enrichment.turn.trim() ||
      enrichment.outcome.trim(),
  );
}

export function buildSceneDraftFormData(
  sceneId: string,
  draft: SceneDraft,
): FormData {
  const formData = new FormData();
  formData.set("sceneId", sceneId);
  formData.set("title", draft.title);
  formData.set("locationId", draft.locationId);
  formData.set("context", draft.context);
  formData.set("conflict", draft.conflict);
  formData.set("goal", draft.enrichment.goal);
  formData.set("obstacle", draft.enrichment.obstacle);
  formData.set("turn", draft.enrichment.turn);
  formData.set("outcome", draft.enrichment.outcome);
  formData.set(
    "characters",
    JSON.stringify(draft.characters.map((entry) => normalizeSceneCharacterDraft(entry))),
  );
  return formData;
}
