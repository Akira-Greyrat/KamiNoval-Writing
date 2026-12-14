import { NextResponse } from "next/server";

import { readUserEditorFont } from "../../../../../lib/editor-fonts";

export const runtime = "nodejs";

const CONTENT_TYPES: Record<string, string> = {
  ".otf": "font/otf",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ fontId: string }> },
) {
  const { fontId } = await context.params;
  const font = await readUserEditorFont(fontId);
  if (!font) {
    return NextResponse.json({ error: "字体文件不存在或格式不受支持。" }, { status: 404 });
  }

  return new NextResponse(font.data, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": CONTENT_TYPES[font.extension] ?? "application/octet-stream",
    },
  });
}
