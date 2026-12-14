"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from "react";

import type {
  NarrativeMapDocument,
  NarrativeMapLabel,
  NarrativeMapLayer,
  NarrativeMapMarker,
  NarrativeMapPoint,
  NarrativeMapRegion,
  NarrativeMapRoute,
} from "@kaminoval/domain";

import { SettingsSelect } from "../../../../components/ui/settings-controls";

interface MapLocationOption {
  id: string;
  name: string;
}

interface NarrativeMapEditorProps {
  imagePath: string;
  locations: MapLocationOption[];
  mapDocument: NarrativeMapDocument;
  projectId: string;
  projectName: string;
}

type MapMode = "select" | "pan" | "marker" | "region" | "route" | "label";

interface MarkerEditorValue {
  label: string;
  linkedLocationId: string;
}

interface DraftMarker extends MarkerEditorValue {
  position: NarrativeMapPoint;
}

interface DraftLabel {
  label: string;
  position: NarrativeMapPoint;
  color: string;
  fontSize: number;
  fontWeight: "normal" | "bold";
  fontStyle: "normal" | "italic";
  fontFamily: "Inter" | "Serif" | "Mono";
  textAlign: "left" | "center" | "right";
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const MAP_LAYER_DEFAULTS: NarrativeMapLayer[] = [
  {
    id: "map-markers",
    kind: "markers",
    locked: false,
    name: "地点标记",
    visible: true,
  },
  {
    id: "map-regions",
    kind: "regions",
    locked: false,
    name: "区域",
    visible: true,
  },
  {
    id: "map-routes",
    kind: "routes",
    locked: false,
    name: "路线",
    visible: true,
  },
  {
    id: "map-labels",
    kind: "labels",
    locked: false,
    name: "文字标签",
    visible: true,
  },
];

function completeMapLayers(current: NarrativeMapLayer[]) {
  return [
    ...current,
    ...MAP_LAYER_DEFAULTS.filter(
      (fallback) => !current.some((layer) => layer.kind === fallback.kind),
    ),
  ];
}

function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function roundPoint(point: NarrativeMapPoint): NarrativeMapPoint {
  return {
    x: Number(clamp(point.x).toFixed(5)),
    y: Number(clamp(point.y).toFixed(5)),
  };
}

function formatZoom(zoom: number) {
  return `${Math.round(zoom * 100)}%`;
}

function pointDistance(a: NarrativeMapPoint, b: NarrativeMapPoint) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function regionCentroid(region: NarrativeMapRegion): NarrativeMapPoint {
  const total = region.points.reduce(
    (sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y }),
    { x: 0, y: 0 },
  );
  return roundPoint({
    x: total.x / region.points.length,
    y: total.y / region.points.length,
  });
}

function regionLabelPosition(region: NarrativeMapRegion) {
  return region.labelPosition ?? regionCentroid(region);
}

function transformRegionPoints(
  region: NarrativeMapRegion,
  transformPoint: (
    point: NarrativeMapPoint,
    center: NarrativeMapPoint,
  ) => NarrativeMapPoint,
) {
  const center = regionCentroid(region);
  return region.points.map((point) =>
    roundPoint(transformPoint(point, center)),
  );
}

function splitRegionTags(value: string) {
  return value
    .split(/[,，]/u)
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 20);
}

function MapToolIcon({
  kind,
}: {
  kind: "select" | "region" | "label" | "background" | "layers";
}) {
  if (kind === "select") {
    return (
      <svg viewBox="0 0 24 24">
        <path d="M5 3l14 8-6 2-3 6L5 3z" />
      </svg>
    );
  }
  if (kind === "region") {
    return (
      <svg viewBox="0 0 24 24">
        <path d="M5 7l6-3 7 4-2 9-8 2-3-6z" />
        <circle cx="5" cy="7" r="1.7" />
        <circle cx="11" cy="4" r="1.7" />
        <circle cx="18" cy="8" r="1.7" />
        <circle cx="16" cy="17" r="1.7" />
        <circle cx="8" cy="19" r="1.7" />
      </svg>
    );
  }
  if (kind === "label") {
    return (
      <svg viewBox="0 0 24 24">
        <path d="M5 5h14M12 5v14M8 19h8" />
      </svg>
    );
  }
  if (kind === "background") {
    return (
      <svg viewBox="0 0 24 24">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="8" cy="9" r="1.5" />
        <path d="M4 17l5-5 3 3 3-4 5 6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24">
      <path d="M12 3l9 5-9 5-9-5 9-5zM3 12l9 5 9-5M3 16l9 5 9-5" />
    </svg>
  );
}

type MapContextIconKind =
  | "fit"
  | "layers"
  | "link"
  | "move"
  | "palette"
  | "reset"
  | "rotate"
  | "scale"
  | "target"
  | "trash"
  | "zoom-in"
  | "zoom-out";

function MapContextIcon({ kind }: { kind: MapContextIconKind }) {
  if (kind === "link")
    return (
      <svg viewBox="0 0 24 24">
        <path d="M9.5 14.5l5-5M7 17H5a4 4 0 010-8h4M17 7h2a4 4 0 010 8h-4" />
      </svg>
    );
  if (kind === "move")
    return (
      <svg viewBox="0 0 24 24">
        <path d="M12 3v18M3 12h18M12 3L9.5 5.5M12 3l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5" />
      </svg>
    );
  if (kind === "rotate")
    return (
      <svg viewBox="0 0 24 24">
        <path d="M19 8V3m0 5h-5M18.2 8A7.5 7.5 0 105 17.5" />
      </svg>
    );
  if (kind === "scale")
    return (
      <svg viewBox="0 0 24 24">
        <path d="M9 4H4v5M15 20h5v-5M4 9l6-6M20 15l-6 6" />
      </svg>
    );
  if (kind === "target")
    return (
      <svg viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="8" />
        <circle cx="12" cy="12" r="2" />
      </svg>
    );
  if (kind === "palette")
    return (
      <svg viewBox="0 0 24 24">
        <path d="M12 3a9 9 0 100 18h1.2a2 2 0 001.2-3.6l-.5-.4a1.5 1.5 0 01.9-2.7H17A4 4 0 0021 10c0-4-4-7-9-7z" />
        <circle cx="7.5" cy="10" r="1" />
        <circle cx="10" cy="6.8" r="1" />
        <circle cx="14" cy="7" r="1" />
        <circle cx="17" cy="10" r="1" />
      </svg>
    );
  if (kind === "layers") return <MapToolIcon kind="layers" />;
  if (kind === "trash")
    return (
      <svg viewBox="0 0 24 24">
        <path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" />
      </svg>
    );
  if (kind === "zoom-in")
    return (
      <svg viewBox="0 0 24 24">
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6" />
      </svg>
    );
  if (kind === "zoom-out")
    return (
      <svg viewBox="0 0 24 24">
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="M15.5 15.5L21 21M7.5 10.5h6" />
      </svg>
    );
  if (kind === "fit")
    return (
      <svg viewBox="0 0 24 24">
        <path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" />
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24">
      <path d="M4 4h7l8 8-7 7-8-8V4z" />
      <circle cx="8" cy="8" r="1.2" />
    </svg>
  );
}

const MAP_TEXT_FONT_OPTIONS = [
  { label: "Inter", value: "Inter" },
  { label: "衬线", value: "Serif" },
  { label: "等宽", value: "Mono" },
];

const MAP_TEXT_SIZE_OPTIONS = [
  { label: "S", value: "20" },
  { label: "M", value: "32" },
  { label: "L", value: "48" },
  { label: "XL", value: "64" },
];

function mapTextFontStack(fontFamily: NarrativeMapLabel["fontFamily"]) {
  if (fontFamily === "Serif") return 'Georgia, "Times New Roman", serif';
  if (fontFamily === "Mono") return '"SFMono-Regular", Consolas, monospace';
  return 'Inter, "Noto Sans SC", "Microsoft YaHei", sans-serif';
}

function mapTextSizeValue(fontSize = 32) {
  return MAP_TEXT_SIZE_OPTIONS.reduce((closest, option) =>
    Math.abs(Number(option.value) - fontSize) <
    Math.abs(Number(closest.value) - fontSize)
      ? option
      : closest,
  ).value;
}

export function NarrativeMapEditor({
  imagePath,
  locations,
  mapDocument,
  projectId,
  projectName,
}: NarrativeMapEditorProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const panDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    panX: number;
    panY: number;
  } | null>(null);
  const markerDragRef = useRef<{
    id: string;
    moved: boolean;
    pointerId: number;
    position: NarrativeMapPoint;
  } | null>(null);
  const regionLabelDragRef = useRef<{
    id: string;
    moved: boolean;
    pointerId: number;
    position: NarrativeMapPoint;
  } | null>(null);
  const labelDragRef = useRef<{
    id: string;
    moved: boolean;
    pointerId: number;
    position: NarrativeMapPoint;
  } | null>(null);
  const regionTransformDragRef = useRef<{
    id: string;
    labelPosition: NarrativeMapPoint;
    moved: boolean;
    pointerId: number;
    points: NarrativeMapPoint[];
    resultLabelPosition: NarrativeMapPoint;
    resultPoints: NarrativeMapPoint[];
    start: NarrativeMapPoint;
  } | null>(null);
  const regionScaleDragRef = useRef<{
    center: NarrativeMapPoint;
    id: string;
    moved: boolean;
    pointerId: number;
    points: NarrativeMapPoint[];
    resultPoints: NarrativeMapPoint[];
    startClientY: number;
  } | null>(null);
  const interactionFrameRef = useRef<number | null>(null);
  const pendingInteractionUpdatesRef = useRef(new Map<string, () => void>());

  const [mode, setMode] = useState<MapMode>("select");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 });
  const [markers, setMarkers] = useState(mapDocument.markers);
  const [regions, setRegions] = useState(mapDocument.regions);
  const [routes, setRoutes] = useState(mapDocument.routes);
  const [labels, setLabels] = useState(mapDocument.labels);
  const [layers, setLayers] = useState(() =>
    completeMapLayers(mapDocument.layers),
  );
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(null);
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [selectedLabelId, setSelectedLabelId] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftMarker | null>(null);
  const [draftRegionPoints, setDraftRegionPoints] = useState<
    NarrativeMapPoint[]
  >([]);
  const [draftPointer, setDraftPointer] = useState<NarrativeMapPoint | null>(
    null,
  );
  const [draftRoutePoints, setDraftRoutePoints] = useState<NarrativeMapPoint[]>(
    [],
  );
  const [draftLabel, setDraftLabel] = useState<DraftLabel | null>(null);
  const [layersOpen, setLayersOpen] = useState(false);
  const [regionOptionsOpen, setRegionOptionsOpen] = useState(false);
  const [editorValue, setEditorValue] = useState<MarkerEditorValue>({
    label: "",
    linkedLocationId: "",
  });
  const [status, setStatus] = useState<{
    kind: "idle" | "busy" | "error" | "success";
    message: string;
  }>({
    kind: "idle",
    message: imagePath
      ? "拖动画布平移，滚轮缩放；使用区域与文字工具编辑地图。"
      : "上传底图后即可绘制区域并添加文字。",
  });

  function scheduleInteractionUpdate(key: string, update: () => void) {
    pendingInteractionUpdatesRef.current.set(key, update);

    if (interactionFrameRef.current !== null) {
      return;
    }

    interactionFrameRef.current = window.requestAnimationFrame(() => {
      interactionFrameRef.current = null;
      const updates = [...pendingInteractionUpdatesRef.current.values()];
      pendingInteractionUpdatesRef.current.clear();
      updates.forEach((pendingUpdate) => pendingUpdate());
    });
  }

  useEffect(
    () => () => {
      if (interactionFrameRef.current !== null) {
        window.cancelAnimationFrame(interactionFrameRef.current);
      }
      pendingInteractionUpdatesRef.current.clear();
    },
    [],
  );

  const selectedMarker =
    markers.find((marker) => marker.id === selectedMarkerId) ?? null;
  const selectedRegion =
    regions.find((region) => region.id === selectedRegionId) ?? null;
  const selectedLabel =
    labels.find((label) => label.id === selectedLabelId) ?? null;
  const draftRegionClosable = Boolean(
    draftPointer &&
    draftRegionPoints.length >= 3 &&
    pointDistance(draftPointer, draftRegionPoints[0]!) <= 0.035,
  );
  const draftRegionPreview = draftPointer
    ? [
        ...draftRegionPoints,
        draftRegionClosable ? draftRegionPoints[0]! : draftPointer,
      ]
    : draftRegionPoints;
  const locationOptions = useMemo(
    () => [
      { label: "不关联地点档案", value: "__none__" },
      ...locations.map((location) => ({
        label: location.name,
        value: location.id,
      })),
    ],
    [locations],
  );

  const fittedSceneSize = useMemo(() => {
    if (
      !viewportSize.width ||
      !viewportSize.height ||
      !imageSize.width ||
      !imageSize.height
    ) {
      return { width: 0, height: 0 };
    }

    const padding = viewportSize.width < 640 ? 24 : 48;
    const fitScale = Math.min(
      (viewportSize.width - padding) / imageSize.width,
      (viewportSize.height - padding) / imageSize.height,
    );

    return {
      width: imageSize.width * fitScale,
      height: imageSize.height * fitScale,
    };
  }, [imageSize, viewportSize]);

  useEffect(() => {
    setMarkers(mapDocument.markers);
  }, [mapDocument.markers]);

  useEffect(() => {
    setRegions(mapDocument.regions);
    setRoutes(mapDocument.routes);
    setLabels(mapDocument.labels);
    setLayers(completeMapLayers(mapDocument.layers));
  }, [
    mapDocument.labels,
    mapDocument.layers,
    mapDocument.regions,
    mapDocument.routes,
  ]);

  useEffect(() => {
    setRegionOptionsOpen(false);
  }, [selectedRegionId]);

  useEffect(() => {
    if (!selectedMarker) {
      return;
    }

    setEditorValue({
      label: selectedMarker.label,
      linkedLocationId: selectedMarker.linkedLocationId ?? "",
    });
  }, [selectedMarker]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) {
      return;
    }

    const updateSize = () => {
      const rect = viewport.getBoundingClientRect();
      setViewportSize({ width: rect.width, height: rect.height });
    };
    const observer = new ResizeObserver(updateSize);
    observer.observe(viewport);
    updateSize();

    return () => observer.disconnect();
  }, [imagePath]);

  useEffect(() => {
    const image = imageRef.current;
    if (image?.complete && image.naturalWidth && image.naturalHeight) {
      setImageSize({
        height: image.naturalHeight,
        width: image.naturalWidth,
      });
    }
  }, [imagePath]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      if (event.key === "Escape") {
        setDraft(null);
        setDraftLabel(null);
        setDraftRegionPoints([]);
        setDraftRoutePoints([]);
        setDraftPointer(null);
        setSelectedMarkerId(null);
        setSelectedRegionId(null);
        setSelectedLabelId(null);
        setMode("select");
      } else if (event.key === "+" || event.key === "=") {
        setZoom((current) => clamp(current + 0.2, MIN_ZOOM, MAX_ZOOM));
      } else if (event.key === "-") {
        setZoom((current) => clamp(current - 0.2, MIN_ZOOM, MAX_ZOOM));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const apiUrl = `/api/projects/${encodeURIComponent(projectId)}/map/markers`;

  const updateMarkerLocally = useCallback(
    (markerId: string, updates: Partial<NarrativeMapMarker>) => {
      setMarkers((current) =>
        current.map((marker) =>
          marker.id === markerId ? { ...marker, ...updates } : marker,
        ),
      );
    },
    [],
  );

  async function patchMarker(
    markerId: string,
    updates: Partial<
      Pick<NarrativeMapMarker, "label" | "linkedLocationId" | "position">
    >,
    quiet = false,
  ) {
    if (!quiet) {
      setStatus({ kind: "busy", message: "正在保存地图标记…" });
    }

    try {
      const response = await fetch(apiUrl, {
        body: JSON.stringify({ markerId, ...updates }),
        headers: { "Content-Type": "application/json" },
        method: "PATCH",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        marker?: NarrativeMapMarker;
      } | null;

      if (!response.ok || !payload?.marker) {
        throw new Error(payload?.error ?? "保存地图标记失败。");
      }

      updateMarkerLocally(markerId, payload.marker);
      if (!quiet) {
        setStatus({ kind: "success", message: "地图标记已保存。" });
      }
      return payload.marker;
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "保存地图标记失败。",
      });
      return null;
    }
  }

  function resetView() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setStatus({ kind: "idle", message: "地图已适配到当前窗口。" });
  }

  function zoomAt(nextZoom: number, clientX?: number, clientY?: number) {
    const viewport = viewportRef.current;
    const normalizedZoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);

    if (!viewport || clientX === undefined || clientY === undefined) {
      setZoom(normalizedZoom);
      return;
    }

    const rect = viewport.getBoundingClientRect();
    const cursor = {
      x: clientX - rect.left - rect.width / 2,
      y: clientY - rect.top - rect.height / 2,
    };
    const ratio = normalizedZoom / zoom;
    setPan((current) => ({
      x: cursor.x - (cursor.x - current.x) * ratio,
      y: cursor.y - (cursor.y - current.y) * ratio,
    }));
    setZoom(normalizedZoom);
  }

  function handleWheel(event: ReactWheelEvent<HTMLDivElement>) {
    if (!imagePath) {
      return;
    }

    event.preventDefault();
    const factor = Math.exp(-event.deltaY * 0.0014);
    zoomAt(zoom * factor, event.clientX, event.clientY);
  }

  function handleViewportPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!imagePath || !["select", "pan"].includes(mode) || event.button !== 0) {
      return;
    }

    panDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleViewportPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (mode === "region" || mode === "route") {
      const point = pointFromClient(event.clientX, event.clientY);
      scheduleInteractionUpdate("draft-pointer", () => setDraftPointer(point));
    }
    const drag = panDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }

    const nextPan = {
      x: drag.panX + event.clientX - drag.startX,
      y: drag.panY + event.clientY - drag.startY,
    };
    scheduleInteractionUpdate("pan", () => setPan(nextPan));
  }

  function handleViewportPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (panDragRef.current?.pointerId === event.pointerId) {
      panDragRef.current = null;
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function pointFromClient(clientX: number, clientY: number) {
    const rect = sceneRef.current?.getBoundingClientRect();
    if (
      !rect ||
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }

    return roundPoint({
      x: (clientX - rect.left) / rect.width,
      y: (clientY - rect.top) / rect.height,
    });
  }

  function handleMapClick(event: ReactPointerEvent<HTMLDivElement>) {
    if (mode === "select") {
      setSelectedMarkerId(null);
      setSelectedRegionId(null);
      setSelectedLabelId(null);
      return;
    }
    if (
      !["marker", "region", "route", "label"].includes(mode) ||
      markerDragRef.current
    ) {
      return;
    }

    const position = pointFromClient(event.clientX, event.clientY);
    if (!position) {
      setStatus({
        kind: "error",
        message: "请在清晰底图范围内放置地点标记。",
      });
      return;
    }

    setSelectedMarkerId(null);
    setSelectedRegionId(null);
    setSelectedLabelId(null);

    if (mode === "region") {
      if (
        draftRegionPoints.length >= 3 &&
        pointDistance(position, draftRegionPoints[0]!) <= 0.035
      ) {
        void finishRegion(draftRegionPoints);
        return;
      }
      setDraftRegionPoints((current) => [...current, position]);
      setStatus({
        kind: "idle",
        message: "移动鼠标预览边界；返回绿色起点即可闭合区域。",
      });
      return;
    }

    if (mode === "route") {
      setDraftRoutePoints((current) => [...current, position]);
      setStatus({
        kind: "idle",
        message: "继续点击添加路线节点；至少两个节点后即可完成路线。",
      });
      return;
    }

    if (mode === "label") {
      if (draftLabel) {
        if (draftLabel.label.trim()) void saveDraftLabel();
        return;
      }
      setDraftLabel({
        label: "",
        position,
        color: "#ffffff",
        fontSize: 48,
        fontWeight: "normal",
        fontStyle: "normal",
        fontFamily: "Inter",
        textAlign: "center",
      });
      setStatus({
        kind: "idle",
        message: "填写地图标签名称，然后保存。",
      });
      return;
    }

    setDraft({ label: "", linkedLocationId: "", position });
    setStatus({
      kind: "idle",
      message: "填写名称或关联已有地点档案，然后保存标记。",
    });
  }

  function buildMapDocument(
    updates: Partial<NarrativeMapDocument> = {},
  ): NarrativeMapDocument {
    return {
      ...mapDocument,
      imagePath,
      markers,
      regions,
      routes,
      labels,
      layers,
      ...updates,
      modifiedAt: new Date().toISOString(),
    };
  }

  async function persistMapDocument(
    next: NarrativeMapDocument,
    successMessage: string,
  ) {
    setStatus({ kind: "busy", message: "正在保存地图图层…" });
    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/map`,
        {
          body: JSON.stringify({ mapDocument: next }),
          headers: { "Content-Type": "application/json" },
          method: "PUT",
        },
      );
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        mapDocument?: NarrativeMapDocument;
      } | null;
      if (!response.ok || !payload?.mapDocument) {
        throw new Error(payload?.error ?? "保存地图图层失败。");
      }
      setMarkers(payload.mapDocument.markers);
      setRegions(payload.mapDocument.regions);
      setRoutes(payload.mapDocument.routes);
      setLabels(payload.mapDocument.labels);
      setLayers(payload.mapDocument.layers);
      setStatus({ kind: "success", message: successMessage });
      return payload.mapDocument;
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "保存地图图层失败。",
      });
      return null;
    }
  }

  async function finishRegion(points = draftRegionPoints) {
    if (points.length < 3) {
      setStatus({ kind: "error", message: "区域至少需要三个顶点。" });
      return;
    }
    const region: NarrativeMapRegion = {
      id: `map_region_${Date.now().toString(36)}`,
      label: "",
      points,
      fill: "#ef4f5f",
      opacity: 0.28,
      tags: [],
      labelPosition: regionCentroid({
        id: "draft",
        label: "",
        points,
        fill: "#ef4f5f",
      }),
    };
    const nextRegions = [...regions, region];
    setRegions(nextRegions);
    setDraftRegionPoints([]);
    setDraftPointer(null);
    setMode("select");
    setSelectedRegionId(region.id);
    await persistMapDocument(
      buildMapDocument({ regions: nextRegions }),
      "地图区域已保存。",
    );
  }

  async function finishRoute() {
    if (draftRoutePoints.length < 2) {
      setStatus({ kind: "error", message: "路线至少需要两个节点。" });
      return;
    }
    const route: NarrativeMapRoute = {
      id: `map_route_${Date.now().toString(36)}`,
      label: `路线 ${routes.length + 1}`,
      points: draftRoutePoints,
      stroke: "#38bdf8",
    };
    const nextRoutes = [...routes, route];
    setRoutes(nextRoutes);
    setDraftRoutePoints([]);
    setMode("select");
    await persistMapDocument(
      buildMapDocument({ routes: nextRoutes }),
      "地图路线已保存。",
    );
  }

  async function saveDraftLabel() {
    if (!draftLabel) return;
    const label: NarrativeMapLabel = {
      id: `map_label_${Date.now().toString(36)}`,
      label: draftLabel.label.trim() || "未命名标签",
      position: draftLabel.position,
      color: draftLabel.color,
      fontSize: draftLabel.fontSize,
      fontWeight: draftLabel.fontWeight,
      fontStyle: draftLabel.fontStyle,
      fontFamily: draftLabel.fontFamily,
      textAlign: draftLabel.textAlign,
    };
    const nextLabels = [...labels, label];
    setLabels(nextLabels);
    setDraftLabel(null);
    setMode("select");
    setSelectedLabelId(label.id);
    await persistMapDocument(
      buildMapDocument({ labels: nextLabels }),
      "地图标签已保存。",
    );
  }

  async function toggleLayer(layer: NarrativeMapLayer) {
    const nextLayers = layers.map((item) =>
      item.id === layer.id ? { ...item, visible: !item.visible } : item,
    );
    setLayers(nextLayers);
    await persistMapDocument(
      buildMapDocument({ layers: nextLayers }),
      `${layer.name}图层已${layer.visible ? "隐藏" : "显示"}。`,
    );
  }

  async function toggleLayerLock(layer: NarrativeMapLayer) {
    const nextLayers = layers.map((item) =>
      item.id === layer.id ? { ...item, locked: !item.locked } : item,
    );
    setLayers(nextLayers);
    if (!layer.locked && mode === layer.kind.replace(/s$/u, "")) {
      chooseMode("select");
    }
    await persistMapDocument(
      buildMapDocument({ layers: nextLayers }),
      `${layer.name}图层已${layer.locked ? "解锁" : "锁定"}。`,
    );
  }

  async function deleteRegion(region: NarrativeMapRegion) {
    if (!window.confirm(`删除地图区域“${region.label}”？`)) return;
    const nextRegions = regions.filter((item) => item.id !== region.id);
    setRegions(nextRegions);
    setSelectedRegionId(null);
    await persistMapDocument(
      buildMapDocument({ regions: nextRegions }),
      "地图区域已删除。",
    );
  }

  async function deleteLabel(label: NarrativeMapLabel) {
    if (!window.confirm(`删除地图标签“${label.label}”？`)) return;
    const nextLabels = labels.filter((item) => item.id !== label.id);
    setLabels(nextLabels);
    setSelectedLabelId(null);
    await persistMapDocument(
      buildMapDocument({ labels: nextLabels }),
      "地图标签已删除。",
    );
  }

  async function deleteRoute(route: NarrativeMapRoute) {
    if (!window.confirm(`删除地图路线“${route.label}”？`)) return;
    const nextRoutes = routes.filter((item) => item.id !== route.id);
    setRoutes(nextRoutes);
    await persistMapDocument(
      buildMapDocument({ routes: nextRoutes }),
      "地图路线已删除。",
    );
  }

  function updateRegionLocally(
    regionId: string,
    updates: Partial<NarrativeMapRegion>,
  ) {
    setRegions((current) =>
      current.map((region) =>
        region.id === regionId ? { ...region, ...updates } : region,
      ),
    );
  }

  async function persistRegionChanges(
    regionId: string,
    updates: Partial<NarrativeMapRegion>,
    message = "地图区域已更新。",
  ) {
    const nextRegions = regions.map((region) =>
      region.id === regionId ? { ...region, ...updates } : region,
    );
    setRegions(nextRegions);
    await persistMapDocument(
      buildMapDocument({ regions: nextRegions }),
      message,
    );
  }

  function updateLabelLocally(
    labelId: string,
    updates: Partial<NarrativeMapLabel>,
  ) {
    setLabels((current) =>
      current.map((label) =>
        label.id === labelId ? { ...label, ...updates } : label,
      ),
    );
  }

  async function persistLabelChanges(
    labelId: string,
    updates: Partial<NarrativeMapLabel>,
    message = "地图文字已更新。",
  ) {
    const nextLabels = labels.map((label) =>
      label.id === labelId ? { ...label, ...updates } : label,
    );
    setLabels(nextLabels);
    await persistMapDocument(buildMapDocument({ labels: nextLabels }), message);
  }

  function handleRegionLabelPointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    region: NarrativeMapRegion,
  ) {
    if (event.button !== 0 || mode !== "select" || layerLocked("regions"))
      return;
    event.stopPropagation();
    const position = regionLabelPosition(region);
    regionLabelDragRef.current = {
      id: region.id,
      moved: false,
      pointerId: event.pointerId,
      position,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedRegionId(region.id);
    setSelectedLabelId(null);
    setSelectedMarkerId(null);
  }

  function handleRegionLabelPointerMove(
    event: ReactPointerEvent<HTMLButtonElement>,
  ) {
    const drag = regionLabelDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const position = pointFromClient(event.clientX, event.clientY);
    if (!position) return;
    drag.moved = true;
    drag.position = position;
    scheduleInteractionUpdate("region-label", () =>
      updateRegionLocally(drag.id, { labelPosition: position }),
    );
  }

  function handleRegionLabelPointerUp(
    event: ReactPointerEvent<HTMLButtonElement>,
  ) {
    const drag = regionLabelDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    regionLabelDragRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
    event.stopPropagation();
    if (drag.moved) {
      void persistRegionChanges(
        drag.id,
        { labelPosition: drag.position },
        "区域名称位置已保存。",
      );
    }
  }

  function handleLabelPointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    label: NarrativeMapLabel,
  ) {
    if (event.button !== 0 || mode !== "select" || layerLocked("labels"))
      return;
    event.stopPropagation();
    labelDragRef.current = {
      id: label.id,
      moved: false,
      pointerId: event.pointerId,
      position: label.position,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedLabelId(label.id);
    setSelectedRegionId(null);
    setSelectedMarkerId(null);
  }

  function handleLabelPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = labelDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const position = pointFromClient(event.clientX, event.clientY);
    if (!position) return;
    drag.moved = true;
    drag.position = position;
    scheduleInteractionUpdate("label", () =>
      updateLabelLocally(drag.id, { position }),
    );
  }

  function handleLabelPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = labelDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    labelDragRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
    event.stopPropagation();
    if (drag.moved) {
      void persistLabelChanges(
        drag.id,
        { position: drag.position },
        "文字位置已保存。",
      );
    }
  }

  function handleRegionMovePointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    region: NarrativeMapRegion,
  ) {
    if (event.button !== 0 || layerLocked("regions")) return;
    const start = pointFromClient(event.clientX, event.clientY);
    if (!start) return;
    event.preventDefault();
    event.stopPropagation();
    regionTransformDragRef.current = {
      id: region.id,
      labelPosition: regionLabelPosition(region),
      moved: false,
      pointerId: event.pointerId,
      points: region.points,
      resultLabelPosition: regionLabelPosition(region),
      resultPoints: region.points,
      start,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleRegionMovePointerMove(
    event: ReactPointerEvent<HTMLButtonElement>,
  ) {
    const drag = regionTransformDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const current = pointFromClient(event.clientX, event.clientY);
    if (!current) return;
    const delta = { x: current.x - drag.start.x, y: current.y - drag.start.y };
    drag.moved = Math.abs(delta.x) + Math.abs(delta.y) > 0.0005;
    const resultLabelPosition = roundPoint({
      x: drag.labelPosition.x + delta.x,
      y: drag.labelPosition.y + delta.y,
    });
    const resultPoints = drag.points.map((point) =>
      roundPoint({
        x: point.x + delta.x,
        y: point.y + delta.y,
      }),
    );
    drag.resultLabelPosition = resultLabelPosition;
    drag.resultPoints = resultPoints;
    scheduleInteractionUpdate("region-transform", () =>
      updateRegionLocally(drag.id, {
        labelPosition: resultLabelPosition,
        points: resultPoints,
      }),
    );
  }

  function handleRegionMovePointerUp(
    event: ReactPointerEvent<HTMLButtonElement>,
  ) {
    const drag = regionTransformDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    regionTransformDragRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
    event.stopPropagation();
    if (!drag.moved) return;
    void persistRegionChanges(
      drag.id,
      { labelPosition: drag.resultLabelPosition, points: drag.resultPoints },
      "区域位置已保存。",
    );
  }

  function handleRegionScalePointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    region: NarrativeMapRegion,
  ) {
    if (event.button !== 0 || layerLocked("regions")) return;
    event.preventDefault();
    event.stopPropagation();
    regionScaleDragRef.current = {
      center: regionCentroid(region),
      id: region.id,
      moved: false,
      pointerId: event.pointerId,
      points: region.points,
      resultPoints: region.points,
      startClientY: event.clientY,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleRegionScalePointerMove(
    event: ReactPointerEvent<HTMLButtonElement>,
  ) {
    const drag = regionScaleDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const scale = clamp(1 + (drag.startClientY - event.clientY) / 160, 0.25, 4);
    drag.moved = Math.abs(scale - 1) > 0.01;
    const resultPoints = drag.points.map((point) =>
      roundPoint({
        x: drag.center.x + (point.x - drag.center.x) * scale,
        y: drag.center.y + (point.y - drag.center.y) * scale,
      }),
    );
    drag.resultPoints = resultPoints;
    scheduleInteractionUpdate("region-scale", () =>
      updateRegionLocally(drag.id, { points: resultPoints }),
    );
  }

  function handleRegionScalePointerUp(
    event: ReactPointerEvent<HTMLButtonElement>,
  ) {
    const drag = regionScaleDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    regionScaleDragRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
    event.stopPropagation();
    if (!drag.moved) return;
    void persistRegionChanges(
      drag.id,
      { points: drag.resultPoints },
      "区域缩放已保存。",
    );
  }

  function rotateRegion(region: NarrativeMapRegion, degrees = 15) {
    const radians = (degrees * Math.PI) / 180;
    const points = transformRegionPoints(region, (point, center) => ({
      x:
        center.x +
        (point.x - center.x) * Math.cos(radians) -
        (point.y - center.y) * Math.sin(radians),
      y:
        center.y +
        (point.x - center.x) * Math.sin(radians) +
        (point.y - center.y) * Math.cos(radians),
    }));
    void persistRegionChanges(region.id, { points }, "区域已旋转。");
  }

  function scaleRegion(region: NarrativeMapRegion, scale: number) {
    const points = transformRegionPoints(region, (point, center) => ({
      x: center.x + (point.x - center.x) * scale,
      y: center.y + (point.y - center.y) * scale,
    }));
    void persistRegionChanges(
      region.id,
      { points },
      scale > 1 ? "区域已放大。" : "区域已缩小。",
    );
  }

  function layerVisible(kind: NarrativeMapLayer["kind"]) {
    const layer = layers.find((item) => item.kind === kind);
    return layer?.visible ?? true;
  }

  function layerLocked(kind: NarrativeMapLayer["kind"]) {
    return layers.find((item) => item.kind === kind)?.locked ?? false;
  }

  async function createMarker() {
    if (!draft) {
      return;
    }

    const linkedLocationId = draft.linkedLocationId || undefined;
    const linkedLocation = linkedLocationId
      ? locations.find((location) => location.id === linkedLocationId)
      : undefined;
    const label =
      draft.label.trim() || linkedLocation?.name.trim() || "未命名地点";
    setStatus({ kind: "busy", message: "正在添加地点标记…" });

    try {
      const response = await fetch(apiUrl, {
        body: JSON.stringify({
          label,
          linkedLocationId,
          position: draft.position,
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        marker?: NarrativeMapMarker;
      } | null;

      if (!response.ok || !payload?.marker) {
        throw new Error(payload?.error ?? "添加地图标记失败。");
      }

      setMarkers((current) => [...current, payload.marker!]);
      setDraft(null);
      setSelectedMarkerId(payload.marker.id);
      setMode("select");
      setStatus({ kind: "success", message: "地点标记已添加。" });
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "添加地图标记失败。",
      });
    }
  }

  function handleMarkerPointerDown(
    event: ReactPointerEvent<HTMLButtonElement>,
    marker: NarrativeMapMarker,
  ) {
    if (event.button !== 0 || mode === "marker" || layerLocked("markers")) {
      return;
    }

    event.stopPropagation();
    markerDragRef.current = {
      id: marker.id,
      moved: false,
      pointerId: event.pointerId,
      position: marker.position,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedMarkerId(marker.id);
  }

  function handleMarkerPointerMove(
    event: ReactPointerEvent<HTMLButtonElement>,
  ) {
    const drag = markerDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }

    const position = pointFromClient(event.clientX, event.clientY);
    if (!position) {
      return;
    }

    drag.moved = true;
    drag.position = position;
    scheduleInteractionUpdate("marker", () =>
      updateMarkerLocally(drag.id, { position }),
    );
  }

  function handleMarkerPointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = markerDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }

    markerDragRef.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
    event.stopPropagation();

    if (drag.moved) {
      void patchMarker(drag.id, { position: drag.position }, true);
    }
  }

  async function saveSelectedMarker() {
    if (!selectedMarker) {
      return;
    }

    const saved = await patchMarker(selectedMarker.id, {
      label: editorValue.label,
      linkedLocationId: editorValue.linkedLocationId || undefined,
    });

    if (saved) {
      setEditorValue({
        label: saved.label,
        linkedLocationId: saved.linkedLocationId ?? "",
      });
    }
  }

  async function deleteSelectedMarker() {
    if (
      !selectedMarker ||
      !window.confirm(
        `删除地图标记“${selectedMarker.label}”？地点档案本身不会被删除。`,
      )
    ) {
      return;
    }

    setStatus({ kind: "busy", message: "正在删除地图标记…" });
    try {
      const response = await fetch(apiUrl, {
        body: JSON.stringify({ markerId: selectedMarker.id }),
        headers: { "Content-Type": "application/json" },
        method: "DELETE",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        throw new Error(payload?.error ?? "删除地图标记失败。");
      }

      setMarkers((current) =>
        current.filter((marker) => marker.id !== selectedMarker.id),
      );
      setSelectedMarkerId(null);
      setStatus({ kind: "success", message: "地图标记已删除。" });
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "删除地图标记失败。",
      });
    }
  }

  function chooseMode(nextMode: MapMode) {
    if (draftLabel?.label.trim()) {
      void saveDraftLabel();
    }
    setMode(nextMode);
    setDraft(null);
    setDraftLabel(null);
    setDraftRegionPoints([]);
    setDraftRoutePoints([]);
    setDraftPointer(null);
    setSelectedRegionId(null);
    setSelectedLabelId(null);
    const layerKind =
      nextMode === "marker"
        ? "markers"
        : nextMode === "region"
          ? "regions"
          : nextMode === "route"
            ? "routes"
            : nextMode === "label"
              ? "labels"
              : null;
    if (layerKind && layerLocked(layerKind)) {
      setMode("select");
      setStatus({
        kind: "error",
        message: `${layers.find((layer) => layer.kind === layerKind)?.name ?? "当前"}图层已锁定，请先在图层面板解锁。`,
      });
      return;
    }
    if (nextMode === "marker") {
      setSelectedMarkerId(null);
      setStatus({
        kind: "idle",
        message: "点击清晰底图中的任意位置，放置地点标记。",
      });
    } else if (nextMode === "region") {
      setSelectedMarkerId(null);
      setStatus({
        kind: "idle",
        message: "点击建立顶点，移动鼠标预览边界，返回绿色起点自动闭合。",
      });
    } else if (nextMode === "route") {
      setSelectedMarkerId(null);
      setStatus({
        kind: "idle",
        message: "沿行进路径依次点击节点，完成后点击“完成路线”。",
      });
    } else if (nextMode === "label") {
      setSelectedMarkerId(null);
      setStatus({
        kind: "idle",
        message: "点击地图位置添加文字标签。",
      });
    }
  }

  const editor = draft
    ? {
        title: "新地点标记",
        value: { label: draft.label, linkedLocationId: draft.linkedLocationId },
      }
    : selectedMarker
      ? { title: "编辑地点标记", value: editorValue }
      : null;

  return (
    <div className="kv-narrative-map">
      <div className="kv-narrative-map__toolbar" data-tour="map-toolbar">
        <div className="kv-narrative-map__mode-group" aria-label="地图工具">
          {(
            [
              ["select", "选择"],
              ["region", "区域"],
              ["label", "文本"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-label={label}
              aria-pressed={mode === value}
              className={mode === value ? "is-active" : undefined}
              data-tooltip={label}
              title={label}
              disabled={!imagePath}
              onClick={() => chooseMode(value)}
            >
              <MapToolIcon kind={value} />
            </button>
          ))}
          <button
            type="button"
            aria-label="背景"
            data-tooltip="背景"
            title="背景"
            onClick={() =>
              document
                .querySelector<HTMLButtonElement>(".kv-world-map__upload")
                ?.click()
            }
          >
            <MapToolIcon kind="background" />
          </button>
          <button
            type="button"
            aria-label="图层"
            aria-expanded={layersOpen}
            className={layersOpen ? "is-active" : undefined}
            data-tooltip="图层"
            title="图层"
            onClick={() => setLayersOpen((current) => !current)}
          >
            <MapToolIcon kind="layers" />
          </button>
        </div>

        <div className="kv-narrative-map__zoom-group">
          <button
            type="button"
            aria-label="重置地图视图"
            disabled={!imagePath}
            onClick={() => zoomAt(1)}
          >
            <MapContextIcon kind="reset" />
          </button>
          <button
            type="button"
            aria-label="放大地图"
            disabled={!imagePath || zoom >= MAX_ZOOM}
            onClick={() => zoomAt(zoom + 0.2)}
          >
            <MapContextIcon kind="zoom-in" />
          </button>
          <button
            type="button"
            aria-label="缩小地图"
            disabled={!imagePath || zoom <= MIN_ZOOM}
            onClick={() => zoomAt(zoom - 0.2)}
          >
            <MapContextIcon kind="zoom-out" />
          </button>
          <button
            type="button"
            aria-label="适配地图"
            disabled={!imagePath}
            onClick={resetView}
          >
            <MapContextIcon kind="fit" />
          </button>
          <output aria-label="地图缩放比例">{formatZoom(zoom)}</output>
        </div>
      </div>

      <div className="kv-narrative-map__workspace">
        <div
          ref={viewportRef}
          className={`kv-narrative-map__viewport kv-narrative-map__viewport--${mode}${
            imagePath ? "" : " is-empty"
          }`}
          data-tour="map-canvas"
          onClick={handleMapClick}
          onPointerCancel={handleViewportPointerUp}
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerLeave={() => setDraftPointer(null)}
          onPointerUp={handleViewportPointerUp}
          onWheel={handleWheel}
        >
          {imagePath ? (
            <>
              <div
                className="kv-narrative-map__atmosphere"
                style={{ backgroundImage: `url("${imagePath}")` }}
              />
              <div
                ref={sceneRef}
                className="kv-narrative-map__scene"
                style={{
                  height: `${fittedSceneSize.height}px`,
                  transform: `translate(-50%, -50%) translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  width: `${fittedSceneSize.width}px`,
                }}
              >
                <img
                  ref={imageRef}
                  alt={`${projectName} 世界地图`}
                  draggable={false}
                  src={imagePath}
                  onLoad={(event) => {
                    setImageSize({
                      height: event.currentTarget.naturalHeight,
                      width: event.currentTarget.naturalWidth,
                    });
                  }}
                />
                <svg
                  className="kv-narrative-map__vector-layer"
                  viewBox="0 0 1000 1000"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {layerVisible("regions")
                    ? regions.map((region) => (
                        <g key={region.id}>
                          <polygon
                            points={region.points
                              .map(
                                (point) =>
                                  `${point.x * 1000},${point.y * 1000}`,
                              )
                              .join(" ")}
                            fill={region.fill}
                            fillOpacity={region.opacity ?? 0.28}
                            stroke={
                              region.id === selectedRegionId
                                ? "#263f52"
                                : "rgba(255,255,255,.78)"
                            }
                            strokeWidth={
                              region.id === selectedRegionId ? "2.5" : "2"
                            }
                            vectorEffect="non-scaling-stroke"
                            style={{
                              cursor:
                                mode === "select" && !layerLocked("regions")
                                  ? "pointer"
                                  : "default",
                              pointerEvents:
                                mode === "select" && !layerLocked("regions")
                                  ? "auto"
                                  : "none",
                            }}
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={(event) => {
                              event.stopPropagation();
                              setSelectedRegionId(region.id);
                              setSelectedLabelId(null);
                              setSelectedMarkerId(null);
                            }}
                          />
                          {region.id === selectedRegionId
                            ? region.points.map((point, index) => (
                                <circle
                                  key={`${region.id}-vertex-${index}`}
                                  className="kv-narrative-map__region-vertex"
                                  cx={point.x * 1000}
                                  cy={point.y * 1000}
                                  r="7"
                                  fill="#fff"
                                  stroke="#263f52"
                                  strokeWidth="3"
                                  vectorEffect="non-scaling-stroke"
                                />
                              ))
                            : null}
                        </g>
                      ))
                    : null}
                  {layerVisible("routes")
                    ? routes.map((route) => (
                        <polyline
                          key={route.id}
                          points={route.points
                            .map(
                              (point) => `${point.x * 1000},${point.y * 1000}`,
                            )
                            .join(" ")}
                          fill="none"
                          stroke={route.stroke}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="4"
                          vectorEffect="non-scaling-stroke"
                        />
                      ))
                    : null}
                  {draftRegionPreview.length > 0 ? (
                    <>
                      <polygon
                        points={draftRegionPreview
                          .map((point) => `${point.x * 1000},${point.y * 1000}`)
                          .join(" ")}
                        fill={
                          draftRegionPoints.length >= 2
                            ? "rgba(239,79,95,.24)"
                            : "none"
                        }
                        stroke="#ef4f5f"
                        strokeDasharray="10 7"
                        strokeWidth="3"
                        vectorEffect="non-scaling-stroke"
                      />
                      {draftRegionPoints.map((point, index) => (
                        <circle
                          key={`${point.x}-${point.y}-${index}`}
                          cx={point.x * 1000}
                          cy={point.y * 1000}
                          r={index === 0 ? 13 : 9}
                          fill={
                            index === 0 && draftRegionClosable
                              ? "#22c55e"
                              : "#ffffff"
                          }
                          stroke={
                            index === 0 && draftRegionClosable
                              ? "#16a34a"
                              : "#ef4f5f"
                          }
                          strokeWidth="4"
                          vectorEffect="non-scaling-stroke"
                        />
                      ))}
                      {draftPointer && !draftRegionClosable ? (
                        <circle
                          cx={draftPointer.x * 1000}
                          cy={draftPointer.y * 1000}
                          r="8"
                          fill="#ef4f5f"
                        />
                      ) : null}
                    </>
                  ) : null}
                  {draftRoutePoints.length > 0 ? (
                    <polyline
                      points={draftRoutePoints
                        .map((point) => `${point.x * 1000},${point.y * 1000}`)
                        .join(" ")}
                      fill="none"
                      stroke="#e0f2fe"
                      strokeDasharray="8 6"
                      strokeLinecap="round"
                      strokeWidth="4"
                      vectorEffect="non-scaling-stroke"
                    />
                  ) : null}
                </svg>
                {layerVisible("labels") ? (
                  <div className="kv-narrative-map__label-layer">
                    {labels.map((label) => (
                      <button
                        key={label.id}
                        type="button"
                        className={`kv-narrative-map__text-object${label.id === selectedLabelId ? " is-selected" : ""}`}
                        style={{
                          left: `${label.position.x * 100}%`,
                          top: `${label.position.y * 100}%`,
                          color: label.color ?? "#ffffff",
                          fontSize: `${label.fontSize ?? 28}px`,
                          fontWeight: label.fontWeight ?? "normal",
                          fontStyle: label.fontStyle ?? "normal",
                          fontFamily: mapTextFontStack(label.fontFamily),
                          textAlign: label.textAlign ?? "center",
                          ["--map-object-scale" as string]: 1 / zoom,
                        }}
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelectedLabelId(label.id);
                          setSelectedRegionId(null);
                          setSelectedMarkerId(null);
                          setMode("select");
                        }}
                        onPointerCancel={handleLabelPointerUp}
                        onPointerDown={(event) =>
                          handleLabelPointerDown(event, label)
                        }
                        onPointerMove={handleLabelPointerMove}
                        onPointerUp={handleLabelPointerUp}
                      >
                        {label.label}
                        {label.id === selectedLabelId ? (
                          <>
                            <span className="kv-map-selection-handle kv-map-selection-handle--nw" />
                            <span className="kv-map-selection-handle kv-map-selection-handle--ne" />
                            <span className="kv-map-selection-handle kv-map-selection-handle--sw" />
                            <span className="kv-map-selection-handle kv-map-selection-handle--se" />
                          </>
                        ) : null}
                      </button>
                    ))}
                  </div>
                ) : null}
                {layerVisible("regions") ? (
                  <div className="kv-narrative-map__region-label-layer">
                    {regions.map((region) => {
                      const labelPosition = regionLabelPosition(region);
                      return (
                        <button
                          key={region.id}
                          type="button"
                          className={`kv-narrative-map__region-name${region.id === selectedRegionId ? " is-selected" : ""}`}
                          style={{
                            left: `${labelPosition.x * 100}%`,
                            top: `${labelPosition.y * 100}%`,
                            ["--map-object-scale" as string]: 1 / zoom,
                          }}
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedRegionId(region.id);
                            setSelectedLabelId(null);
                            setSelectedMarkerId(null);
                            setMode("select");
                          }}
                          onPointerCancel={handleRegionLabelPointerUp}
                          onPointerDown={(event) =>
                            handleRegionLabelPointerDown(event, region)
                          }
                          onPointerMove={handleRegionLabelPointerMove}
                          onPointerUp={handleRegionLabelPointerUp}
                        >
                          {region.label || "未命名区域"}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
                {draftLabel ? (
                  <div
                    className="kv-narrative-map__inline-text-editor"
                    style={{
                      left: `${draftLabel.position.x * 100}%`,
                      top: `${draftLabel.position.y * 100}%`,
                      ["--map-object-scale" as string]: 1 / zoom,
                    }}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <input
                      autoFocus
                      aria-label="地图文字"
                      placeholder="输入文字…"
                      maxLength={120}
                      value={draftLabel.label}
                      style={{
                        color: draftLabel.color,
                        fontSize: `${draftLabel.fontSize}px`,
                        fontWeight: draftLabel.fontWeight,
                        fontStyle: draftLabel.fontStyle,
                        fontFamily: mapTextFontStack(draftLabel.fontFamily),
                        textAlign: draftLabel.textAlign,
                      }}
                      onChange={(event) =>
                        setDraftLabel({
                          ...draftLabel,
                          label: event.target.value,
                        })
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && draftLabel.label.trim())
                          void saveDraftLabel();
                        if (event.key === "Escape") setDraftLabel(null);
                      }}
                    />
                    <div
                      className="kv-narrative-map__text-tools"
                      role="toolbar"
                      aria-label="文字样式"
                    >
                      <label
                        className="kv-narrative-map__color-tool"
                        aria-label="文字颜色"
                      >
                        <MapContextIcon kind="palette" />
                        <input
                          type="color"
                          value={draftLabel.color}
                          onInput={(event) =>
                            setDraftLabel({
                              ...draftLabel,
                              color: event.currentTarget.value,
                            })
                          }
                          onChange={(event) =>
                            setDraftLabel({
                              ...draftLabel,
                              color: event.target.value,
                            })
                          }
                        />
                      </label>
                      <SettingsSelect
                        ariaLabel="文字字体"
                        className="kv-map-tool-select kv-map-tool-select--font"
                        options={MAP_TEXT_FONT_OPTIONS}
                        value={draftLabel.fontFamily}
                        onValueChange={(fontFamily) =>
                          setDraftLabel({
                            ...draftLabel,
                            fontFamily: fontFamily as DraftLabel["fontFamily"],
                          })
                        }
                      />
                      <SettingsSelect
                        ariaLabel="文字大小"
                        className="kv-map-tool-select kv-map-tool-select--size"
                        options={MAP_TEXT_SIZE_OPTIONS}
                        value={mapTextSizeValue(draftLabel.fontSize)}
                        onValueChange={(fontSize) =>
                          setDraftLabel({
                            ...draftLabel,
                            fontSize: Number(fontSize),
                          })
                        }
                      />
                      <button
                        type="button"
                        aria-label="粗体"
                        aria-pressed={draftLabel.fontWeight === "bold"}
                        onClick={() =>
                          setDraftLabel({
                            ...draftLabel,
                            fontWeight:
                              draftLabel.fontWeight === "bold"
                                ? "normal"
                                : "bold",
                          })
                        }
                      >
                        B
                      </button>
                      <button
                        type="button"
                        aria-label="斜体"
                        aria-pressed={draftLabel.fontStyle === "italic"}
                        onClick={() =>
                          setDraftLabel({
                            ...draftLabel,
                            fontStyle:
                              draftLabel.fontStyle === "italic"
                                ? "normal"
                                : "italic",
                          })
                        }
                      >
                        <i>I</i>
                      </button>
                      <button
                        type="button"
                        aria-label="打开图层"
                        onClick={() => setLayersOpen(true)}
                      >
                        <MapContextIcon kind="layers" />
                      </button>
                      <button
                        type="button"
                        aria-label="取消文字"
                        className="is-danger"
                        onClick={() => setDraftLabel(null)}
                      >
                        <MapContextIcon kind="trash" />
                      </button>
                    </div>
                  </div>
                ) : null}
                {selectedRegion && mode === "select" ? (
                  <div
                    className="kv-narrative-map__context-editor kv-narrative-map__context-editor--region"
                    style={{
                      left: `${regionLabelPosition(selectedRegion).x * 100}%`,
                      top: `${regionLabelPosition(selectedRegion).y * 100}%`,
                      ["--map-object-scale" as string]: 1 / zoom,
                    }}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <div className="kv-narrative-map__context-main">
                      <span aria-hidden="true">Aa</span>
                      <input
                        aria-label="区域名称"
                        placeholder="区域名称…"
                        value={selectedRegion.label}
                        onChange={(event) =>
                          updateRegionLocally(selectedRegion.id, {
                            label: event.target.value,
                          })
                        }
                        onBlur={(event) =>
                          void persistRegionChanges(selectedRegion.id, {
                            label: event.target.value,
                          })
                        }
                      />
                      <span className="kv-narrative-map__tool-divider" />
                      <button
                        type="button"
                        aria-label="编辑区域标签"
                        aria-pressed={regionOptionsOpen}
                        onClick={() =>
                          setRegionOptionsOpen((current) => !current)
                        }
                      >
                        <MapContextIcon kind="link" />
                      </button>
                      <button
                        type="button"
                        aria-label="名称移回区域中心"
                        onClick={() =>
                          void persistRegionChanges(
                            selectedRegion.id,
                            { labelPosition: regionCentroid(selectedRegion) },
                            "区域名称已移回中心。",
                          )
                        }
                      >
                        <MapContextIcon kind="target" />
                      </button>
                      <button
                        type="button"
                        aria-label="区域外观"
                        aria-pressed={regionOptionsOpen}
                        onClick={() =>
                          setRegionOptionsOpen((current) => !current)
                        }
                      >
                        <MapContextIcon kind="palette" />
                      </button>
                      <button
                        type="button"
                        aria-label="打开图层"
                        onClick={() => setLayersOpen(true)}
                      >
                        <MapContextIcon kind="layers" />
                      </button>
                      <button
                        type="button"
                        aria-label="删除区域"
                        className="is-danger"
                        onClick={() => void deleteRegion(selectedRegion)}
                      >
                        <MapContextIcon kind="trash" />
                      </button>
                    </div>
                    {regionOptionsOpen ? (
                      <div className="kv-narrative-map__region-properties">
                        <input
                          aria-label="区域标签"
                          placeholder="添加标签，用逗号分隔"
                          value={(selectedRegion.tags ?? []).join("，")}
                          onChange={(event) =>
                            updateRegionLocally(selectedRegion.id, {
                              tags: splitRegionTags(event.target.value),
                            })
                          }
                          onBlur={(event) =>
                            void persistRegionChanges(selectedRegion.id, {
                              tags: splitRegionTags(event.target.value),
                            })
                          }
                        />
                        <label>
                          填充颜色
                          <input
                            type="color"
                            value={
                              selectedRegion.fill.startsWith("#")
                                ? selectedRegion.fill
                                : "#ef4f5f"
                            }
                            onInput={(event) =>
                              updateRegionLocally(selectedRegion.id, {
                                fill: event.currentTarget.value,
                              })
                            }
                            onChange={(event) =>
                              void persistRegionChanges(selectedRegion.id, {
                                fill: event.target.value,
                              })
                            }
                          />
                        </label>
                        <label>
                          不透明度
                          <input
                            type="range"
                            min="5"
                            max="100"
                            value={Math.round(
                              (selectedRegion.opacity ?? 0.28) * 100,
                            )}
                            onInput={(event) =>
                              updateRegionLocally(selectedRegion.id, {
                                opacity:
                                  Number(event.currentTarget.value) / 100,
                              })
                            }
                            onChange={(event) =>
                              updateRegionLocally(selectedRegion.id, {
                                opacity: Number(event.target.value) / 100,
                              })
                            }
                            onBlur={(event) =>
                              void persistRegionChanges(selectedRegion.id, {
                                opacity:
                                  Number(event.currentTarget.value) / 100,
                              })
                            }
                            onPointerUp={(event) =>
                              void persistRegionChanges(selectedRegion.id, {
                                opacity:
                                  Number(event.currentTarget.value) / 100,
                              })
                            }
                          />
                          <output>
                            {Math.round((selectedRegion.opacity ?? 0.28) * 100)}
                            %
                          </output>
                        </label>
                      </div>
                    ) : null}
                    <div
                      className="kv-narrative-map__region-transform-actions"
                      role="toolbar"
                      aria-label="区域变换"
                    >
                      <button
                        type="button"
                        aria-label="拖动移动区域"
                        data-tooltip="拖动移动"
                        title="拖动移动区域"
                        onPointerCancel={handleRegionMovePointerUp}
                        onPointerDown={(event) =>
                          handleRegionMovePointerDown(event, selectedRegion)
                        }
                        onPointerMove={handleRegionMovePointerMove}
                        onPointerUp={handleRegionMovePointerUp}
                      >
                        <MapContextIcon kind="move" />
                      </button>
                      <button
                        type="button"
                        aria-label="旋转区域十五度"
                        data-tooltip="旋转 15°"
                        title="旋转区域 15°"
                        onClick={() => rotateRegion(selectedRegion)}
                      >
                        <MapContextIcon kind="rotate" />
                      </button>
                      <button
                        type="button"
                        aria-label="拖动缩放区域；向上放大，向下缩小"
                        data-tooltip="上下拖动缩放"
                        title="向上拖动放大，向下拖动缩小；方向键也可调整"
                        onKeyDown={(event) => {
                          if (["ArrowUp", "+", "="].includes(event.key)) {
                            event.preventDefault();
                            scaleRegion(selectedRegion, 1.1);
                          } else if (
                            ["ArrowDown", "-", "_"].includes(event.key)
                          ) {
                            event.preventDefault();
                            scaleRegion(selectedRegion, 0.9);
                          }
                        }}
                        onPointerCancel={handleRegionScalePointerUp}
                        onPointerDown={(event) =>
                          handleRegionScalePointerDown(event, selectedRegion)
                        }
                        onPointerMove={handleRegionScalePointerMove}
                        onPointerUp={handleRegionScalePointerUp}
                      >
                        <MapContextIcon kind="scale" />
                      </button>
                    </div>
                  </div>
                ) : null}
                {selectedLabel && mode === "select" ? (
                  <div
                    className="kv-narrative-map__context-editor kv-narrative-map__context-editor--text"
                    style={{
                      left: `${selectedLabel.position.x * 100}%`,
                      top: `${selectedLabel.position.y * 100}%`,
                      ["--map-object-scale" as string]: 1 / zoom,
                    }}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <label
                      className="kv-narrative-map__color-tool"
                      aria-label="文字颜色"
                    >
                      <MapContextIcon kind="palette" />
                      <input
                        type="color"
                        value={selectedLabel.color ?? "#ffffff"}
                        onInput={(event) =>
                          updateLabelLocally(selectedLabel.id, {
                            color: event.currentTarget.value,
                          })
                        }
                        onChange={(event) =>
                          void persistLabelChanges(selectedLabel.id, {
                            color: event.target.value,
                          })
                        }
                      />
                    </label>
                    <SettingsSelect
                      ariaLabel="文字字体"
                      className="kv-map-tool-select kv-map-tool-select--font"
                      options={MAP_TEXT_FONT_OPTIONS}
                      value={selectedLabel.fontFamily ?? "Inter"}
                      onValueChange={(fontFamily) =>
                        void persistLabelChanges(selectedLabel.id, {
                          fontFamily:
                            fontFamily as NarrativeMapLabel["fontFamily"],
                        })
                      }
                    />
                    <SettingsSelect
                      ariaLabel="文字大小"
                      className="kv-map-tool-select kv-map-tool-select--size"
                      options={MAP_TEXT_SIZE_OPTIONS}
                      value={mapTextSizeValue(selectedLabel.fontSize)}
                      onValueChange={(fontSize) =>
                        void persistLabelChanges(selectedLabel.id, {
                          fontSize: Number(fontSize),
                        })
                      }
                    />
                    <button
                      type="button"
                      aria-label="粗体"
                      aria-pressed={selectedLabel.fontWeight === "bold"}
                      onClick={() =>
                        void persistLabelChanges(selectedLabel.id, {
                          fontWeight:
                            selectedLabel.fontWeight === "bold"
                              ? "normal"
                              : "bold",
                        })
                      }
                    >
                      B
                    </button>
                    <button
                      type="button"
                      aria-label="斜体"
                      aria-pressed={selectedLabel.fontStyle === "italic"}
                      onClick={() =>
                        void persistLabelChanges(selectedLabel.id, {
                          fontStyle:
                            selectedLabel.fontStyle === "italic"
                              ? "normal"
                              : "italic",
                        })
                      }
                    >
                      <i>I</i>
                    </button>
                    <button
                      type="button"
                      aria-label="打开图层"
                      onClick={() => setLayersOpen(true)}
                    >
                      <MapContextIcon kind="layers" />
                    </button>
                    <button
                      type="button"
                      aria-label="删除文字"
                      className="is-danger"
                      onClick={() => void deleteLabel(selectedLabel)}
                    >
                      <MapContextIcon kind="trash" />
                    </button>
                    <div
                      className="kv-narrative-map__text-transform-actions"
                      aria-label="文字变换"
                    >
                      <button
                        type="button"
                        aria-label="旋转复位"
                        onClick={() =>
                          void persistLabelChanges(selectedLabel.id, {
                            textAlign: "center",
                          })
                        }
                      >
                        G
                      </button>
                      <button
                        type="button"
                        aria-label="缩小文字"
                        onClick={() =>
                          void persistLabelChanges(selectedLabel.id, {
                            fontSize: clamp(
                              (selectedLabel.fontSize ?? 32) - 4,
                              12,
                              96,
                            ),
                          })
                        }
                      >
                        ↔
                      </button>
                      <button
                        type="button"
                        aria-label="放大文字"
                        onClick={() =>
                          void persistLabelChanges(selectedLabel.id, {
                            fontSize: clamp(
                              (selectedLabel.fontSize ?? 32) + 4,
                              12,
                              96,
                            ),
                          })
                        }
                      >
                        ↕
                      </button>
                    </div>
                  </div>
                ) : null}
                <div className="kv-narrative-map__marker-layer">
                  {layerVisible("markers")
                    ? markers.map((marker, index) => (
                        <button
                          key={marker.id}
                          type="button"
                          aria-label={`${marker.label}，地图标记`}
                          className={`kv-narrative-map__marker${
                            marker.id === selectedMarkerId ? " is-selected" : ""
                          }`}
                          style={{
                            left: `${marker.position.x * 100}%`,
                            top: `${marker.position.y * 100}%`,
                            ["--marker-scale" as string]: 1 / zoom,
                          }}
                          onClick={(event) => {
                            event.stopPropagation();
                            if (mode !== "marker") {
                              setDraft(null);
                              setSelectedMarkerId(marker.id);
                              setMode("select");
                            }
                          }}
                          onPointerCancel={handleMarkerPointerUp}
                          onPointerDown={(event) =>
                            handleMarkerPointerDown(event, marker)
                          }
                          onPointerMove={handleMarkerPointerMove}
                          onPointerUp={handleMarkerPointerUp}
                        >
                          <span className="kv-narrative-map__marker-pin">
                            {index + 1}
                          </span>
                          <span className="kv-narrative-map__marker-label">
                            {marker.label}
                          </span>
                        </button>
                      ))
                    : null}
                </div>
              </div>
            </>
          ) : (
            <div className="kv-narrative-map__empty">
              <span aria-hidden="true">⌁</span>
              <strong>尚未上传世界地图</strong>
              <p>
                上传手绘地图、地理草图或世界结构图后，即可绘制区域并添加文字。
              </p>
            </div>
          )}
        </div>

        {layersOpen ? (
          <aside className="kv-narrative-map__layers" aria-label="地图图层">
            <div>
              <strong>图层</strong>
              <button
                type="button"
                aria-label="关闭图层"
                onClick={() => setLayersOpen(false)}
              >
                ×
              </button>
            </div>
            {layers.map((layer) => (
              <div className="kv-narrative-map__layer-row" key={layer.id}>
                <button
                  type="button"
                  aria-pressed={layer.visible}
                  onClick={() => void toggleLayer(layer)}
                >
                  <span>{layer.visible ? "◉" : "○"}</span>
                  {layer.name}
                </button>
                <button
                  type="button"
                  aria-label={`${layer.locked ? "解锁" : "锁定"}${layer.name}图层`}
                  aria-pressed={layer.locked}
                  title={layer.locked ? "解锁图层" : "锁定图层"}
                  onClick={() => void toggleLayerLock(layer)}
                >
                  {layer.locked ? "●" : "○"}
                </button>
              </div>
            ))}
            {regions.length || routes.length || labels.length ? (
              <div className="kv-narrative-map__layer-objects">
                <strong>地图对象</strong>
                {regions.map((region) => (
                  <div key={region.id}>
                    <span>区域 · {region.label}</span>
                    <button
                      type="button"
                      aria-label={`删除区域 ${region.label}`}
                      onClick={() => void deleteRegion(region)}
                    >
                      ×
                    </button>
                  </div>
                ))}
                {labels.map((label) => (
                  <div key={label.id}>
                    <span>文字 · {label.label}</span>
                    <button
                      type="button"
                      aria-label={`删除标签 ${label.label}`}
                      onClick={() => void deleteLabel(label)}
                    >
                      ×
                    </button>
                  </div>
                ))}
                {routes.map((route) => (
                  <div key={route.id}>
                    <span>路线 · {route.label}</span>
                    <button
                      type="button"
                      aria-label={`删除路线 ${route.label}`}
                      onClick={() => void deleteRoute(route)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </aside>
        ) : null}

        <aside className="kv-narrative-map__inspector" aria-live="polite">
          {editor ? (
            <>
              <div className="kv-narrative-map__inspector-head">
                <div>
                  <span>Map marker</span>
                  <h4>{editor.title}</h4>
                </div>
                <button
                  type="button"
                  aria-label="关闭标记编辑器"
                  onClick={() => {
                    setDraft(null);
                    setSelectedMarkerId(null);
                  }}
                >
                  ×
                </button>
              </div>

              <label className="kv-narrative-map__field">
                <span>标记名称</span>
                <input
                  maxLength={120}
                  placeholder="例如：北境钟塔"
                  value={editor.value.label}
                  onChange={(event) => {
                    const label = event.target.value;
                    if (draft) {
                      setDraft({ ...draft, label });
                    } else {
                      setEditorValue((current) => ({ ...current, label }));
                    }
                  }}
                />
              </label>

              <div className="kv-narrative-map__field">
                <span>关联地点档案</span>
                <SettingsSelect
                  ariaLabel="关联地点档案"
                  options={locationOptions}
                  value={editor.value.linkedLocationId || "__none__"}
                  onValueChange={(value) => {
                    const linkedLocationId = value === "__none__" ? "" : value;
                    const location = locations.find(
                      (candidate) => candidate.id === linkedLocationId,
                    );

                    if (draft) {
                      setDraft({
                        ...draft,
                        label: draft.label || location?.name || "",
                        linkedLocationId,
                      });
                    } else {
                      setEditorValue((current) => ({
                        ...current,
                        label: current.label || location?.name || "",
                        linkedLocationId,
                      }));
                    }
                  }}
                />
              </div>

              {draft ? (
                <p className="kv-narrative-map__coordinates">
                  相对坐标 X {Math.round(draft.position.x * 1000) / 10}% · Y{" "}
                  {Math.round(draft.position.y * 1000) / 10}%
                </p>
              ) : selectedMarker ? (
                <p className="kv-narrative-map__coordinates">
                  拖动图钉可调整位置 · X{" "}
                  {Math.round(selectedMarker.position.x * 1000) / 10}% · Y{" "}
                  {Math.round(selectedMarker.position.y * 1000) / 10}%
                </p>
              ) : null}

              <div className="kv-narrative-map__inspector-actions">
                <button
                  type="button"
                  className="is-primary"
                  disabled={status.kind === "busy"}
                  onClick={() =>
                    draft ? void createMarker() : void saveSelectedMarker()
                  }
                >
                  {draft ? "添加标记" : "保存标记"}
                </button>
                {selectedMarker?.linkedLocationId ? (
                  <a
                    href={`/projects/${encodeURIComponent(projectId)}/locations?locationId=${encodeURIComponent(
                      selectedMarker.linkedLocationId,
                    )}`}
                  >
                    打开地点档案
                  </a>
                ) : null}
                {selectedMarker ? (
                  <button
                    type="button"
                    className="is-danger"
                    disabled={status.kind === "busy"}
                    onClick={() => void deleteSelectedMarker()}
                  >
                    删除
                  </button>
                ) : (
                  <button type="button" onClick={() => setDraft(null)}>
                    取消
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="kv-narrative-map__inspector-empty">
              <span>
                {markers.length +
                  regions.length +
                  routes.length +
                  labels.length}
              </span>
              <strong>地图对象</strong>
              <p>
                使用底部工具添加地点标记、区域与文字；所有坐标都随项目保存。
              </p>
            </div>
          )}
        </aside>
      </div>

      <div
        className={`kv-narrative-map__status is-${status.kind}`}
        role="status"
      >
        <span>
          {markers.length} 标记 · {regions.length} 区域 · {routes.length} 路线 ·{" "}
          {labels.length} 标签
        </span>
        <p>{status.message}</p>
      </div>
    </div>
  );
}
