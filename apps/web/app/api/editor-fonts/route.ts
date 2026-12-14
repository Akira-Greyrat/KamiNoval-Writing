import { NextResponse } from "next/server";

import { getUserEditorFontsDirectory, listEditorFonts } from "../../../lib/editor-fonts";

export const runtime = "nodejs";

export async function GET() {
  const fonts = await listEditorFonts();
  return NextResponse.json({ directoryPath: getUserEditorFontsDirectory(), fonts });
}
