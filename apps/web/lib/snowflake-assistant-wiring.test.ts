import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { resolveSnowflakeAssistantRouteContext } from "./assistant-sidebar";

const webRoot = join(__dirname, "..");

function source(relativePath: string) {
  return readFileSync(join(webRoot, relativePath), "utf8");
}

describe("snowflake assistant wiring", () => {
  it("resolves a snowflake route into a bounded assistant context", () => {
    expect(
      resolveSnowflakeAssistantRouteContext(
        "/projects/project_demo/snowflake",
        "stage=99",
      ),
    ).toEqual({
      assistantSessionEndpoint:
        "/api/projects/project_demo/writing-assistant/session?scope=snowflake&stage=7",
      suggestedPrompt: expect.stringContaining("雪花步骤第 7 阶段"),
      scope: "snowflake",
      stageOrder: 7,
      title: "雪花步骤 · 第 7 阶段",
    });

    expect(
      resolveSnowflakeAssistantRouteContext(
        "/projects/project_demo/scenes",
        "stage=3",
      ),
    ).toBeNull();
  });

  it("keeps snowflake prompt context while using project-level assistant sessions", () => {
    const sidebar = source("app/global-assistant-sidebar.tsx");

    expect(sidebar).toContain("useSearchParams");
    expect(sidebar).toContain("resolveSnowflakeAssistantRouteContext");
    expect(sidebar).toContain('writing-assistant/session?scope=project');
    expect(sidebar).not.toContain(
      "assistantSessionEndpoint: snowflakeContext?.assistantSessionEndpoint",
    );
    expect(sidebar).toContain("scope: snowflakeContext.scope");
    expect(sidebar).toContain("stageOrder: snowflakeContext.stageOrder");
    expect(sidebar).toContain("setAssistantOpen(true)");
    expect(sidebar).toContain("snowflakeContext.suggestedPrompt");
    expect(sidebar).not.toMatch(
      /snowflakeContext[\s\S]{0,700}sceneId:\s*"[^"]+"/u,
    );
  });

  it("keeps snowflake and scene session records structurally distinct", () => {
    const sessionRoute = source(
      "app/api/projects/[projectId]/writing-assistant/session/route.ts",
    );

    expect(sessionRoute).toContain('scope === "snowflake"');
    expect(sessionRoute).toContain("createSnowflakeSessionId");
    expect(sessionRoute).toContain(
      'session.scope === "snowflake" && session.stageId === input.stageId',
    );
    expect(sessionRoute).toContain('scope: "snowflake"');
    expect(sessionRoute).toContain(
      'session.scope === "scene" && session.sceneId === input.sceneId',
    );
    expect(sessionRoute).toContain('scope: "scene"');
  });

  it("routes snowflake assistant requests through the snowflake prompt builder", () => {
    const assistantRoute = source(
      "app/api/projects/[projectId]/writing-assistant/route.ts",
    );

    expect(assistantRoute).toContain("prepareSnowflakeAssistantPrompt");
    expect(assistantRoute).toContain('payload.scope === "snowflake"');
    expect(assistantRoute).toContain("findSnowflakeSessionMessages");
    expect(assistantRoute).toContain("preparedPrompt.systemPrompt");
    expect(assistantRoute).toContain("preparedPrompt.userPrompt");
    expect(assistantRoute).toContain("prepareWritingAssistantPrompt");
  });
});
