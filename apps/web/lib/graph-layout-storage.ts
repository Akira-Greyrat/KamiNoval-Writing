export interface GraphPoint {
  x: number;
  y: number;
}

interface GraphLayoutStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): unknown;
}

type GraphLayout = Record<string, GraphPoint>;

const FALLBACK_GRAPH_POINT: GraphPoint = { x: 0, y: 0 };

function isFiniteGraphPoint(value: unknown): value is GraphPoint {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }

  const point = value as Partial<GraphPoint>;
  return (
    typeof point.x === "number" &&
    Number.isFinite(point.x) &&
    typeof point.y === "number" &&
    Number.isFinite(point.y)
  );
}

function resolveStorage(storage?: GraphLayoutStorage): GraphLayoutStorage | undefined {
  if (storage) {
    return storage;
  }

  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function createGraphLayoutKey(kind: string, segments: string[]): string {
  const normalizedKind = encodeURIComponent(kind.trim().toLowerCase());
  return [
    "kaminoval",
    "graph-layout",
    normalizedKind,
    ...segments.map((segment) => encodeURIComponent(segment)),
  ].join(":");
}

export function normalizeStoredGraphLayout(value: unknown): GraphLayout {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  const points: Array<[string, GraphPoint]> = [];
  for (const [id, point] of Object.entries(value)) {
    if (id && isFiniteGraphPoint(point)) {
      points.push([id, { x: point.x, y: point.y }]);
    }
  }

  return Object.fromEntries(points);
}

export function mergeGraphPositions(
  nodeIds: readonly string[],
  stored: Readonly<GraphLayout>,
  seed: (id: string, index: number) => GraphPoint,
): GraphLayout {
  const normalizedStored = normalizeStoredGraphLayout(stored);
  const seen = new Set<string>();

  const uniqueNodes = nodeIds.flatMap((id, index) => {
    if (seen.has(id)) {
      return [];
    }

    seen.add(id);
    return [{ id, index }];
  });

  return Object.fromEntries(
    uniqueNodes.map(({ id, index }) => {
      let point: GraphPoint;
      if (Object.hasOwn(normalizedStored, id)) {
        point = normalizedStored[id];
      } else {
        try {
          const seeded = seed(id, index);
          point = isFiniteGraphPoint(seeded) ? seeded : FALLBACK_GRAPH_POINT;
        } catch {
          point = FALLBACK_GRAPH_POINT;
        }
      }

      return [id, { x: point.x, y: point.y }];
    }),
  );
}

export function loadGraphLayout(key: string, storage?: GraphLayoutStorage): GraphLayout {
  try {
    const serialized = resolveStorage(storage)?.getItem(key);
    return serialized ? normalizeStoredGraphLayout(JSON.parse(serialized)) : {};
  } catch {
    return {};
  }
}

export function saveGraphLayout(
  key: string,
  layout: Readonly<GraphLayout>,
  storage?: GraphLayoutStorage,
): void {
  try {
    resolveStorage(storage)?.setItem(key, JSON.stringify(normalizeStoredGraphLayout(layout)));
  } catch {
    // Layout persistence is best-effort and must never interrupt graph rendering.
  }
}
