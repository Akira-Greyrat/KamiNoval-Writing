import { z } from "zod";

export const locationSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  imagePath: z.string().optional().default(""),
  description: z.string(),
  atmosphere: z.string(),
  visualTags: z.array(z.string()),
  connectedTo: z.array(z.string()),
});
