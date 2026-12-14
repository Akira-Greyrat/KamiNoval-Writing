import "server-only";

export interface FirecrawlSearchResult {
  content: string;
  description: string;
  imageUrl: string;
  title: string;
  url: string;
}

export interface FirecrawlSearchResponse {
  results: FirecrawlSearchResult[];
  source: "firecrawl";
  warnings: string[];
}

const DEFAULT_FIRECRAWL_BASE_URL = "https://api.firecrawl.dev";
const MAX_RESULT_CONTENT_LENGTH = 1_200;
const MAX_RESULT_DESCRIPTION_LENGTH = 360;
const MAX_SEARCH_RESULTS = 5;

function firecrawlBaseUrl() {
  return (process.env.FIRECRAWL_BASE_URL?.trim() || DEFAULT_FIRECRAWL_BASE_URL).replace(
    /\/+$/u,
    "",
  );
}

function firecrawlApiKey() {
  return process.env.FIRECRAWL_API_KEY?.trim() || "";
}

function normalizeString(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function normalizeUrl(value: unknown) {
  const text = normalizeString(value, 2_000);

  if (!text) {
    return "";
  }

  try {
    return new URL(text).toString();
  } catch {
    return text;
  }
}

function pickImageUrl(item: Record<string, unknown>) {
  const metadata =
    item.metadata && typeof item.metadata === "object"
      ? (item.metadata as Record<string, unknown>)
      : {};
  const openGraph =
    item.openGraph && typeof item.openGraph === "object"
      ? (item.openGraph as Record<string, unknown>)
      : {};
  const candidates = [
    item.image,
    item.imageUrl,
    item.ogImage,
    item.thumbnail,
    item.screenshot,
    metadata.image,
    metadata.ogImage,
    metadata["og:image"],
    metadata.thumbnail,
    openGraph.image,
    openGraph.ogImage,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      const first = candidate.find((entry) => typeof entry === "string" && entry.trim());
      const normalized = normalizeUrl(first);

      if (normalized) {
        return normalized;
      }
      continue;
    }

    if (candidate && typeof candidate === "object") {
      const nested = candidate as Record<string, unknown>;
      const normalized = normalizeUrl(nested.url ?? nested.src);

      if (normalized) {
        return normalized;
      }
      continue;
    }

    const normalized = normalizeUrl(candidate);

    if (normalized) {
      return normalized;
    }
  }

  return "";
}

function extractResults(payload: unknown): FirecrawlSearchResult[] {
  if (!payload || typeof payload !== "object") {
    return [];
  }

  const body = payload as {
    data?: unknown;
    results?: unknown;
  };
  const rawResults = Array.isArray(body.data)
    ? body.data
    : Array.isArray(body.results)
      ? body.results
      : [];

  return rawResults
    .map((entry) => {
      if (!entry || typeof entry !== "object") {
        return null;
      }

      const item = entry as Record<string, unknown>;
      const url = normalizeUrl(item.url);

      if (!url) {
        return null;
      }

      const title =
        normalizeString(item.title, 180) ||
        normalizeString(item.name, 180) ||
        url;
      const description =
        normalizeString(item.description, MAX_RESULT_DESCRIPTION_LENGTH) ||
        normalizeString(item.snippet, MAX_RESULT_DESCRIPTION_LENGTH) ||
        normalizeString(item.content, MAX_RESULT_DESCRIPTION_LENGTH);
      const content =
        normalizeString(item.markdown, MAX_RESULT_CONTENT_LENGTH) ||
        normalizeString(item.content, MAX_RESULT_CONTENT_LENGTH) ||
        description;

      return {
        content,
        description,
        imageUrl: pickImageUrl(item),
        title,
        url,
      } satisfies FirecrawlSearchResult;
    })
    .filter((entry): entry is FirecrawlSearchResult => Boolean(entry))
    .slice(0, MAX_SEARCH_RESULTS);
}

function firecrawlUnavailableWarning(status: number, text: string) {
  if (status === 401 || status === 403) {
    return [
      "Firecrawl connector is enabled, but the current endpoint rejected unauthenticated access. If you use an endpoint that requires a token, provide it through FIRECRAWL_API_KEY on the server; the app settings page is intentionally not involved.",
    ];
  }

  return [
    `Firecrawl connector is enabled, but the search request failed (${status}). ${text
      .trim()
      .slice(0, 240)}`,
  ];
}

export function buildFirecrawlResultsBlock(response: FirecrawlSearchResponse) {
  return [
    "<firecrawl_live_results>",
    response.results.length > 0
      ? response.results
          .map((result, index) =>
            [
              `<source index="${index + 1}">`,
              `Title: ${result.title}`,
              `URL: ${result.url}`,
              result.imageUrl ? `Image: ${result.imageUrl}` : "",
              result.description ? `Description: ${result.description}` : "",
              result.content ? `Excerpt: ${result.content}` : "",
              "</source>",
            ]
              .filter(Boolean)
              .join("\n"),
          )
          .join("\n\n")
      : "No live Firecrawl search results were available for this request.",
    response.warnings.length > 0
      ? `<warnings>\n${response.warnings.map((warning) => `- ${warning}`).join("\n")}\n</warnings>`
      : "",
    "</firecrawl_live_results>",
  ]
    .filter(Boolean)
    .join("\n");
}

export function shouldUseFirecrawl(input: { prompt: string; skillId?: string }) {
  if (input.skillId === "web-access") {
    return true;
  }

  return /联网|网络|搜索|查找|检索|资料|来源|引用|firecrawl|web[- ]?access|search|online|source|cite/iu.test(
    input.prompt,
  );
}

export async function searchWithFirecrawl(input: {
  limit?: number;
  query: string;
  signal?: AbortSignal;
}): Promise<FirecrawlSearchResponse> {
  const query = input.query.trim();

  if (!query) {
    return {
      results: [],
      source: "firecrawl",
      warnings: ["Firecrawl search was skipped because the query was empty."],
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18_000);
  const forwardAbort = () => controller.abort();

  input.signal?.addEventListener("abort", forwardAbort, { once: true });

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const apiKey = firecrawlApiKey();

    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const response = await fetch(`${firecrawlBaseUrl()}/v2/search`, {
      body: JSON.stringify({
        limit: Math.min(Math.max(input.limit ?? 3, 1), MAX_SEARCH_RESULTS),
        query,
        scrapeOptions: {
          formats: ["markdown"],
          onlyMainContent: true,
        },
      }),
      headers,
      method: "POST",
      signal: controller.signal,
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");

      return {
        results: [],
        source: "firecrawl",
        warnings: firecrawlUnavailableWarning(response.status, text),
      };
    }

    const payload = (await response.json()) as unknown;

    return {
      results: extractResults(payload),
      source: "firecrawl",
      warnings: [],
    };
  } catch (error) {
    return {
      results: [],
      source: "firecrawl",
      warnings: [
        error instanceof Error
          ? `Firecrawl connector is enabled, but the request could not complete: ${error.message}`
          : "Firecrawl connector is enabled, but the request could not complete.",
      ],
    };
  } finally {
    clearTimeout(timeout);
    input.signal?.removeEventListener("abort", forwardAbort);
  }
}
