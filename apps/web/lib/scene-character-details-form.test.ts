import { describe, expect, it } from "vitest";

import type { SceneCharacter } from "@kaminoval/domain";

import {
  createSceneCharacterDraft,
  getSceneCharacterSummary,
  parseSceneCharacterLineList,
  serializeSceneCharacterLineList,
} from "./scene-character-details-form";

function createCharacter(overrides?: Partial<SceneCharacter>): SceneCharacter {
  return {
    characterId: "character_akari",
    activePeriod: "",
    emotionalState: "",
    goals: [],
    constraints: [],
    ...overrides,
  };
}

describe("scene character details helpers", () => {
  it("creates an editable draft with one-line-per-item strings", () => {
    expect(
      createSceneCharacterDraft(
        createCharacter({
          activePeriod: "Night watch",
          emotionalState: "Ashamed but defiant",
          goals: ["Protect the gate", "Hide her fear"],
          constraints: ["Public scrutiny"],
        }),
      ),
    ).toEqual({
      characterId: "character_akari",
      activePeriod: "Night watch",
      emotionalState: "Ashamed but defiant",
      goalsText: "Protect the gate\nHide her fear",
      constraintsText: "Public scrutiny",
    });
  });

  it("parses line-based list input into trimmed arrays", () => {
    expect(parseSceneCharacterLineList(" Protect the gate \n\n Hide her fear \n")).toEqual([
      "Protect the gate",
      "Hide her fear",
    ]);
  });

  it("serializes arrays back into newline text", () => {
    expect(serializeSceneCharacterLineList(["Protect the gate", "Hide her fear"])).toBe(
      "Protect the gate\nHide her fear",
    );
  });

  it("builds a collapsed summary from emotional state and goal count", () => {
    expect(
      getSceneCharacterSummary(
        createCharacter({
          emotionalState: "Ashamed but defiant",
          goals: ["Protect the gate", "Hide her fear"],
        }),
      ),
    ).toEqual({
      emotionalStatePreview: "Ashamed but defiant",
      goalsCountLabel: "2 goals",
    });
  });

  it("omits summary labels when the scene character has no detail content", () => {
    expect(getSceneCharacterSummary(createCharacter())).toEqual({
      emotionalStatePreview: "",
      goalsCountLabel: "",
    });
  });
});
