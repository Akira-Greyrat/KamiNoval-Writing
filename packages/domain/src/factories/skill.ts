import type { SkillDefinition } from "../models/skill";

export const WEB_ACCESS_SKILL_ID = "web-access";

export function createBuiltinSkillDefinitions(): SkillDefinition[] {
  return [
    {
      id: WEB_ACCESS_SKILL_ID,
      name: "Web Access",
      category: "analysis",
      description:
        "Search and summarize public web sources for fiction research, source discovery, inspiration sampling, and fact checking without copying protected text.",
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string" },
          purpose: {
            enum: ["research", "character-inspiration", "fact-check", "market-scan"],
          },
          sourceTypes: {
            items: { type: "string" },
            type: "array",
          },
        },
        required: ["query"],
      },
      outputSchema: {
        type: "object",
        properties: {
          sources: {
            items: {
              properties: {
                title: { type: "string" },
                url: { type: "string" },
                summary: { type: "string" },
              },
              type: "object",
            },
            type: "array",
          },
          findings: {
            items: { type: "string" },
            type: "array",
          },
          caveats: {
            items: { type: "string" },
            type: "array",
          },
        },
      },
      defaultModelPresetId: "",
      promptTemplateId: "builtin:web-access:v1",
      validatorIds: ["no-long-verbatim-copy", "cite-public-sources"],
    },
  ];
}

export function mergeBuiltinSkillDefinitions(
  skillDefinitions: SkillDefinition[],
): SkillDefinition[] {
  const existingIds = new Set(skillDefinitions.map((skill) => skill.id));
  const missing = createBuiltinSkillDefinitions().filter((skill) => !existingIds.has(skill.id));

  return [...missing, ...skillDefinitions];
}

