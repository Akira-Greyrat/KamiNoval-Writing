import { z } from "zod";
import { writingGuidanceOverrideSchema } from "./writing-guidance";

export const chapterSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  summary: z.string(),
  plotTreeActId: z.string().min(1).optional(),
  content: z.string().optional(),
  sourceStage6SectionId: z.string().optional(),
  sceneIds: z.array(z.string()),
  writingGuidance: writingGuidanceOverrideSchema.optional(),
});
