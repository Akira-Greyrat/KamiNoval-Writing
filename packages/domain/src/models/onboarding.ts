export const PROJECT_ONBOARDING_FEATURE_IDS = [
  "map",
  "timeline",
  "familyTree",
  "canvas",
] as const;

export type ProjectOnboardingFeatureId =
  (typeof PROJECT_ONBOARDING_FEATURE_IDS)[number];

export interface ProjectOnboardingState {
  completed: Record<ProjectOnboardingFeatureId, boolean>;
  dismissedAt: Partial<Record<ProjectOnboardingFeatureId, string>>;
}

export function createDefaultProjectOnboardingState(): ProjectOnboardingState {
  return {
    completed: {
      map: false,
      timeline: false,
      familyTree: false,
      canvas: false,
    },
    dismissedAt: {},
  };
}
