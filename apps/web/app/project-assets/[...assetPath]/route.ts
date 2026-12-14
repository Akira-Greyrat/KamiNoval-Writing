import { readFile } from "node:fs/promises";
import path from "node:path";

import { getProjectAssetRoot } from "../../../lib/project-asset-upload";

const contentTypes = new Map([
  [".gif", "image/gif"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".webp", "image/webp"],
]);

interface ProjectAssetRouteContext {
  params: Promise<{
    assetPath?: string[];
  }>;
}

export async function GET(_request: Request, context: ProjectAssetRouteContext) {
  const { assetPath = [] } = await context.params;
  const safePath = normalizeAssetPath(assetPath);

  if (!safePath) {
    return new Response("Not found", { status: 404 });
  }

  const candidates = [
    path.join(getProjectAssetRoot(), safePath),
    path.join(process.cwd(), "public", "project-assets", safePath),
  ];

  for (const candidate of candidates) {
    try {
      const file = await readFile(candidate);
      return new Response(file, {
        headers: {
          "Cache-Control": "public, max-age=31536000, immutable",
          "Content-Type": contentTypes.get(path.extname(candidate).toLowerCase()) ?? "application/octet-stream",
        },
      });
    } catch {
      // Try the next candidate. The route should not expose filesystem details.
    }
  }

  return new Response("Not found", { status: 404 });
}

function normalizeAssetPath(segments: string[]) {
  const joined = segments.join("/");

  if (
    joined.length === 0 ||
    joined.includes("\\") ||
    joined.split("/").some((segment) => segment === ".." || segment === "." || segment.trim() === "")
  ) {
    return null;
  }

  return joined;
}
