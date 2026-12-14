"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import type {
  Character,
  DialogueCandidate,
  DialoguePlan,
  Location,
  Scene,
  SceneEnrichment,
} from "@kaminoval/domain";
import { WorkbenchMotion } from "@kaminoval/ui";

import { buildScenesModeHref } from "../../../../lib/inline-snowflake-workbench";
import {
  buildSceneDraftFormData,
  createEmptySceneEnrichment,
  hasSceneEnrichment,
  normalizeSceneDraft,
  type SceneDraft,
} from "../../../../lib/scene-enrichment-form";
import {
  getSceneCharacterSummary,
  parseSceneCharacterLineList,
  type SceneCharacterDraft,
} from "../../../../lib/scene-character-details-form";
import { FormalSceneDialoguePlanner } from "./formal-scene-dialogue-planner";

gsap.registerPlugin(useGSAP);

type InspectorTarget =
  | { type: "scene" }
  | { type: "character"; id: string }
  | { type: "location"; id: string };

interface SceneLinkSummary {
  id: string;
  href: string;
  title: string;
  summary: string;
}

interface FormalSceneDetailEditorProps {
  projectId: string;
  initialScene: Scene;
  attachedCharacters: Character[];
  availableCharacters: Character[];
  locations: Location[];
  previousScene?: SceneLinkSummary;
  nextScene?: SceneLinkSummary;
  addCharacterAction: (formData: FormData) => Promise<void>;
  removeCharacterAction: (formData: FormData) => Promise<void>;
  saveAction: (formData: FormData) => Promise<{
    scene?: Scene;
    error?: string;
    saved?: boolean;
  }>;
  generateEnrichmentAction: (formData: FormData) => Promise<{
    enrichment?: SceneEnrichment;
    error?: string;
  }>;
  generateDialogueCandidateAction: (formData: FormData) => Promise<{
    candidate?: DialogueCandidate;
    error?: string;
  }>;
  applyDialogueCandidateAction: (formData: FormData) => Promise<{
    plan?: DialoguePlan;
    error?: string;
  }>;
  saveDialoguePlanAction: (formData: FormData) => Promise<{
    plan?: DialoguePlan;
    error?: string;
  }>;
  deleteDialogueCandidateAction: (formData: FormData) => Promise<{
    candidateId?: string;
    error?: string;
  }>;
}

const quietButtonClassName =
  "inline-flex items-center justify-center rounded-[16px] border border-slate-600/80 bg-slate-950/30 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-amber-300/60 hover:bg-slate-900/80 disabled:cursor-not-allowed disabled:opacity-50";
const primaryButtonClassName =
  "inline-flex items-center justify-center rounded-[16px] bg-amber-300 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-50";
const inputClassName =
  "w-full rounded-[14px] border border-slate-700/70 bg-slate-950/70 px-4 py-3 text-slate-100 outline-none placeholder:text-slate-500 focus:border-amber-300";
const compactLabelClassName = "mb-2 block text-xs uppercase tracking-[0.2em] text-slate-500";

function getCanvasCharacterSlot(index: number) {
  return [
    "kv-scene-canvas__character kv-scene-canvas__character--north-left",
    "kv-scene-canvas__character kv-scene-canvas__character--north-right",
    "kv-scene-canvas__character kv-scene-canvas__character--south",
    "kv-scene-canvas__character kv-scene-canvas__character--west",
  ][index] ?? "kv-scene-canvas__character";
}

function summarizeText(value: string, maxLength = 120) {
  const normalized = value.trim();

  if (!normalized) {
    return "";
  }

  return normalized.length > maxLength
    ? `${normalized.slice(0, maxLength - 3)}...`
    : normalized;
}

export function FormalSceneDetailEditor(props: FormalSceneDetailEditorProps) {
  const {
    projectId,
    initialScene,
    attachedCharacters,
    availableCharacters,
    locations,
    previousScene,
    nextScene,
    addCharacterAction,
    removeCharacterAction,
    saveAction,
    generateEnrichmentAction,
    generateDialogueCandidateAction,
    applyDialogueCandidateAction,
    saveDialoguePlanAction,
    deleteDialogueCandidateAction,
  } = props;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [draft, setDraft] = useState<SceneDraft>(() => normalizeSceneDraft(initialScene));
  const [selectedTarget, setSelectedTarget] = useState<InspectorTarget>({ type: "scene" });
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isGenerating, startGenerating] = useTransition();
  const [isSaving, startSaving] = useTransition();

  const hasEnrichment = useMemo(() => hasSceneEnrichment(draft.enrichment), [draft.enrichment]);
  const dialogueCandidateCount = initialScene.draftCandidates.length;
  const hiddenCharacterCount = Math.max(attachedCharacters.length - 4, 0);

  const currentLocation = useMemo(
    () => locations.find((location) => location.id === draft.locationId) ?? null,
    [locations, draft.locationId],
  );

  const atlasLocations = useMemo(() => {
    if (locations.length === 0) {
      return [];
    }

    if (!currentLocation) {
      return locations.slice(0, 3);
    }

    return [
      currentLocation,
      ...locations.filter((location) => location.id !== currentLocation.id).slice(0, 2),
    ];
  }, [currentLocation, locations]);

  const selectedCharacterDraft =
    selectedTarget.type === "character"
      ? draft.characters.find((entry) => entry.characterId === selectedTarget.id) ?? null
      : null;

  const selectedCharacter =
    selectedCharacterDraft
      ? attachedCharacters.find((entry) => entry.id === selectedCharacterDraft.characterId) ?? null
      : null;

  const selectedLocation =
    selectedTarget.type === "location"
      ? locations.find((entry) => entry.id === selectedTarget.id) ?? null
      : null;

  const storyPreview = useMemo(
    () =>
      summarizeText(draft.context, 180) ||
      summarizeText(draft.conflict, 180) ||
      summarizeText(draft.enrichment.goal, 180) ||
      "先补一句场景摘要，画布会更有重心。",
    [draft.conflict, draft.context, draft.enrichment.goal],
  );

  const storySignals = [
    Boolean(draft.context.trim()),
    Boolean(draft.conflict.trim()),
    Boolean(draft.enrichment.goal.trim()),
  ];

  function updateField(
    key: keyof Pick<SceneDraft, "title" | "locationId" | "context" | "conflict">,
    value: string,
  ) {
    setDraft((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function updateEnrichmentField(key: keyof SceneEnrichment, value: string) {
    setDraft((current) => ({
      ...current,
      enrichment: {
        ...current.enrichment,
        [key]: value,
      },
    }));
  }

  function updateSceneCharacter(
    characterId: string,
    key: keyof SceneCharacterDraft,
    value: string,
  ) {
    setDraft((current) => ({
      ...current,
      characters: current.characters.map((entry) =>
        entry.characterId === characterId ? { ...entry, [key]: value } : entry,
      ),
    }));
  }

  function buildFormData() {
    return buildSceneDraftFormData(initialScene.id, draft);
  }

  function handleGenerateEnrichment() {
    setMessage("");
    setErrorMessage("");

    startGenerating(async () => {
      const result = await generateEnrichmentAction(buildFormData());

      if (result.error || !result.enrichment) {
        setErrorMessage(result.error ?? "生成场景补强失败。");
        return;
      }

      setDraft((current) => ({
        ...current,
        enrichment: result.enrichment ?? createEmptySceneEnrichment(),
      }));
      setMessage("补强已更新。");
    });
  }

  function handleSave() {
    setMessage("");
    setErrorMessage("");

    startSaving(async () => {
      const result = await saveAction(buildFormData());

      if (result.error || !result.scene) {
        setErrorMessage(result.error ?? "保存场景失败。");
        return;
      }

      setDraft(normalizeSceneDraft(result.scene));
      setMessage(result.saved ? "场景已保存。" : "场景已更新。");
    });
  }

  useGSAP(
    () => {
      const scope = rootRef.current;

      if (!scope) {
        return;
      }

      gsap.fromTo(
        scope.querySelectorAll("[data-canvas-node]"),
        { autoAlpha: 0, y: 18, scale: 0.96 },
        {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          duration: 0.42,
          stagger: 0.045,
          ease: "power2.out",
          overwrite: "auto",
        },
      );

      const selectedNode = scope.querySelector('[data-selected="true"]');
      if (selectedNode) {
        gsap.fromTo(
          selectedNode,
          { scale: 0.985 },
          { scale: 1, duration: 0.28, ease: "power2.out", overwrite: "auto" },
        );
      }

      gsap.fromTo(
        scope.querySelectorAll("[data-inspector-panel]"),
        { autoAlpha: 0, x: 16 },
        { autoAlpha: 1, x: 0, duration: 0.3, ease: "power2.out", overwrite: "auto" },
      );
    },
    {
      scope: rootRef,
      dependencies: [
        selectedTarget.type,
        selectedTarget.type === "scene" ? "scene" : selectedTarget.id,
        draft.characters.length,
        draft.locationId,
      ],
      revertOnUpdate: true,
    },
  );

  useEffect(() => {
    let disposed = false;
    let frameId = 0;
    let resizeObserver: ResizeObserver | null = null;
    let renderer: import("three").WebGLRenderer | null = null;
    const disposables: Array<{ dispose: () => void }> = [];

    async function mountThree() {
      const canvas = canvasRef.current;
      const host = canvas?.parentElement;

      if (!canvas || !host) {
        return;
      }

      const THREE = await import("three");

      if (disposed) {
        return;
      }

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
      camera.position.z = 12;

      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));

      const amberGeometry = new THREE.BufferGeometry();
      const steelGeometry = new THREE.BufferGeometry();
      const amberMaterial = new THREE.PointsMaterial({
        color: 0xe9c349,
        size: 0.09,
        transparent: true,
        opacity: 0.8,
      });
      const steelMaterial = new THREE.PointsMaterial({
        color: 0xbfc6db,
        size: 0.05,
        transparent: true,
        opacity: 0.36,
      });

      disposables.push(amberGeometry, steelGeometry, amberMaterial, steelMaterial);

      const amberCount = 44;
      const steelCount = 30;
      const amberPositions = new Float32Array(amberCount * 3);
      const steelPositions = new Float32Array(steelCount * 3);
      const amberBase = new Float32Array(amberCount * 3);
      const steelBase = new Float32Array(steelCount * 3);

      for (let index = 0; index < amberCount; index += 1) {
        const offset = index * 3;
        const x = (Math.random() - 0.5) * 15;
        const y = (Math.random() - 0.5) * 10;
        const z = (Math.random() - 0.5) * 5;
        amberPositions[offset] = x;
        amberPositions[offset + 1] = y;
        amberPositions[offset + 2] = z;
        amberBase[offset] = x;
        amberBase[offset + 1] = y;
        amberBase[offset + 2] = z;
      }

      for (let index = 0; index < steelCount; index += 1) {
        const offset = index * 3;
        const x = (Math.random() - 0.5) * 16;
        const y = (Math.random() - 0.5) * 11;
        const z = (Math.random() - 0.5) * 4;
        steelPositions[offset] = x;
        steelPositions[offset + 1] = y;
        steelPositions[offset + 2] = z;
        steelBase[offset] = x;
        steelBase[offset + 1] = y;
        steelBase[offset + 2] = z;
      }

      amberGeometry.setAttribute("position", new THREE.BufferAttribute(amberPositions, 3));
      steelGeometry.setAttribute("position", new THREE.BufferAttribute(steelPositions, 3));

      const amberPoints = new THREE.Points(amberGeometry, amberMaterial);
      const steelPoints = new THREE.Points(steelGeometry, steelMaterial);
      scene.add(amberPoints);
      scene.add(steelPoints);

      const clock = new THREE.Clock();

      const resize = () => {
        const width = host.clientWidth;
        const height = host.clientHeight;
        camera.aspect = width / Math.max(height, 1);
        camera.updateProjectionMatrix();
        renderer?.setSize(width, height, false);
      };

      resize();
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(host);

      const amberPositionAttribute = amberGeometry.getAttribute("position");
      const steelPositionAttribute = steelGeometry.getAttribute("position");

      const animate = () => {
        if (disposed) {
          return;
        }

        const elapsed = clock.getElapsedTime();

        for (let index = 0; index < amberCount; index += 1) {
          const offset = index * 3;
          amberPositions[offset] = amberBase[offset] + Math.sin(elapsed * 0.42 + index) * 0.12;
          amberPositions[offset + 1] =
            amberBase[offset + 1] + Math.cos(elapsed * 0.55 + index * 0.6) * 0.16;
          amberPositions[offset + 2] =
            amberBase[offset + 2] + Math.sin(elapsed * 0.3 + index * 0.2) * 0.06;
        }

        for (let index = 0; index < steelCount; index += 1) {
          const offset = index * 3;
          steelPositions[offset] =
            steelBase[offset] + Math.cos(elapsed * 0.24 + index * 0.35) * 0.08;
          steelPositions[offset + 1] =
            steelBase[offset + 1] + Math.sin(elapsed * 0.32 + index * 0.5) * 0.12;
        }

        amberPositionAttribute.needsUpdate = true;
        steelPositionAttribute.needsUpdate = true;
        amberPoints.rotation.z = elapsed * 0.03;
        steelPoints.rotation.z = -elapsed * 0.02;

        renderer?.render(scene, camera);
        frameId = window.requestAnimationFrame(animate);
      };

      animate();
    }

    void mountThree();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      resizeObserver?.disconnect();
      for (const resource of disposables) {
        resource.dispose();
      }
      renderer?.dispose();
    };
  }, []);

  return (
    <WorkbenchMotion
      as="section"
      kind="panel"
      className="kv-scene-story-shell rounded-[26px] border border-slate-700/70 bg-slate-950/40 p-5 shadow-[0_20px_55px_rgba(0,0,0,0.18)]"
    >
      <div ref={rootRef} className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <span className="kv-scene-chip kv-scene-chip--static">
                <span>{hasEnrichment ? "已补强" : "待补强"}</span>
              </span>
              <span className="kv-scene-chip kv-scene-chip--static">
                <span>{attachedCharacters.length} 角色</span>
              </span>
              <span className="kv-scene-chip kv-scene-chip--static">
                <span>{dialogueCandidateCount} 草案</span>
              </span>
            </div>
            <h3 className="text-2xl font-semibold text-slate-100">
              {draft.title.trim() || "新场景"}
            </h3>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleGenerateEnrichment}
              disabled={isGenerating}
              className={quietButtonClassName}
            >
              {isGenerating ? "补强中..." : "生成补强"}
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className={primaryButtonClassName}
            >
              {isSaving ? "保存中..." : "保存场景"}
            </button>
            <Link href={buildScenesModeHref({ projectId, chapterId: initialScene.chapterId, mode: "snowflake", stage: 7 })} className={quietButtonClassName}>
              查看来源
            </Link>
          </div>
        </div>

        <div className="kv-scene-canvas-board">
          <canvas ref={canvasRef} className="kv-scene-canvas-board__background" />

          <svg
            className="kv-scene-canvas-board__lines"
            viewBox="0 0 1000 760"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M 500 364 C 430 274, 380 210, 310 170" className="kv-scene-canvas-line" />
            <path d="M 500 364 C 570 274, 630 206, 710 170" className="kv-scene-canvas-line" />
            <path d="M 500 392 C 500 460, 500 530, 500 618" className="kv-scene-canvas-line" />
            <path
              d="M 500 380 C 645 380, 772 368, 866 348"
              className="kv-scene-canvas-line kv-scene-canvas-line--faint"
            />
            <path
              d="M 500 380 C 352 380, 226 390, 136 410"
              className="kv-scene-canvas-line kv-scene-canvas-line--faint"
            />
          </svg>

          {previousScene ? (
            <Link
              href={previousScene.href}
              data-canvas-node
              data-selected="false"
              className="kv-scene-node kv-scene-node--ghost kv-scene-node--prev"
            >
              <span className="kv-scene-node__eyebrow">上一场</span>
              <strong>{previousScene.title}</strong>
              {previousScene.summary ? <p>{previousScene.summary}</p> : null}
            </Link>
          ) : null}

          {nextScene ? (
            <Link
              href={nextScene.href}
              data-canvas-node
              data-selected="false"
              className="kv-scene-node kv-scene-node--ghost kv-scene-node--next"
            >
              <span className="kv-scene-node__eyebrow">下一场</span>
              <strong>{nextScene.title}</strong>
              {nextScene.summary ? <p>{nextScene.summary}</p> : null}
            </Link>
          ) : null}

          <button
            type="button"
            data-canvas-node
            data-selected={selectedTarget.type === "scene" ? "true" : "false"}
            onClick={() => setSelectedTarget({ type: "scene" })}
            className="kv-scene-node kv-scene-node--scene"
          >
            <span className="kv-scene-node__badge">当前场景</span>
            <h4>{draft.title.trim() || "新场景"}</h4>
            <p className="kv-scene-node__meta">
              {currentLocation?.name.trim() || "未设场地"}
              {hiddenCharacterCount > 0 ? ` · 另有 ${hiddenCharacterCount} 名角色` : ""}
            </p>
            <p className="kv-scene-node__summary">{storyPreview}</p>
            <div className="kv-scene-node__signals" aria-hidden="true">
              {storySignals.map((isActive, index) => (
                <span key={index} className={isActive ? "is-active" : undefined} />
              ))}
            </div>
          </button>

          {attachedCharacters.slice(0, 4).map((character, index) => {
            const sceneCharacter = draft.characters.find((entry) => entry.characterId === character.id);
            const summary = sceneCharacter
              ? getSceneCharacterSummary({
                  characterId: sceneCharacter.characterId,
                  activePeriod: sceneCharacter.activePeriod,
                  emotionalState: sceneCharacter.emotionalState,
                  goals: parseSceneCharacterLineList(sceneCharacter.goalsText),
                  constraints: parseSceneCharacterLineList(sceneCharacter.constraintsText),
                })
              : null;

            return (
              <button
                key={character.id}
                type="button"
                data-canvas-node
                data-selected={
                  selectedTarget.type === "character" && selectedTarget.id === character.id
                    ? "true"
                    : "false"
                }
                onClick={() => setSelectedTarget({ type: "character", id: character.id })}
                className={`kv-scene-node ${getCanvasCharacterSlot(index)}`}
              >
                <span className="kv-scene-node__eyebrow">角色</span>
                <h5>{character.name.trim() || "新角色"}</h5>
                <p className="kv-scene-node__summary">
                  {summary?.emotionalStatePreview ||
                    summarizeText(character.motivation, 44) ||
                    "点击查看角色细节"}
                </p>
              </button>
            );
          })}

          <div className="kv-scene-canvas__atlas">
            {atlasLocations.length > 0 ? (
              atlasLocations.map((location) => (
                <button
                  key={location.id}
                  type="button"
                  data-canvas-node
                  data-selected={
                    selectedTarget.type === "location" && selectedTarget.id === location.id
                      ? "true"
                      : "false"
                  }
                  onClick={() => setSelectedTarget({ type: "location", id: location.id })}
                  className={[
                    "kv-scene-node",
                    "kv-scene-node--location",
                    location.id === draft.locationId ? "kv-scene-node--location-current" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <span className="kv-scene-node__eyebrow">场地</span>
                  <h5>{location.name.trim() || "新场地"}</h5>
                  <p className="kv-scene-node__summary">
                    {summarizeText(location.description || location.atmosphere, 56) || "暂无描述"}
                  </p>
                </button>
              ))
            ) : (
              <button
                type="button"
                data-canvas-node
                data-selected={selectedTarget.type === "location" ? "true" : "false"}
                onClick={() => setSelectedTarget({ type: "location", id: "" })}
                className="kv-scene-node kv-scene-node--location kv-scene-node--location-empty"
              >
                <span className="kv-scene-node__eyebrow">场地</span>
                <h5>还没有场地</h5>
                <p className="kv-scene-node__summary">先去项目里补全场地资料。</p>
              </button>
            )}
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4">
            {availableCharacters.length > 0 ? (
              <WorkbenchMotion
                kind="panel"
                className="rounded-[24px] border border-slate-700/70 bg-slate-950/50 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">待加入角色</p>
                  <span className="text-sm text-slate-400">{availableCharacters.length} 个可用</span>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {availableCharacters.map((character) => (
                    <form action={addCharacterAction} key={character.id}>
                      <input type="hidden" name="projectId" value={projectId} />
                      <input type="hidden" name="sceneId" value={initialScene.id} />
                      <input type="hidden" name="characterId" value={character.id} />
                      <button type="submit" className="kv-scene-chip">
                        <span>{character.name.trim() || "新角色"}</span>
                        <span className="kv-scene-chip__action">加入</span>
                      </button>
                    </form>
                  ))}
                </div>
              </WorkbenchMotion>
            ) : null}

            <FormalSceneDialoguePlanner
              projectId={projectId}
              sceneId={initialScene.id}
              initialPlan={initialScene.dialoguePlan}
              initialCandidates={initialScene.draftCandidates}
              characters={attachedCharacters}
              generateAction={generateDialogueCandidateAction}
              applyAction={applyDialogueCandidateAction}
              saveAction={saveDialoguePlanAction}
              deleteAction={deleteDialogueCandidateAction}
            />
          </div>

          <WorkbenchMotion
            kind="panel"
            data-inspector-panel
            className="rounded-[24px] border border-slate-700/70 bg-slate-950/55 p-4"
          >
            {selectedTarget.type === "scene" ? (
              <div className="space-y-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">场景详情</p>
                  <h4 className="mt-2 text-xl font-semibold text-slate-100">
                    {draft.title.trim() || "新场景"}
                  </h4>
                </div>

                <label className="block">
                  <span className={compactLabelClassName}>标题</span>
                  <input
                    value={draft.title}
                    onChange={(event) => updateField("title", event.target.value)}
                    className={inputClassName}
                  />
                </label>

                <label className="block">
                  <span className={compactLabelClassName}>场地</span>
                  <select
                    value={draft.locationId}
                    onChange={(event) => updateField("locationId", event.target.value)}
                    className={inputClassName}
                  >
                    <option value="">未设场地</option>
                    {locations.map((location) => (
                      <option key={location.id} value={location.id}>
                        {location.name || location.id}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className={compactLabelClassName}>正文上下文</span>
                  <textarea
                    rows={6}
                    value={draft.context}
                    onChange={(event) => updateField("context", event.target.value)}
                    className={inputClassName}
                  />
                </label>

                <label className="block">
                  <span className={compactLabelClassName}>核心冲突</span>
                  <textarea
                    rows={4}
                    value={draft.conflict}
                    onChange={(event) => updateField("conflict", event.target.value)}
                    className={inputClassName}
                  />
                </label>

                <div className="grid gap-3">
                  <label className="block">
                    <span className={compactLabelClassName}>目标</span>
                    <textarea
                      rows={2}
                      value={draft.enrichment.goal}
                      onChange={(event) => updateEnrichmentField("goal", event.target.value)}
                      className={inputClassName}
                    />
                  </label>

                  <label className="block">
                    <span className={compactLabelClassName}>障碍</span>
                    <textarea
                      rows={2}
                      value={draft.enrichment.obstacle}
                      onChange={(event) => updateEnrichmentField("obstacle", event.target.value)}
                      className={inputClassName}
                    />
                  </label>

                  <label className="block">
                    <span className={compactLabelClassName}>转折</span>
                    <textarea
                      rows={2}
                      value={draft.enrichment.turn}
                      onChange={(event) => updateEnrichmentField("turn", event.target.value)}
                      className={inputClassName}
                    />
                  </label>

                  <label className="block">
                    <span className={compactLabelClassName}>结果</span>
                    <textarea
                      rows={2}
                      value={draft.enrichment.outcome}
                      onChange={(event) => updateEnrichmentField("outcome", event.target.value)}
                      className={inputClassName}
                    />
                  </label>
                </div>
              </div>
            ) : null}

            {selectedTarget.type === "character" ? (
              selectedCharacter && selectedCharacterDraft ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-500">角色详情</p>
                      <h4 className="mt-2 text-xl font-semibold text-slate-100">
                        {selectedCharacter.name.trim() || "新角色"}
                      </h4>
                      {selectedCharacter.motivation.trim() ? (
                        <p className="mt-2 text-sm leading-6 text-slate-400">
                          {selectedCharacter.motivation.trim()}
                        </p>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedTarget({ type: "scene" })}
                      className={quietButtonClassName}
                    >
                      返回场景
                    </button>
                  </div>

                  <label className="block">
                    <span className={compactLabelClassName}>活动时段</span>
                    <input
                      value={selectedCharacterDraft.activePeriod}
                      onChange={(event) =>
                        updateSceneCharacter(
                          selectedCharacterDraft.characterId,
                          "activePeriod",
                          event.target.value,
                        )
                      }
                      className={inputClassName}
                    />
                  </label>

                  <label className="block">
                    <span className={compactLabelClassName}>情绪状态</span>
                    <input
                      value={selectedCharacterDraft.emotionalState}
                      onChange={(event) =>
                        updateSceneCharacter(
                          selectedCharacterDraft.characterId,
                          "emotionalState",
                          event.target.value,
                        )
                      }
                      className={inputClassName}
                    />
                  </label>

                  <label className="block">
                    <span className={compactLabelClassName}>场景目标</span>
                    <textarea
                      rows={4}
                      value={selectedCharacterDraft.goalsText}
                      onChange={(event) =>
                        updateSceneCharacter(
                          selectedCharacterDraft.characterId,
                          "goalsText",
                          event.target.value,
                        )
                      }
                      className={inputClassName}
                    />
                  </label>

                  <label className="block">
                    <span className={compactLabelClassName}>限制</span>
                    <textarea
                      rows={4}
                      value={selectedCharacterDraft.constraintsText}
                      onChange={(event) =>
                        updateSceneCharacter(
                          selectedCharacterDraft.characterId,
                          "constraintsText",
                          event.target.value,
                        )
                      }
                      className={inputClassName}
                    />
                  </label>

                  <form action={removeCharacterAction}>
                    <input type="hidden" name="projectId" value={projectId} />
                    <input type="hidden" name="sceneId" value={initialScene.id} />
                    <input type="hidden" name="characterId" value={selectedCharacter.id} />
                    <button
                      type="submit"
                      className="inline-flex rounded-full border border-rose-500/40 px-3 py-2 text-sm font-semibold text-rose-200 transition hover:border-rose-400 hover:bg-rose-500/10"
                    >
                      移出场景
                    </button>
                  </form>
                </div>
              ) : (
                <p className="text-sm text-slate-400">未找到角色数据。</p>
              )
            ) : null}

            {selectedTarget.type === "location" ? (
              selectedLocation ? (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-500">场地详情</p>
                      <h4 className="mt-2 text-xl font-semibold text-slate-100">
                        {selectedLocation.name.trim() || "新场地"}
                      </h4>
                    </div>

                    {draft.locationId !== selectedLocation.id ? (
                      <button
                        type="button"
                        onClick={() => updateField("locationId", selectedLocation.id)}
                        className={primaryButtonClassName}
                      >
                        设为当前场地
                      </button>
                    ) : (
                      <span className="rounded-full border border-amber-300/20 bg-amber-300/10 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.24em] text-amber-200">
                        当前场地
                      </span>
                    )}
                  </div>

                  {selectedLocation.description.trim() ? (
                    <div>
                      <span className={compactLabelClassName}>描述</span>
                      <p className="text-sm leading-6 text-slate-300">
                        {selectedLocation.description.trim()}
                      </p>
                    </div>
                  ) : null}

                  {selectedLocation.atmosphere.trim() ? (
                    <div>
                      <span className={compactLabelClassName}>氛围</span>
                      <p className="text-sm leading-6 text-slate-300">
                        {selectedLocation.atmosphere.trim()}
                      </p>
                    </div>
                  ) : null}

                  {selectedLocation.visualTags.length > 0 ? (
                    <div>
                      <span className={compactLabelClassName}>视觉标签</span>
                      <div className="flex flex-wrap gap-2">
                        {selectedLocation.visualTags.map((tag) => (
                          <span key={tag} className="kv-scene-chip kv-scene-chip--static">
                            <span>{tag}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {selectedLocation.connectedTo.length > 0 ? (
                    <div>
                      <span className={compactLabelClassName}>连接场地</span>
                      <p className="text-sm leading-6 text-slate-400">
                        {selectedLocation.connectedTo.join(" · ")}
                      </p>
                    </div>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs uppercase tracking-[0.2em] text-slate-500">场地详情</p>
                  <p className="text-sm text-slate-400">这个项目还没有可用场地。</p>
                </div>
              )
            ) : null}
          </WorkbenchMotion>
        </div>

        {message ? (
          <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm leading-6 text-emerald-100">
            {message}
          </div>
        ) : null}

        {errorMessage ? (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm leading-6 text-rose-100">
            {errorMessage}
          </div>
        ) : null}
      </div>
    </WorkbenchMotion>
  );
}
