import { describe, expect, it, vi } from "vitest";

import {
  createGraphLayoutKey,
  loadGraphLayout,
  mergeGraphPositions,
  normalizeStoredGraphLayout,
  saveGraphLayout,
} from "./graph-layout-storage";

describe("createGraphLayoutKey", () => {
  it("creates a deterministic chapter layout key", () => {
    expect(createGraphLayoutKey("chapter", ["p1", "c1", "s1"])).toBe(
      "kaminoval:graph-layout:chapter:p1:c1:s1",
    );
  });

  it("normalizes and encodes the kind and every segment", () => {
    expect(createGraphLayoutKey(" Chapter/Graph ", ["p 1", "c/1", "\u96ea"])).toBe(
      "kaminoval:graph-layout:chapter%2Fgraph:p%201:c%2F1:%E9%9B%AA",
    );
  });
});

describe("normalizeStoredGraphLayout", () => {
  it("keeps only non-empty keys with finite numeric coordinates", () => {
    expect(
      normalizeStoredGraphLayout({
        "": { x: 1, y: 2 },
        good: { x: 12, y: 18 },
        infinity: { x: Number.POSITIVE_INFINITY, y: 2 },
        nan: { x: Number.NaN, y: 2 },
        null: null,
        stringCoordinate: { x: "12", y: 18 },
      }),
    ).toEqual({ good: { x: 12, y: 18 } });
  });

  it("returns an empty layout for non-record values", () => {
    expect(normalizeStoredGraphLayout(null)).toEqual({});
    expect(normalizeStoredGraphLayout("invalid")).toEqual({});
    expect(normalizeStoredGraphLayout([])).toEqual({});
  });

  it("rebuilds points without extra fields or shared references", () => {
    const inputPoint = { x: 12, y: 18, label: "discard me" };
    const normalized = normalizeStoredGraphLayout({ a: inputPoint });

    expect(normalized).toEqual({ a: { x: 12, y: 18 } });

    normalized.a.x = 99;
    expect(inputPoint.x).toBe(12);
  });
});

describe("mergeGraphPositions", () => {
  it("preserves current stored nodes, seeds new nodes by index, and removes stale nodes", () => {
    const stored = {
      current: { x: 10, y: 20 },
      stale: { x: 30, y: 40 },
    };
    const nodeIds = ["current", "new"];
    const seed = vi.fn((id: string, index: number) => ({
      x: id.length * 10,
      y: index * 100,
    }));

    expect(mergeGraphPositions(nodeIds, stored, seed)).toEqual({
      current: { x: 10, y: 20 },
      new: { x: 30, y: 100 },
    });
    expect(seed).toHaveBeenCalledOnce();
    expect(seed).toHaveBeenCalledWith("new", 1);
    expect(nodeIds).toEqual(["current", "new"]);
    expect(stored).toEqual({
      current: { x: 10, y: 20 },
      stale: { x: 30, y: 40 },
    });
  });

  it("treats prototype-like IDs as stored only when they are own properties", () => {
    const stored = Object.create(null) as Record<string, { x: number; y: number }>;
    stored["__proto__"] = { x: 10, y: 20 };
    stored["constructor"] = { x: 30, y: 40 };
    const seed = vi.fn((id: string, index: number) => ({ x: index, y: id.length }));

    expect(mergeGraphPositions(["__proto__", "constructor", "toString"], stored, seed)).toEqual(
      Object.fromEntries([
        ["__proto__", { x: 10, y: 20 }],
        ["constructor", { x: 30, y: 40 }],
        ["toString", { x: 2, y: 8 }],
      ]),
    );
    expect(seed).toHaveBeenCalledOnce();
    expect(seed).toHaveBeenCalledWith("toString", 2);
  });

  it("uses a finite fallback when seed returns invalid coordinates", () => {
    const seed = vi.fn(() => ({ x: Number.NaN, y: Number.POSITIVE_INFINITY }));

    expect(mergeGraphPositions(["new"], {}, seed)).toEqual({ new: { x: 0, y: 0 } });
  });

  it("uses a finite fallback when seed throws", () => {
    const seed = vi.fn((): { x: number; y: number } => {
      throw new Error("cannot seed");
    });

    expect(mergeGraphPositions(["new"], {}, seed)).toEqual({ new: { x: 0, y: 0 } });
  });

  it("deduplicates node IDs by first occurrence and seeds each new node once", () => {
    const seed = vi.fn((id: string, index: number) => ({ x: index, y: id.length }));

    expect(mergeGraphPositions(["a", "b", "a"], {}, seed)).toEqual({
      a: { x: 0, y: 1 },
      b: { x: 1, y: 1 },
    });
    expect(seed.mock.calls).toEqual([
      ["a", 0],
      ["b", 1],
    ]);
  });
});

describe("graph layout storage", () => {
  it("round-trips a normalized layout through injected storage", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    };

    saveGraphLayout(
      "layout-key",
      { a: { x: 4, y: 8 }, bad: { x: Number.NaN, y: 3 } },
      storage,
    );

    expect(loadGraphLayout("layout-key", storage)).toEqual({ a: { x: 4, y: 8 } });
  });

  it("ignores malformed JSON and storage access errors", () => {
    const malformedStorage = {
      getItem: () => "{bad-json",
      setItem: () => undefined,
    };
    const throwingStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };

    expect(loadGraphLayout("layout-key", malformedStorage)).toEqual({});
    expect(loadGraphLayout("layout-key", throwingStorage)).toEqual({});
    expect(() => saveGraphLayout("layout-key", { a: { x: 1, y: 2 } }, throwingStorage)).not.toThrow();
  });

  it("is safe when browser localStorage is unavailable", () => {
    expect(loadGraphLayout("layout-key")).toEqual({});
    expect(() => saveGraphLayout("layout-key", { a: { x: 1, y: 2 } })).not.toThrow();
  });
});
