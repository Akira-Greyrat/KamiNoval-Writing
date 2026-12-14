import { NextResponse } from "next/server";

import { storeLocalBackgroundImage } from "../../../../lib/local-background-image";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const url = await storeLocalBackgroundImage(formData.get("background"));

    return NextResponse.json({ url }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "背景图片上传失败。",
      },
      { status: 400 },
    );
  }
}
