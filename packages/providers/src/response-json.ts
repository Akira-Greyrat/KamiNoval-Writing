import { AiResponseError } from "./errors";

/**
 * Provider gateways occasionally return an HTML error document with a 2xx
 * status. Convert that boundary failure into an actionable provider error.
 */
export async function readProviderJson<T>(response: Response, provider: string): Promise<T> {
  const body = await response.text();

  try {
    return JSON.parse(body) as T;
  } catch {
    throw new AiResponseError(
      `${provider} returned an invalid JSON response (HTTP ${response.status}). Check the API Base URL, proxy, or provider gateway.`,
    );
  }
}
