import { NextResponse } from "next/server";

import {
  loadLocalAppSettings,
  saveLocalAppSettings,
} from "../../../../lib/local-app-settings";

export async function GET() {
  const settings = await loadLocalAppSettings();

  return NextResponse.json({ settings });
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as { settings?: unknown };
    const settings = await saveLocalAppSettings(body.settings ?? body);

    return NextResponse.json({ settings });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to save local settings.",
      },
      { status: 400 },
    );
  }
}
