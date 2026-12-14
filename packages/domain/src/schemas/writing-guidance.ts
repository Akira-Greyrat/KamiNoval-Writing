import { z } from "zod";

import {
  createDefaultWritingGuidance,
  NARRATIVE_ORDER_OPTIONS,
  SCENE_SUMMARY_BALANCE_OPTIONS,
  SCENE_DENSITY_OPTIONS,
  TURN_DENSITY_OPTIONS,
  WRITING_PACING_OPTIONS,
  WRITING_TECHNIQUE_OPTIONS,
} from "../models/writing-guidance";

export const writingPacingSchema = z.enum(WRITING_PACING_OPTIONS);
export const narrativeOrderSchema = z.enum(NARRATIVE_ORDER_OPTIONS);
export const sceneSummaryBalanceSchema = z.enum(SCENE_SUMMARY_BALANCE_OPTIONS);
export const sceneDensitySchema = z.enum(SCENE_DENSITY_OPTIONS);
export const turnDensitySchema = z.enum(TURN_DENSITY_OPTIONS);
export const writingTechniqueSchema = z.enum(WRITING_TECHNIQUE_OPTIONS);

export const writingGuidanceSchema = z.object({
  pacing: writingPacingSchema.default("均衡"),
  narrativeOrder: narrativeOrderSchema.default("顺叙"),
  sceneSummaryBalance: sceneSummaryBalanceSchema.default("场景为主"),
  sceneDensity: sceneDensitySchema.default("适中"),
  turnDensity: turnDensitySchema.default("适中"),
  techniques: z.array(writingTechniqueSchema).default(createDefaultWritingGuidance().techniques),
  customDirective: z.string().default(""),
});

export const writingGuidanceOverrideSchema = writingGuidanceSchema.partial();

export const writingStrategySchema = writingGuidanceSchema.extend({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(""),
  createdAt: z.string().datetime(),
  modifiedAt: z.string().datetime(),
});
