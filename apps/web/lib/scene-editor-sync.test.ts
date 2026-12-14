import { describe, expect, it } from "vitest";

import {
  createSceneEditorSnapshot,
  shouldApplyIncomingSceneSnapshot,
} from "./scene-editor-sync";

describe("shouldApplyIncomingSceneSnapshot", () => {
  const previous = createSceneEditorSnapshot({
    id: "scene-1",
    title: "旧标题",
    context: "旧正文",
    richContent: "<p>旧正文</p>",
  });
  const regenerated = createSceneEditorSnapshot({
    id: "scene-1",
    title: "新标题",
    context: "新正文",
    richContent: "<p>新正文</p>",
  });

  it("applies regenerated prose when the editor still matches its loaded snapshot", () => {
    expect(
      shouldApplyIncomingSceneSnapshot({
        current: previous,
        incoming: regenerated,
        loaded: previous,
      }),
    ).toBe(true);
  });

  it("keeps an unsaved local draft when regenerated prose arrives", () => {
    expect(
      shouldApplyIncomingSceneSnapshot({
        current: { ...previous, plainText: "本地未保存正文" },
        incoming: regenerated,
        loaded: previous,
      }),
    ).toBe(false);
  });
});
