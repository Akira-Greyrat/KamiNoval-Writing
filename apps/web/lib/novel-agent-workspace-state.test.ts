import { describe, expect, it } from "vitest";

interface TestWorkspaceState {
  error: string | null;
  isApplyingPatches: boolean;
  isPending: boolean;
  patchResult: object | null;
  response: object | null;
  taskMeta: object | null;
}

describe("novel agent workspace dismissal", () => {
  it("clears completed workspace state without disturbing unrelated state", async () => {
    const module = await import(
      "../app/projects/[projectId]/scenes/use-novel-agent"
    );
    const dismissNovelAgentWorkspaceState = (
      module as {
        dismissNovelAgentWorkspaceState?: (
          state: TestWorkspaceState,
        ) => TestWorkspaceState;
      }
    ).dismissNovelAgentWorkspaceState;
    const state = {
      error: "generation failed",
      isApplyingPatches: false,
      isPending: false,
      patchResult: { applied: 1 },
      response: { result: { options: [] } },
      taskMeta: { prompt: "continue" },
    };

    expect(dismissNovelAgentWorkspaceState).toBeTypeOf("function");
    expect(dismissNovelAgentWorkspaceState?.(state)).toEqual({
      error: null,
      isApplyingPatches: false,
      isPending: false,
      patchResult: null,
      response: null,
      taskMeta: null,
    });
  });

  it("does not clear a pending workspace", async () => {
    const module = await import(
      "../app/projects/[projectId]/scenes/use-novel-agent"
    );
    const dismissNovelAgentWorkspaceState = (
      module as {
        dismissNovelAgentWorkspaceState?: (
          state: TestWorkspaceState,
        ) => TestWorkspaceState;
      }
    ).dismissNovelAgentWorkspaceState;
    const pendingState = {
      error: null,
      isApplyingPatches: false,
      isPending: true,
      patchResult: { applied: 0 },
      response: { result: { options: [] } },
      taskMeta: { prompt: "continue" },
    };

    expect(dismissNovelAgentWorkspaceState).toBeTypeOf("function");
    expect(dismissNovelAgentWorkspaceState?.(pendingState)).toBe(pendingState);
  });

  it("does not clear a workspace while artifact patches are being applied", async () => {
    const { dismissNovelAgentWorkspaceState } = await import(
      "../app/projects/[projectId]/scenes/use-novel-agent"
    );
    const applyingState = {
      error: null,
      isApplyingPatches: true,
      isPending: false,
      patchResult: null,
      response: null,
      taskMeta: {
        contextManifest: [],
        prompt: "continue",
        taskType: "continue-scene" as const,
      },
    };

    expect(dismissNovelAgentWorkspaceState(applyingState)).toBe(applyingState);
  });
});

describe("novel agent workspace visibility", () => {
  it("stays visible while artifact patches are being applied", async () => {
    const module = await import(
      "../app/projects/[projectId]/scenes/use-novel-agent"
    );
    const hasVisibleNovelAgentWorkspace = (
      module as { hasVisibleNovelAgentWorkspace?: Function }
    ).hasVisibleNovelAgentWorkspace;

    expect(hasVisibleNovelAgentWorkspace).toBeTypeOf("function");
    expect(
      hasVisibleNovelAgentWorkspace?.({
        error: null,
        isApplyingPatches: true,
        isPending: false,
        patchResult: null,
        result: null,
      }),
    ).toBe(true);
  });

  it("stays visible for an artifact patch result", async () => {
    const module = await import(
      "../app/projects/[projectId]/scenes/use-novel-agent"
    );
    const hasVisibleNovelAgentWorkspace = (
      module as { hasVisibleNovelAgentWorkspace?: Function }
    ).hasVisibleNovelAgentWorkspace;

    expect(hasVisibleNovelAgentWorkspace).toBeTypeOf("function");
    expect(
      hasVisibleNovelAgentWorkspace?.({
        error: null,
        isApplyingPatches: false,
        isPending: false,
        patchResult: { applied: 1 },
        result: null,
      }),
    ).toBe(true);
  });
});

describe("novel agent option adoption", () => {
  it("selects only still-proposed patches for an option", async () => {
    const module = await import(
      "../app/projects/[projectId]/scenes/use-novel-agent"
    );
    const proposedNovelAgentOptionPatchIds = (
      module as { proposedNovelAgentOptionPatchIds?: Function }
    ).proposedNovelAgentOptionPatchIds;

    expect(proposedNovelAgentOptionPatchIds).toBeTypeOf("function");
    expect(
      proposedNovelAgentOptionPatchIds?.(
        { artifactPatchIds: ["proposed", "applied", "missing"] },
        [
          { id: "proposed", status: "proposed" },
          { id: "applied", status: "applied" },
        ],
      ),
    ).toEqual(["proposed"]);
  });

  it("keeps the workspace until option patches finish, then dismisses", async () => {
    const module = await import(
      "../app/projects/[projectId]/scenes/use-novel-agent"
    );
    const adoptNovelAgentOptionFlow = (
      module as { adoptNovelAgentOptionFlow?: Function }
    ).adoptNovelAgentOptionFlow;
    const events: string[] = [];
    let finishPatches!: (value: { applied: number }) => void;
    const patches = new Promise<{ applied: number }>((resolve) => {
      finishPatches = resolve;
    });

    expect(adoptNovelAgentOptionFlow).toBeTypeOf("function");
    const adoption = adoptNovelAgentOptionFlow?.({
      applyPatches: async () => {
        events.push("apply");
        return patches;
      },
      dismissWorkspace: () => events.push("dismiss"),
      draftText: "new paragraph",
      insertDraft: () => {
        events.push("insert");
        return true;
      },
      patchIds: ["patch-1"],
    });

    await Promise.resolve();
    expect(events).toEqual(["insert", "apply"]);

    finishPatches({ applied: 1 });
    await expect(adoption).resolves.toMatchObject({ status: "completed" });
    expect(events).toEqual(["insert", "apply", "dismiss"]);
  });

  it("keeps the workspace visible when option patch application fails", async () => {
    const module = await import(
      "../app/projects/[projectId]/scenes/use-novel-agent"
    );
    const adoptNovelAgentOptionFlow = (
      module as { adoptNovelAgentOptionFlow?: Function }
    ).adoptNovelAgentOptionFlow;
    let dismissed = false;
    const error = new Error("patch failed");

    expect(adoptNovelAgentOptionFlow).toBeTypeOf("function");
    await expect(
      adoptNovelAgentOptionFlow?.({
        applyPatches: async () => {
          throw error;
        },
        dismissWorkspace: () => {
          dismissed = true;
        },
        draftText: "new paragraph",
        insertDraft: () => true,
        patchIds: ["patch-1"],
      }),
    ).resolves.toEqual({ error, status: "patch-failed" });
    expect(dismissed).toBe(false);
  });

  it("retries failed option patches without inserting the same draft twice", async () => {
    const module = await import(
      "../app/projects/[projectId]/scenes/use-novel-agent"
    );
    const adoptNovelAgentOptionFlow = (
      module as { adoptNovelAgentOptionFlow?: Function }
    ).adoptNovelAgentOptionFlow;
    let draftWasInserted = false;
    let insertCalls = 0;
    let patchCalls = 0;
    let dismissCalls = 0;
    const runAdoption = () =>
      adoptNovelAgentOptionFlow?.({
        applyPatches: async () => {
          patchCalls += 1;
          if (patchCalls === 1) {
            throw new Error("patch failed");
          }
          return { applied: 1 };
        },
        dismissWorkspace: () => {
          dismissCalls += 1;
        },
        draftAlreadyInserted: draftWasInserted,
        draftText: "new paragraph",
        insertDraft: () => {
          insertCalls += 1;
          return true;
        },
        markDraftInserted: () => {
          draftWasInserted = true;
        },
        patchIds: ["patch-1"],
      });

    expect(adoptNovelAgentOptionFlow).toBeTypeOf("function");
    await expect(runAdoption()).resolves.toMatchObject({ status: "patch-failed" });
    expect({ dismissCalls, insertCalls, patchCalls }).toEqual({
      dismissCalls: 0,
      insertCalls: 1,
      patchCalls: 1,
    });

    await expect(runAdoption()).resolves.toMatchObject({ status: "completed" });
    expect({ dismissCalls, insertCalls, patchCalls }).toEqual({
      dismissCalls: 1,
      insertCalls: 1,
      patchCalls: 2,
    });
  });

  it("inserts and dismisses immediately when the option has no patches", async () => {
    const module = await import(
      "../app/projects/[projectId]/scenes/use-novel-agent"
    );
    const adoptNovelAgentOptionFlow = (
      module as { adoptNovelAgentOptionFlow?: Function }
    ).adoptNovelAgentOptionFlow;
    const events: string[] = [];

    expect(adoptNovelAgentOptionFlow).toBeTypeOf("function");
    await expect(
      adoptNovelAgentOptionFlow?.({
        applyPatches: async () => {
          events.push("apply");
          return {};
        },
        dismissWorkspace: () => events.push("dismiss"),
        draftText: "new paragraph",
        insertDraft: () => {
          events.push("insert");
          return true;
        },
        patchIds: [],
      }),
    ).resolves.toEqual({ patchResult: null, status: "completed" });
    expect(events).toEqual(["insert", "dismiss"]);
  });
});
