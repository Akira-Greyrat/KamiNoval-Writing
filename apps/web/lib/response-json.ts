export type JsonResponsePayload = Record<string, unknown>;

/**
 * API routes should return JSON, but a proxy or framework error can still
 * produce an HTML document. Read the body once and turn that case into a
 * useful application error instead of exposing JSON.parse's `<` exception.
 */
export async function readJsonResponse<T extends JsonResponsePayload>(
  response: Response,
  fallbackMessage: string,
): Promise<T> {
  const body = await response.text();
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";

  if (!body.trim()) {
    throw new Error(
      response.ok
        ? fallbackMessage
        : `${fallbackMessage}（请求失败，HTTP ${response.status}）`,
    );
  }

  try {
    return JSON.parse(body) as T;
  } catch {
    const htmlResponse =
      contentType.includes("text/html") || /^\s*</u.test(body);
    throw new Error(
      htmlResponse
        ? `${fallbackMessage}（服务返回了 HTML 错误页，HTTP ${response.status}，请重试）`
        : `${fallbackMessage}（服务返回了无效数据，HTTP ${response.status}）`,
    );
  }
}
