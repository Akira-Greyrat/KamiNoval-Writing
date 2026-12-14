import { z } from "zod";

import { createDefaultProjectOnboardingState } from "../models/onboarding";

export const projectOnboardingStateSchema = z.object({
  completed: z
    .object({
      map: z.boolean().default(false),
      timeline: z.boolean().default(false),
      familyTree: z.boolean().default(false),
      canvas: z.boolean().default(false),
    })
    .default(() => createDefaultProjectOnboardingState().completed),
  dismissedAt: z
    .object({
      map: z.string().datetime().optional(),
      timeline: z.string().datetime().optional(),
      familyTree: z.string().datetime().optional(),
      canvas: z.string().datetime().optional(),
    })
    .default({}),
});
