import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const styles = readFileSync(
  join(process.cwd(), "apps", "web", "app", "globals.css"),
  "utf8",
);

describe("writing AI status notification", () => {
  it("keeps an in-progress status on one line", () => {
    const statusRule = /\.kv-writing-selection-ai-status\s*\{([\s\S]*?)\n\}/u.exec(styles)?.[1] ?? "";

    expect(statusRule).toContain("white-space: nowrap;");
  });
});
