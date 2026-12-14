import { describe, expect, it } from "vitest";

import {
  buildDialoguePlanFormData,
  cloneDialoguePlan,
  createEmptyDialoguePlan,
  createEmptyDialoguePlanNode,
} from "./dialogue-plan-form";

describe("dialogue plan form helpers", () => {
  it("creates an empty plan", () => {
    expect(createEmptyDialoguePlan()).toEqual({
      objective: "",
      pacing: "",
      nodes: [],
      notes: [],
    });
  });

  it("creates a blank node with the supplied id and attached speaker", () => {
    expect(createEmptyDialoguePlanNode("node_1", "character_akari")).toEqual({
      id: "node_1",
      characterId: "character_akari",
      intent: "",
      subtext: "",
      emotionalShift: "",
      information: "",
      exampleLine: "",
    });
  });

  it("deep clones a plan before applying a candidate", () => {
    const source = createEmptyDialoguePlan();
    source.nodes.push(createEmptyDialoguePlanNode("node_1", "character_akari"));
    source.notes.push("Keep the admission indirect.");

    const clone = cloneDialoguePlan(source);
    clone.nodes[0]!.intent = "Changed";
    clone.notes[0] = "Changed note";

    expect(source.nodes[0]!.intent).toBe("");
    expect(source.notes[0]).toBe("Keep the admission indirect.");
    expect(clone).not.toBe(source);
    expect(clone.nodes).not.toBe(source.nodes);
    expect(clone.nodes[0]).not.toBe(source.nodes[0]);
    expect(clone.notes).not.toBe(source.notes);
  });

  it("serializes the current plan with project and scene ids", () => {
    const plan = createEmptyDialoguePlan();
    plan.nodes.push(createEmptyDialoguePlanNode("node_1", "character_akari"));

    const formData = buildDialoguePlanFormData("project_1", "scene_1", plan);

    expect(formData.get("projectId")).toBe("project_1");
    expect(formData.get("sceneId")).toBe("scene_1");
    expect(JSON.parse(String(formData.get("dialoguePlan")))).toEqual(plan);
  });
});
