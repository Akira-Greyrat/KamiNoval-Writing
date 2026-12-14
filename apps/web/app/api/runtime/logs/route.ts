import { NextResponse } from "next/server";

import { appendRuntimeLog } from "../../../../lib/runtime-log";

function readPayload(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const { event, message } = value as { event?: unknown; message?: unknown };

  if (typeof event !== "string") {
    return null;
  }

  return {
    event,
    message: typeof message === "string" ? message : undefined,
  };
}

export async function POST(request: Request) {
  const payload = readPayload(await request.json().catch(() => null));

  if (!payload) {
    return NextResponse.json({ error: "Invalid runtime log payload." }, { status: 400 });
  }

  try {
    return NextResponse.json(await appendRuntimeLog(payload));
  } catch {
    return NextResponse.json({ enabled: false });
  }
}
