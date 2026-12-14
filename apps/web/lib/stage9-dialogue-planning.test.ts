import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./ai/generate-text", () => ({ generateText: vi.fn() }));

const attachedCharacterIds = ["character_akari", "character_captain"];
const providerPayload = JSON.stringify({
  objective: "Make Akari reveal why she returned.",
  pacing: "Measured challenge followed by a sharp admission.",
  nodes: [
    {
      characterId: "character_captain",
      intent: "Block Akari until she explains herself.",
      subtext: "He fears she caused the breach.",
      emotionalShift: "Suspicious to unsettled.",
      information: "The ward failed before Akari arrived.",
      exampleLine: "You always arrive just after the damage is done.",
    },
  ],
  notes: ["Keep the accusation indirect."],
});

function createGenerationInput() {
  return {
    apiKey: "sk-ant-test",
    provider: "anthropic" as const,
    model: "claude-sonnet-4-20250514",
    projectName: "Kami Novel",
    genre: "fantasy",
    stage2OneParagraph: "An exile returns when the capital wards begin to fail.",
    scene: {
      id: "scene_1",
      title: "Ward breach",
      locationId: "",
      characters: attachedCharacterIds.map((characterId) => ({
        characterId,
        activePeriod: "Exile return",
        emotionalState: "Guarded",
        goals: ["Control the gate"],
        constraints: ["Cannot reveal the seal"],
      })),
      context: "Akari returns to the damaged shrine gate.",
      conflict: "The captain blocks her until she explains why she returned.",
      enrichment: {
        goal: "Enter the shrine.",
        obstacle: "The captain distrusts her.",
        turn: "A second ward fails.",
        outcome: "The captain grants temporary passage.",
      },
      dialogueMode: "guided" as const,
      dialogueScript: "",
      granularity: "scene" as const,
      dialogueHistory: [],
      draftCandidates: [],
      connections: [],
    },
    characters: attachedCharacterIds.map((id, index) => ({
      id,
      name: index === 0 ? "Akari" : "Captain Ren",
      appearance: "",
      personality: index === 0 ? "Guarded" : "Suspicious",
      backstory: "",
      motivation: index === 0 ? "Restore the wards" : "Protect the shrine",
      behaviorPatterns: [],
      flavorTags: [],
      capabilities: [],
      periods: [],
      relationships: [],
    })),
    createId: () => "candidate_1",
    now: () => "2026-06-24T00:00:00.000Z",
  };
}

describe("Stage 9 dialogue planning", () => {
  beforeEach(() => vi.clearAllMocks());

  it("normalizes a valid plan and generates deterministic missing node ids", async () => {
    const { normalizeStage9DialoguePlan } = await import("./stage9-dialogue-planning");

    expect(normalizeStage9DialoguePlan(providerPayload, attachedCharacterIds).nodes[0]?.id)
      .toBe("dialogue_node_1");
  });

  it("parses JSON from a fenced provider response with surrounding commentary", async () => {
    const { normalizeStage9DialoguePlan } = await import("./stage9-dialogue-planning");
    const result = normalizeStage9DialoguePlan(
      `Here is the plan:\n\`\`\`json\n${providerPayload}\n\`\`\``,
      attachedCharacterIds,
    );

    expect(result.objective).toBe("Make Akari reveal why she returned.");
  });

  it("rejects a speaker not attached to the scene", async () => {
    const { normalizeStage9DialoguePlan } = await import("./stage9-dialogue-planning");
    expect(() => normalizeStage9DialoguePlan(
      providerPayload.replace("character_captain", "character_intruder"),
      attachedCharacterIds,
    )).toThrowError("Generated dialogue plan referenced a character not attached to this scene.");
  });

  it("validates persisted plans against the scene's attached speakers", async () => {
    const { validateDialoguePlanSpeakers } = await import("./stage9-dialogue-planning");
    const plan = {
      ...JSON.parse(providerPayload),
      nodes: [{ ...JSON.parse(providerPayload).nodes[0], id: "node_1" }],
    };

    expect(() => validateDialoguePlanSpeakers(plan, ["character_akari"]))
      .toThrowError("Dialogue plan contains a character not attached to this scene.");
  });

  it("parses and validates persisted dialogue plan JSON", async () => {
    const { parseDialoguePlanJson } = await import("./stage9-dialogue-planning");
    const plan = {
      ...JSON.parse(providerPayload),
      nodes: [{ ...JSON.parse(providerPayload).nodes[0], id: "node_1" }],
    };

    expect(parseDialoguePlanJson(JSON.stringify(plan), attachedCharacterIds))
      .toEqual(plan);
    expect(() => parseDialoguePlanJson("{broken", attachedCharacterIds))
      .toThrowError("Dialogue plan form data was invalid.");
  });

  it("rejects duplicate supplied node ids", async () => {
    const { normalizeStage9DialoguePlan } = await import("./stage9-dialogue-planning");
    const parsed = JSON.parse(providerPayload) as { nodes: Array<Record<string, unknown>> };
    const duplicatePayload = JSON.stringify({
      ...parsed,
      nodes: [
        { ...parsed.nodes[0], id: "same" },
        { ...parsed.nodes[0], id: "same" },
      ],
    });

    expect(() => normalizeStage9DialoguePlan(duplicatePayload, attachedCharacterIds))
      .toThrowError("Generated dialogue plan contained duplicate node ids.");
  });

  it.each([
    ["not JSON", "Generated Stage 9 dialogue plan could not be parsed."],
    [JSON.stringify({ objective: "Goal", pacing: "Slow", nodes: [] }), "Generated dialogue plan did not contain any nodes."],
    [JSON.stringify({ ...JSON.parse(providerPayload), objective: " " }), "Generated dialogue plan omitted its objective or pacing."],
    [JSON.stringify({ ...JSON.parse(providerPayload), nodes: [{ ...JSON.parse(providerPayload).nodes[0], subtext: "" }] }), "Generated dialogue plan omitted a required node field."],
  ])("rejects invalid structured output", async (raw, message) => {
    const { normalizeStage9DialoguePlan } = await import("./stage9-dialogue-planning");
    expect(() => normalizeStage9DialoguePlan(raw, attachedCharacterIds)).toThrowError(message);
  });

  it("creates a persisted candidate with provider metadata and forwards prompt settings", async () => {
    const { generateText } = await import("./ai/generate-text");
    const { generateStage9DialogueCandidate } = await import("./stage9-dialogue-planning");
    vi.mocked(generateText).mockResolvedValue({
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      text: providerPayload,
    });

    const candidate = await generateStage9DialogueCandidate({
      ...createGenerationInput(),
      temperature: 0.6,
      maxTokens: 1200,
    });

    expect(candidate).toMatchObject({
      id: "candidate_1",
      sourceSkillId: "novel-stage-9-dialogue-planning",
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      lines: [],
      notes: ["Keep the accusation indirect."],
      createdAt: "2026-06-24T00:00:00.000Z",
    });
    expect(candidate.plan?.nodes).toHaveLength(1);
    expect(vi.mocked(generateText)).toHaveBeenCalledWith(expect.objectContaining({
      provider: "anthropic",
      model: "claude-sonnet-4-20250514",
      apiKey: "sk-ant-test",
      temperature: 0.6,
      maxTokens: 1200,
      systemPrompt: expect.stringContaining("Use only the supplied characterId values"),
      userPrompt: expect.stringContaining("character_captain"),
    }));
  });

  it("does not call the provider when the scene has no attached characters", async () => {
    const { generateText } = await import("./ai/generate-text");
    const { generateStage9DialogueCandidate } = await import("./stage9-dialogue-planning");
    const input = createGenerationInput();

    await expect(generateStage9DialogueCandidate({
      ...input,
      scene: { ...input.scene, characters: [] },
    })).rejects.toThrowError(
      "Attach at least one formal character before generating dialogue planning.",
    );
    expect(generateText).not.toHaveBeenCalled();
  });
});
