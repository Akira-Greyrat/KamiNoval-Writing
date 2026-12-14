import {
  createMarketEntry,
  isMarketCategory,
  listMarketEntries,
  marketSummary,
} from "../../../lib/market-storage";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const category = params.get("category");
  const query = params.get("q")?.trim().toLowerCase();
  const entries = await listMarketEntries(
    category && isMarketCategory(category) ? category : undefined,
  );
  const items = entries
    .filter(
      (entry) =>
        !query ||
        [entry.title, entry.summary, ...entry.tags]
          .join(" ")
          .toLowerCase()
          .includes(query),
    )
    .map(marketSummary);
  if (params.get("sort") === "popular")
    items.sort((a, b) => b.downloads - a.downloads);
  return Response.json({ data: { items } });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const summary = typeof body?.summary === "string" ? body.summary.trim() : "";
  if (
    !title ||
    title.length > 80 ||
    !summary ||
    summary.length > 500 ||
    !isMarketCategory(body.category) ||
    !Array.isArray(body.tags) ||
    !body.tags.every((tag: unknown) => typeof tag === "string") ||
    body.payload == null ||
    Buffer.byteLength(JSON.stringify(body.payload)) > 1024 * 1024
  ) {
    return Response.json(
      { error: "请检查资源名称、简介、分类和 JSON 文件（最大 1 MB）。" },
      { status: 400 },
    );
  }
  const entry = await createMarketEntry({
    title,
    summary,
    category: body.category,
    tags: body.tags,
    payload: body.payload,
  });
  return Response.json({ data: { entry } }, { status: 201 });
}
