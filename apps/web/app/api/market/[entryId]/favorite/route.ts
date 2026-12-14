import { setMarketFavorite } from "../../../../../lib/market-storage";

export const runtime = "nodejs";

type Context = { params: Promise<{ entryId: string }> };

export async function POST(_request: Request, context: Context) {
  const { entryId } = await context.params;
  const entry = await setMarketFavorite(entryId, true);
  return entry
    ? Response.json({ data: { entry } })
    : Response.json({ error: "资源不存在或不支持此操作。" }, { status: 404 });
}

export async function DELETE(_request: Request, context: Context) {
  const { entryId } = await context.params;
  const entry = await setMarketFavorite(entryId, false);
  return entry
    ? Response.json({ data: { entry } })
    : Response.json({ error: "资源不存在或不支持此操作。" }, { status: 404 });
}
