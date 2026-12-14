import type { SupportedAiProvider } from "./types";

const ANTHROPIC_MESSAGES_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_MODELS_URL = "https://api.anthropic.com/v1/models";
const DEEPSEEK_MODELS_URL = "https://api.deepseek.com/models";
const OPENAI_COMPATIBLE_MODELS_URLS: Record<
  Exclude<SupportedAiProvider, "anthropic" | "deepseek">,
  string
> = {
  openai: "https://api.openai.com/v1/models",
  qwen: "https://dashscope.aliyuncs.com/compatible-mode/v1/models",
  zhipu: "https://open.bigmodel.cn/api/paas/v4/models",
  moonshot: "https://api.moonshot.cn/v1/models",
  doubao: "https://ark.cn-beijing.volces.com/api/v3/models",
  siliconflow: "https://api.siliconflow.cn/v1/models",
};

function trimUrl(value?: string) {
  return value?.trim().replace(/\/+$/u, "") ?? "";
}

/**
 * DeepSeek exposes Anthropic-compatible message generation below
 * `/anthropic`, but its model catalog remains at the OpenAI-compatible root
 * endpoint. Keep this narrowly scoped so other Anthropic-compatible hosts
 * retain their own `/v1/models` conventions.
 */
export function isDeepSeekAnthropicCompatibleUrl(value?: string) {
  const trimmed = trimUrl(value);

  try {
    const url = new URL(trimmed);
    return (
      url.hostname.toLowerCase() === "api.deepseek.com" &&
      /^\/anthropic(?:\/v1(?:\/messages)?)?$/u.test(url.pathname)
    );
  } catch {
    return false;
  }
}

export function resolveAnthropicMessagesUrl(baseUrl?: string) {
  const trimmed = trimUrl(baseUrl);

  if (!trimmed) return ANTHROPIC_MESSAGES_URL;
  if (trimmed.endsWith("/messages")) return trimmed;
  if (trimmed.endsWith("/anthropic")) return `${trimmed}/v1/messages`;
  if (trimmed.endsWith("/v1")) return `${trimmed}/messages`;
  if (/\/api\.anthropic\.com$/u.test(trimmed)) return `${trimmed}/v1/messages`;
  return `${trimmed}/messages`;
}

export function resolveProviderModelsUrl(
  provider: SupportedAiProvider,
  baseUrl?: string,
) {
  const trimmed = trimUrl(baseUrl);

  if (!trimmed) {
    if (provider === "anthropic") return ANTHROPIC_MODELS_URL;
    if (provider === "deepseek") return DEEPSEEK_MODELS_URL;
    return OPENAI_COMPATIBLE_MODELS_URLS[provider];
  }

  if (trimmed.endsWith("/models")) return trimmed;

  if (isDeepSeekAnthropicCompatibleUrl(trimmed)) {
    return DEEPSEEK_MODELS_URL;
  }

  if (provider === "anthropic") {
    return resolveAnthropicMessagesUrl(trimmed).replace(
      /\/messages$/u,
      "/models",
    );
  }

  if (trimmed.endsWith("/chat/completions")) {
    return `${trimmed.replace(/\/chat\/completions$/u, "")}/models`;
  }

  return `${trimmed}/models`;
}
