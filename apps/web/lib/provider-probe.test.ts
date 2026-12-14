import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

describe("provider connection probe", () => {
  it("does not spend the model thinking budget on its fixed OK response", async () => {
    const route = await readFile(
      resolve(process.cwd(), "apps/web/app/api/settings/ai/probe/route.ts"),
      "utf8",
    );

    expect(route).toContain('reasoningEffort: "off"');
    expect(route).toContain('reasoningProtocol: "none"');
  });
});
