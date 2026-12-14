"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent } from "react";

import type { FlavorTag } from "@kaminoval/domain";

interface CharacterRadarEditorProps {
  capabilitiesCount: number;
  formId: string;
  initialTags: FlavorTag[];
  periodsCount: number;
  relationshipsCount: number;
}

interface RadarDimension {
  description: string;
  intensity: number;
  name: string;
}

const RADAR_LABELS = ["智力", "体能", "外观", "魅力", "意志"] as const;
const CENTER = 96;
const RADIUS = 72;

function clamp(value: number, min = 0.08, max = 1) {
  return Math.min(max, Math.max(min, value));
}

function derivedIntensity(label: string, input: CharacterRadarEditorProps) {
  if (label === "智力") {
    return clamp(0.48 + input.capabilitiesCount / 24, 0.28, 0.82);
  }

  if (label === "体能") {
    return clamp(0.44 + input.capabilitiesCount / 28, 0.24, 0.78);
  }

  if (label === "意志") {
    return clamp(0.48 + input.periodsCount / 24, 0.28, 0.82);
  }

  if (label === "魅力") {
    return clamp(0.46 + input.relationshipsCount / 24, 0.26, 0.8);
  }

  return 0.58;
}

function angleFor(index: number) {
  return -Math.PI / 2 + (Math.PI * 2 * index) / RADAR_LABELS.length;
}

function pointFor(index: number, intensity = 1) {
  const angle = angleFor(index);
  const radius = RADIUS * intensity;

  return {
    x: CENTER + Math.cos(angle) * radius,
    y: CENTER + Math.sin(angle) * radius,
  };
}

function pointsToPolygon(points: Array<{ x: number; y: number }>) {
  return points.map((point) => `${point.x},${point.y}`).join(" ");
}

function pointerToSvgPoint(svg: SVGSVGElement, event: PointerEvent) {
  const matrix = svg.getScreenCTM();

  if (!matrix) {
    return null;
  }

  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;

  return point.matrixTransform(matrix.inverse());
}

function intensityForAxis(index: number, point: { x: number; y: number }) {
  const angle = angleFor(index);
  const axisX = Math.cos(angle);
  const axisY = Math.sin(angle);
  const projection = (point.x - CENTER) * axisX + (point.y - CENTER) * axisY;

  return clamp(projection / RADIUS);
}

function findStoredDimension(tags: FlavorTag[], label: string) {
  const aliases: Record<string, string[]> = {
    智力: ["智力", "智慧", "谋略", "能力"],
    体能: ["体能", "力量", "敏捷", "战斗"],
    外观: ["外观", "容貌", "形象"],
    魅力: ["魅力", "社交", "亲和", "关系"],
    意志: ["意志", "精神", "信念", "变化"],
  };
  const names = aliases[label] ?? [label];

  return tags.find((tag) => names.includes(tag.name));
}

function createInitialDimensions(input: CharacterRadarEditorProps): RadarDimension[] {
  return RADAR_LABELS.map((label) => {
    const stored = findStoredDimension(input.initialTags, label);

    return {
      description: stored?.description || `${label}属性`,
      intensity: clamp(stored?.intensity ?? derivedIntensity(label, input)),
      name: label,
    };
  });
}

export function CharacterRadarEditor(props: CharacterRadarEditorProps) {
  const [dimensions, setDimensions] = useState<RadarDimension[]>(() =>
    createInitialDimensions(props),
  );
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    setDimensions(createInitialDimensions(props));
    setActiveIndex(null);
  }, [
    props.capabilitiesCount,
    props.initialTags,
    props.periodsCount,
    props.relationshipsCount,
  ]);

  const polygonPoints = useMemo(
    () => dimensions.map((dimension, index) => pointFor(index, dimension.intensity)),
    [dimensions],
  );
  const serializedTags = JSON.stringify(dimensions);

  function updateDimensionFromPointer(index: number, event: PointerEvent) {
    const svg = svgRef.current;

    if (!svg) {
      return;
    }

    const point = pointerToSvgPoint(svg, event);

    if (!point) {
      return;
    }

    const intensity = intensityForAxis(index, point);

    setDimensions((current) =>
      current.map((dimension, dimensionIndex) =>
        dimensionIndex === index ? { ...dimension, intensity } : dimension,
      ),
    );
  }

  function stopDragging(event: PointerEvent<SVGSVGElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    setActiveIndex(null);
  }

  return (
    <div className="kv-character-radar" aria-label="角色五维图">
      <input type="hidden" name="flavorTagsJson" value={serializedTags} form={props.formId} />
      <svg
        ref={svgRef}
        viewBox="0 0 192 192"
        role="img"
        aria-label="可拖拽角色五维图"
        onPointerMove={(event) => {
          if (activeIndex !== null) {
            updateDimensionFromPointer(activeIndex, event);
          }
        }}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
        onLostPointerCapture={() => setActiveIndex(null)}
      >
        {[0.25, 0.5, 0.75, 1].map((level) => (
          <polygon
            key={level}
            points={pointsToPolygon(RADAR_LABELS.map((_, index) => pointFor(index, level)))}
            className="kv-character-radar__grid"
          />
        ))}
        {RADAR_LABELS.map((_, index) => {
          const outer = pointFor(index, 1);

          return (
            <line
              key={index}
              x1={CENTER}
              y1={CENTER}
              x2={outer.x}
              y2={outer.y}
              className="kv-character-radar__axis"
            />
          );
        })}
        <polygon points={pointsToPolygon(polygonPoints)} className="kv-character-radar__shape" />
        {dimensions.map((dimension, index) => {
          const point = polygonPoints[index];
          const labelPoint = pointFor(index, 1.18);

          return (
            <g key={dimension.name}>
              <text
                x={labelPoint.x}
                y={labelPoint.y}
                textAnchor={
                  labelPoint.x < CENTER - 2 ? "end" : labelPoint.x > CENTER + 2 ? "start" : "middle"
                }
                className="kv-character-radar__label"
              >
                {dimension.name}
              </text>
              <circle
                cx={point.x}
                cy={point.y}
                r={activeIndex === index ? 7 : 5.5}
                className="kv-character-radar__handle"
                onPointerDown={(event) => {
                  event.preventDefault();
                  svgRef.current?.setPointerCapture(event.pointerId);
                  setActiveIndex(index);
                  updateDimensionFromPointer(index, event);
                }}
              />
            </g>
          );
        })}
      </svg>
      <div className="kv-character-radar__legend">
        {dimensions.map((dimension) => (
          <span key={dimension.name}>
            <b>{Math.round(dimension.intensity * 100)}</b>
            {dimension.name}
          </span>
        ))}
      </div>
    </div>
  );
}
