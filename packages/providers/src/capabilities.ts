import type { AiModelCapabilitySnapshot, SupportedAiProvider } from "./types";
import { resolveAiModelProfile } from "./model-profiles";

export function createCapabilitySnapshot(
  model: string,
  provider: SupportedAiProvider,
): AiModelCapabilitySnapshot | undefined {
  const profile = resolveAiModelProfile(model, provider);

  if (!profile) {
    return undefined;
  }

  return {
    contextWindowTokens: profile.contextWindowTokens,
    supportsReasoning: Boolean(profile.reasoning),
    supportsSkillInvocation: profile.supportsSkillInvocation,
  };
}
