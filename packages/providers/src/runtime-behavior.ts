import type { GenerateTextInput } from "./types";

function behaviorInstructions(input: GenerateTextInput) {
  const instructions: string[] = [];

  if (
    input.reasoningProtocol &&
    input.reasoningProtocol !== "none" &&
    input.reasoningEffort &&
    input.reasoningEffort !== "auto"
  ) {
    instructions.push(
      `Use ${input.reasoningEffort} reasoning effort internally, but do not expose hidden reasoning.`,
    );
  }

  return instructions;
}

export function applyAiRuntimeBehavior(input: GenerateTextInput): GenerateTextInput {
  const instructions = behaviorInstructions(input);

  if (instructions.length === 0) {
    return input;
  }

  return {
    ...input,
    systemPrompt: `${input.systemPrompt.trim()}\n\nRuntime preferences:\n${instructions
      .map((instruction) => `- ${instruction}`)
      .join("\n")}`,
  };
}
