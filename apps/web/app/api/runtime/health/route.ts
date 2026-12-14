import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const appVersion =
  process.env.KAMINOVAL_DESKTOP_APP_VERSION?.trim() || "unversioned";

/**
 * The desktop shell uses this endpoint before it reuses a listener on its
 * fixed loopback port. A successful TCP connection alone cannot distinguish a
 * current KamiNoval sidecar from a stale release or another local process.
 */
export async function GET() {
  return NextResponse.json(
    {
      appVersion,
      runtime: "kaminoval-web-runtime",
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
