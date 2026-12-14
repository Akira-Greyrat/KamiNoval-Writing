export type ProviderName =
  | "openai"
  | "anthropic"
  | "gemini"
  | "openrouter"
  | "deepseek"
  | "moonshot"
  | "zhipu"
  | "qwen"
  | "groq"
  | "together";

export type KeyStorageStrategy =
  | "system_keychain"
  | "local_encrypted"
  | "cloud_encrypted";

export type UserKeyStatus = "unknown" | "valid" | "invalid" | "expired";

export interface ProviderConfig {
  id: string;
  provider: ProviderName;
  label: string;
  baseUrl: string;
  model: string;
  apiKeyRef: string;
  capabilities: string[];
  priority: number;
  enabled: boolean;
}

export interface UserKeyConfig {
  id: string;
  provider: ProviderName;
  maskedKey: string;
  storageStrategy: KeyStorageStrategy;
  validatedAt: string;
  status: UserKeyStatus;
}

export interface ModelPreset {
  id: string;
  name: string;
  taskType: string;
  preferredProviderConfigId: string;
  fallbackProviderConfigIds: string[];
  temperature: number;
  maxTokens: number;
}
