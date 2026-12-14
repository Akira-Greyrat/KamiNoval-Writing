
export interface AiFetchRuntimeOptions {
  proxyEnabled?: boolean;
  proxyUrl?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export const AI_REQUEST_TIMEOUT_MS = 30 * 60 * 1000;

/** All provider requests share the same long-running generation allowance. */
export function normalizeAiTimeoutMs(_value: unknown) {
  return AI_REQUEST_TIMEOUT_MS;
}

function createSignal(input: AiFetchRuntimeOptions, init?: RequestInit) {
  const signals = [input.signal, init?.signal].filter(
    (signal): signal is AbortSignal => Boolean(signal),
  );
  signals.push(AbortSignal.timeout(normalizeAiTimeoutMs(input.timeoutMs)));

  if (signals.length === 0) {
    return undefined;
  }

  if (signals.length === 1) {
    return signals[0];
  }

  return AbortSignal.any(signals);
}

function createDispatcher(input: AiFetchRuntimeOptions) {
  if (!input.proxyEnabled || typeof input.proxyUrl !== "string") {
    return undefined;
  }

  const proxyUrl = input.proxyUrl.trim();

  if (!proxyUrl) {
    return undefined;
  }

  if (typeof window !== "undefined") {
    return undefined;
  }

  try {
    const { ProxyAgent } = eval("require")("undici");
    return new ProxyAgent(proxyUrl);
  } catch (e) {
    return undefined;
  }
}

export function createAiFetchOptions(
  input: AiFetchRuntimeOptions,
  init: RequestInit = {},
): RequestInit {
  const signal = createSignal(input, init);
  const dispatcher = createDispatcher(input);

  return {
    ...init,
    ...(signal ? { signal } : {}),
    ...(dispatcher ? { dispatcher } : {}),
  } as RequestInit;
}
