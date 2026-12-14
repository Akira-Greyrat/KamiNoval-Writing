import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("preserves third-party license notices on the canvas", () => {
  const css = readFileSync(
    new URL("../app/globals.css", import.meta.url),
    "utf8",
  );
  expect(
    /\.kv-project-canvas__tldraw\s+\[data-testid="tl-watermark-unlicensed"\]\s*\{[^}]*display:\s*none\s*!important\s*;/u.test(
      css,
    ),
  ).toBe(false);
});
