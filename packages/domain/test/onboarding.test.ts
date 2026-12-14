import { describe, expect, it } from "vitest";

import {
  createDefaultProjectOnboardingState,
  createEmptyProject,
  projectDataSchema,
  projectOnboardingStateSchema,
} from "../src";

describe("project onboarding state", () => {
  it("migrates legacy projects with all feature tours available", () => {
    const { onboarding: _onboarding, ...legacyProject } = createEmptyProject();
    const parsed = projectDataSchema.parse(legacyProject);

    expect(parsed.onboarding).toEqual(createDefaultProjectOnboardingState());
  });

  it("preserves completion and per-feature dismissal timestamps", () => {
    const dismissedAt = "2026-07-28T03:00:00.000Z";
    const parsed = projectOnboardingStateSchema.parse({
      completed: { map: true },
      dismissedAt: { timeline: dismissedAt },
    });

    expect(parsed.completed).toEqual({
      map: true,
      timeline: false,
      familyTree: false,
      canvas: false,
    });
    expect(parsed.dismissedAt.timeline).toBe(dismissedAt);
  });
});
