import { describe, expect, it } from "vitest";

import type { Scene } from "@kaminoval/domain";

import {
  buildSceneDraftFormData,
  createEmptySceneEnrichment,
  hasSceneEnrichment,
  normalizeSceneDraft,
} from "./scene-enrichment-form";

function createScene(overrides?: Partial<Scene>): Scene {
  return {
    id: "scene_1",
    title: "Ward breach",
    locationId: "",
    characters: [],
    context: "Akari reaches the shrine gate as the ward begins to fail.",
    conflict: "She must restore order before panic turns political.",
    dialogueMode: "guided",
    dialogueScript: "",
    granularity: "scene",
    dialogueHistory: [],
    draftCandidates: [],
    connections: [],
    ...overrides,
  };
}

describe("scene enrichment form helpers", () => {
  it("creates an empty enrichment object with four blank fields", () => {
    expect(createEmptySceneEnrichment()).toEqual({
      goal: "",
      obstacle: "",
      turn: "",
      outcome: "",
    });
  });

  it("normalizes a scene without enrichment into an editable draft", () => {
    const result = normalizeSceneDraft(createScene({ enrichment: undefined }));

    expect(result).toEqual({
      title: "Ward breach",
      locationId: "",
      context: "Akari reaches the shrine gate as the ward begins to fail.",
      conflict: "She must restore order before panic turns political.",
      enrichment: {
        goal: "",
        obstacle: "",
        turn: "",
        outcome: "",
      },
      characters: [],
    });
  });

  it("normalizes attached scene characters into the scene draft", () => {
    const result = normalizeSceneDraft(
      createScene({
        characters: [
          {
            characterId: "character_akari",
            activePeriod: "Night watch",
            emotionalState: "Ashamed but defiant",
            goals: ["Protect the gate"],
            constraints: ["Public scrutiny"],
          },
        ],
      }),
    );

    expect(result.characters).toEqual([
      {
        characterId: "character_akari",
        activePeriod: "Night watch",
        emotionalState: "Ashamed but defiant",
        goalsText: "Protect the gate",
        constraintsText: "Public scrutiny",
      },
    ]);
  });

  it("detects whether any enrichment field contains real content", () => {
    expect(
      hasSceneEnrichment({
        goal: "   ",
        obstacle: "",
        turn: "",
        outcome: "",
      }),
    ).toBe(false);

    expect(
      hasSceneEnrichment({
        goal: "",
        obstacle: "Public shame keeps Akari frozen.",
        turn: "",
        outcome: "",
      }),
    ).toBe(true);
  });

  it("builds form data from the current scene draft", () => {
    const draft = normalizeSceneDraft(
      createScene({
        title: "Draft title",
        context: "Draft context",
        conflict: "Draft conflict",
        enrichment: {
          goal: "Goal",
          obstacle: "Obstacle",
          turn: "Turn",
          outcome: "Outcome",
        },
      }),
    );

    const formData = buildSceneDraftFormData("scene_1", {
      ...draft,
      characters: [
        {
          characterId: "character_akari",
          activePeriod: "Night watch",
          emotionalState: "Ashamed but defiant",
          goalsText: "Protect the gate",
          constraintsText: "Public scrutiny",
        },
      ],
    });

    expect(formData.get("sceneId")).toBe("scene_1");
    expect(formData.get("title")).toBe("Draft title");
    expect(formData.get("context")).toBe("Draft context");
    expect(formData.get("conflict")).toBe("Draft conflict");
    expect(formData.get("goal")).toBe("Goal");
    expect(formData.get("obstacle")).toBe("Obstacle");
    expect(formData.get("turn")).toBe("Turn");
    expect(formData.get("outcome")).toBe("Outcome");
    expect(formData.get("characters")).toBe(
      JSON.stringify([
        {
          characterId: "character_akari",
          activePeriod: "Night watch",
          emotionalState: "Ashamed but defiant",
          goals: ["Protect the gate"],
          constraints: ["Public scrutiny"],
        },
      ]),
    );
  });

  it("submits trimmed scene-character arrays through form data", () => {
    const formData = buildSceneDraftFormData("scene_1", {
      title: "Ward breach",
      locationId: "",
      context: "Draft context",
      conflict: "Draft conflict",
      enrichment: {
        goal: "",
        obstacle: "",
        turn: "",
        outcome: "",
      },
      characters: [
        {
          characterId: "character_akari",
          activePeriod: " Night watch ",
          emotionalState: " Ashamed but defiant ",
          goalsText: " Protect the gate \n\n Hide her fear ",
          constraintsText: " Public scrutiny ",
        },
      ],
    });

    expect(formData.get("characters")).toBe(
      JSON.stringify([
        {
          characterId: "character_akari",
          activePeriod: "Night watch",
          emotionalState: "Ashamed but defiant",
          goals: ["Protect the gate", "Hide her fear"],
          constraints: ["Public scrutiny"],
        },
      ]),
    );
  });
});
