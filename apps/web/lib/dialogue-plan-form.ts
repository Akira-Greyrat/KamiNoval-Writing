import type { DialoguePlan, DialoguePlanNode } from "@kaminoval/domain";

export function createEmptyDialoguePlan(): DialoguePlan {
  return {
    objective: "",
    pacing: "",
    nodes: [],
    notes: [],
  };
}

export function createEmptyDialoguePlanNode(
  id: string,
  characterId: string,
): DialoguePlanNode {
  return {
    id,
    characterId,
    intent: "",
    subtext: "",
    emotionalShift: "",
    information: "",
    exampleLine: "",
  };
}

export function cloneDialoguePlan(plan: DialoguePlan): DialoguePlan {
  return {
    objective: plan.objective,
    pacing: plan.pacing,
    nodes: plan.nodes.map((node) => ({ ...node })),
    notes: [...plan.notes],
  };
}

export function buildDialoguePlanFormData(
  projectId: string,
  sceneId: string,
  plan: DialoguePlan,
): FormData {
  const formData = new FormData();
  formData.set("projectId", projectId);
  formData.set("sceneId", sceneId);
  formData.set("dialoguePlan", JSON.stringify(plan));
  return formData;
}
