import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ContinuityBackfillButton } from "../app/projects/[projectId]/continuity/continuity-backfill-submit-button";

describe("ContinuityBackfillButton", () => {
  it("shows a spinning progress state while continuity backfill is pending", () => {
    const markup = renderToStaticMarkup(
      createElement(ContinuityBackfillButton, {
        className: "continuity-action",
        pending: true,
      }),
    );

    expect(markup).toContain("正在补全连续性…");
    expect(markup).toContain("animate-spin");
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain("disabled");
  });
});
