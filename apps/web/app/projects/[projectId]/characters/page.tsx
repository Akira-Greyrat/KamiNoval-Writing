import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { createId } from "@kaminoval/common";
import {
  getCharacterNarrativeName,
  isCharacterIdentityConcealed,
  type FlavorTag,
  type Period,
} from "@kaminoval/domain";
import { GlassPanel, SectionLabel, WorkbenchShell } from "@kaminoval/ui";

import { getProjectProgressLabel } from "../../../../lib/project-summary";
import { parseDesktopImagePath, storeProjectImageAsset } from "../../../../lib/project-asset-upload";
import { createCharacterTrashItem } from "../../../../lib/project-trash";
import {
  resolveCharacterGender,
  resolveCharacterPortrait,
} from "../../../../lib/character-portrait";
import { getStorage } from "../../../../lib/storage";
import { loadProjectForRender } from "../../../../lib/project-loader";
import { CharacterRadarEditor } from "./character-radar-editor";
import { CharacterTagsEditor } from "./character-tags-editor";
import { CharacterTimelineEditor } from "./character-timeline-editor";
import { CharacterDrawPanel } from "./character-draw-panel";
import { ConfirmDeleteCharacterButton } from "./confirm-delete-character-button";
import { ExportCharacterButton } from "./export-character-button";
import { AssetImportExportPanel } from "../asset-import-export-panel";
import { ImageUploadButton } from "../image-upload-button";
import { KunProjectSidebar } from "../kun-project-sidebar";
import { ProjectNodeContextLink } from "../workspace-item-context-link";

interface CharacterListPageProps {
  params: Promise<{
    projectId: string;
  }>;
  searchParams: Promise<{
    characterId?: string;
  }>;
}

const primaryButtonClassName =
  "kv-desktop-action-fill kv-desktop-action-fill--dark inline-flex items-center justify-center rounded-[12px] bg-sky-500 px-3.5 py-2 text-sm font-semibold text-white hover:bg-sky-500";
const secondaryButtonClassName =
  "kv-desktop-action-fill kv-desktop-action-fill--light inline-flex items-center justify-center rounded-[12px] border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-white";
const dangerButtonClassName =
  "kv-desktop-action-fill kv-desktop-action-fill--danger inline-flex items-center justify-center rounded-[12px] border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50";
const editorInputClassName =
  "w-full rounded-[12px] border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus:border-sky-400";

function summarize(value: string, fallback: string) {
  const normalized = value.trim();

  if (!normalized) {
    return fallback;
  }

  return normalized.length > 120 ? `${normalized.slice(0, 117)}...` : normalized;
}

function parseTextLines(value: unknown) {
  return String(value ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function parseCharacterTags(value: FormDataEntryValue | null) {
  try {
    const parsed = JSON.parse(String(value ?? "[]"));

    if (!Array.isArray(parsed)) return [];

    return parsed.reduce<string[]>((tags, entry) => {
      const tag =
        typeof entry === "string"
          ? entry.trim().replace(/\s+/gu, " ").slice(0, 24)
          : "";
      const exists = tags.some(
        (current) => current.localeCompare(tag, "zh-CN", { sensitivity: "accent" }) === 0,
      );
      return tag && !exists && tags.length < 12 ? [...tags, tag] : tags;
    }, []);
  } catch {
    return [];
  }
}

function parsePeriodsJson(value: FormDataEntryValue | null): Period[] {
  try {
    const parsed = JSON.parse(String(value ?? "[]"));

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.slice(0, 12).map((entry): Period => {
      const rawSkillChanges = Array.isArray(entry?.skillChanges) ? entry.skillChanges : [];

      return {
        keyEvents: Array.isArray(entry?.keyEvents)
          ? entry.keyEvents.map((item: unknown) => String(item).trim()).filter(Boolean)
          : parseTextLines(entry?.keyEvents),
        name: String(entry?.name ?? "").trim() || "未命名时期",
        personalityShift: String(entry?.personalityShift ?? "").trim(),
        promptModifier: String(entry?.promptModifier ?? "").trim(),
        skillChanges: rawSkillChanges.slice(0, 12).map((change: any) => ({
          newLevel: Number.isFinite(Number(change?.newLevel)) ? Number(change.newLevel) : 1,
          newTags: Array.isArray(change?.newTags)
            ? change.newTags.map((tag: unknown) => String(tag).trim()).filter(Boolean)
            : [],
          target: String(change?.target ?? "").trim(),
        })).filter((change: { target: string }) => change.target),
        triggerAuto: Boolean(entry?.triggerAuto),
        triggerCondition: String(entry?.triggerCondition ?? "").trim(),
      };
    });
  } catch {
    return [];
  }
}

function parseFlavorTagsJson(value: FormDataEntryValue | null): FlavorTag[] {
  try {
    const parsed = JSON.parse(String(value ?? "[]"));

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.slice(0, 5).map((entry): FlavorTag => ({
      description: String(entry?.description ?? "").trim(),
      intensity: Math.min(1, Math.max(0, Number(entry?.intensity) || 0)),
      name: String(entry?.name ?? "").trim(),
    })).filter((entry) => entry.name);
  } catch {
    return [];
  }
}

function createEmptyCharacter() {
  return {
    id: createId("character"),
    name: "新角色",
    narrativeAlias: undefined,
    identityStatus: "revealed" as const,
    gender: "female" as const,
    imagePath: "",
    appearance: "",
    personality: "",
    backstory: "",
    motivation: "",
    tags: [],
    behaviorPatterns: [],
    flavorTags: [],
    capabilities: [],
    periods: [],
    relationships: [],
    promptTemplate: undefined,
  };
}

async function createCharacterAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  const character = createEmptyCharacter();
  project.characters.unshift(character);
  project.modifiedAt = new Date().toISOString();

  await storage.saveProject(project);
  redirect(`/projects/${projectId}/characters?characterId=${character.id}`);
}

async function saveCharacterAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const characterId = String(formData.get("characterId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  const character = project.characters.find((entry) => entry.id === characterId);

  if (!character) {
    notFound();
  }

  character.name = String(formData.get("name") ?? "").trim() || "新角色";
  character.narrativeAlias = String(
    formData.get("narrativeAlias") ?? "",
  ).trim().slice(0, 80) || undefined;
  character.identityStatus =
    formData.get("identityStatus") === "concealed" && character.narrativeAlias
      ? "concealed"
      : "revealed";
  character.gender = formData.get("gender") === "male" ? "male" : "female";
  const desktopImagePath = parseDesktopImagePath(formData.get("desktopImagePath"));
  const uploadedImagePath =
    desktopImagePath ??
    (await storeProjectImageAsset({
      entityId: character.id,
      file: formData.get("image"),
      projectId,
      scope: "characters",
    }));

  if (uploadedImagePath) {
    character.imagePath = uploadedImagePath;
  }

  character.appearance = String(formData.get("appearance") ?? "").trim();
  character.motivation = String(formData.get("motivation") ?? "").trim();
  character.personality = String(formData.get("personality") ?? "").trim();
  character.backstory = String(formData.get("backstory") ?? "").trim();
  character.tags = parseCharacterTags(formData.get("tagsJson"));
  if (character.identityStatus === "concealed") {
    character.tags = Array.from(new Set([...character.tags, "未揭名"]));
  } else {
    character.tags = character.tags.filter((tag) => tag !== "未揭名");
  }
  character.behaviorPatterns = parseTextLines(formData.get("behaviorPatterns"));
  character.periods = parsePeriodsJson(formData.get("periodsJson"));
  character.flavorTags = parseFlavorTagsJson(formData.get("flavorTagsJson"));
  project.modifiedAt = new Date().toISOString();

  await storage.saveProject(project);
  redirect(`/projects/${projectId}/characters?characterId=${character.id}`);
}

async function deleteCharacterAction(formData: FormData) {
  "use server";

  const projectId = String(formData.get("projectId") ?? "").trim();
  const characterId = String(formData.get("characterId") ?? "").trim();
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    notFound();
  }

  const deletedAt = new Date().toISOString();
  const deletedCharacter = project.characters.find((character) => character.id === characterId);
  const remainingCharacters = project.characters.filter((character) => character.id !== characterId);

  if (deletedCharacter) {
    const sceneCharacters = project.scenes.flatMap((scene) =>
      scene.characters
        .filter((character) => character.characterId === characterId)
        .map((character) => ({
          sceneId: scene.id,
          character,
        })),
    );
    project.workspaceItems.unshift(createCharacterTrashItem(deletedCharacter, deletedAt, sceneCharacters));
  }

  project.characters = remainingCharacters;
  project.scenes = project.scenes.map((scene) => ({
    ...scene,
    characters: scene.characters.filter((character) => character.characterId !== characterId),
  }));
  project.snowflake.stage3CharacterSummaries = project.snowflake.stage3CharacterSummaries.map((entry) =>
    entry.linkedCharacterId === characterId ? { ...entry, linkedCharacterId: undefined } : entry,
  );
  project.modifiedAt = deletedAt;

  await storage.saveProject(project);
  redirect(`/projects/${projectId}/characters`);
}

export default async function CharacterListPage({ params, searchParams }: CharacterListPageProps) {
  const { projectId } = await params;
  const { characterId: requestedCharacterId } = await searchParams;
  const storage = getStorage();
  const project = await loadProjectForRender(projectId);

  if (!project) {
    notFound();
  }

  const importedCharacterIds = new Set(
    project.snowflake.stage3CharacterSummaries
      .map((entry) => entry.linkedCharacterId)
      .filter((value): value is string => Boolean(value)),
  );
  const selectedCharacter = requestedCharacterId
    ? project.characters.find((entry) => entry.id === requestedCharacterId) ?? null
    : null;

  if (requestedCharacterId && !selectedCharacter) {
    notFound();
  }

  const currentStageLabel = getProjectProgressLabel(project.snowflake.currentStage);
  const relatedScenes = selectedCharacter
    ? project.scenes.filter((scene) => scene.characters.some((entry) => entry.characterId === selectedCharacter.id))
    : [];

  return (
    <WorkbenchShell
      className="kv-project-workbench kv-project-workbench--kun"
      description=""
      eyebrow="角色档案"
      leftRail={
        <KunProjectSidebar
          activeArea="characters"
          activeCharacterId={selectedCharacter?.id}
          project={project}
        />
      }
      tabTitle={selectedCharacter?.name || "角色档案"}
      title={`${project.name} · 角色`}
      variant="detail"
    >
      <div className="kv-entity-page">
        {!selectedCharacter ? (
          <GlassPanel className="kv-entity-library-shell">
            <div className="kv-entity-page__header">
              <div>
                <SectionLabel>角色目录</SectionLabel>
                <h2>角色档案</h2>
                <p>以卡片方式管理人物，点击卡片进入独立详情页继续编辑。</p>
              </div>
              <div className="kv-entity-page__header-actions">
                <form action={createCharacterAction}>
                  <input type="hidden" name="projectId" value={project.id} />
                  <button type="submit" className={primaryButtonClassName}>
                    新建角色
                  </button>
                </form>
                <AssetImportExportPanel label="角色" projectId={project.id} type="characters" />
              </div>
            </div>

            <CharacterDrawPanel projectId={project.id} />

            {project.characters.length > 0 ? (
              <div className="kv-entity-card-grid" aria-label="角色列表">
                {project.characters.map((character) => {
                  const relatedSceneCount = project.scenes.filter((scene) =>
                    scene.characters.some((entry) => entry.characterId === character.id),
                  ).length;
                  const imported = importedCharacterIds.has(character.id);

                  return (
                    <ProjectNodeContextLink
                      key={character.id}
                      href={`/projects/${project.id}/characters?characterId=${character.id}`}
                      kind="character"
                      label={getCharacterNarrativeName(character) || "新角色"}
                      nodeId={character.id}
                      projectId={project.id}
                      className="kv-entity-card"
                    >
                      <span className="kv-entity-card__image" aria-hidden="true">
                        <img src={resolveCharacterPortrait(character)} alt="" />
                      </span>
                      <span className="kv-entity-card__copy">
                        <strong>{getCharacterNarrativeName(character) || "新角色"}</strong>
                        <em>{summarize(character.motivation, character.personality || "等待补充角色目标。")}</em>
                      </span>
                      <span className="kv-entity-card__meta">
                        {relatedSceneCount > 0 ? <span>{relatedSceneCount} 场景</span> : null}
                        {imported ? <span>雪花导入</span> : null}
                        {isCharacterIdentityConcealed(character) ? <span>未揭名</span> : null}
                        {(character.tags ?? []).filter((tag) => tag !== "未揭名").map((tag) => (
                          <span key={tag}>{tag}</span>
                        ))}
                      </span>
                    </ProjectNodeContextLink>
                  );
                })}
              </div>
            ) : (
              <div className="kv-entity-empty">
                <strong>还没有角色</strong>
                <p>先创建第一名角色，再把人物挂到章节和场景里。</p>
              </div>
            )}
          </GlassPanel>
        ) : (
          <div key={selectedCharacter.id} className="kv-entity-detail">
            <section className="kv-entity-hero kv-entity-hero--radar">
              <div className="kv-entity-hero__media">
                <a
                  className="kv-entity-hero__image-preview"
                  href="#kv-character-image-preview"
                  aria-label={`放大预览 ${selectedCharacter.name || "角色"}头像`}
                  title="点击放大预览"
                >
                  <img
                    src={resolveCharacterPortrait(selectedCharacter)}
                    alt={selectedCharacter.name || "角色图片"}
                  />
                </a>
                <ImageUploadButton
                  entityId={selectedCharacter.id}
                  formId="kv-character-editor-form"
                  label="上传"
                  projectId={project.id}
                  scope="characters"
                  title="上传角色图片"
                />
              </div>
              <div id="kv-character-image-preview" className="kv-image-lightbox" aria-label="角色头像预览">
                <div className="kv-image-lightbox__backdrop" aria-hidden="true" />
                <img src={resolveCharacterPortrait(selectedCharacter)} alt={`${selectedCharacter.name || "角色"}头像大图`} />
                <a className="kv-image-lightbox__close" href="#" aria-label="关闭头像预览">×</a>
              </div>
              <div className="kv-entity-hero__copy">
                <SectionLabel>{importedCharacterIds.has(selectedCharacter.id) ? "雪花导入" : "独立档案"}</SectionLabel>
                <label className="kv-entity-hero__name-field">
                    <span>档案姓名（内部）</span>
                  <input
                    name="name"
                    form="kv-character-editor-form"
                    defaultValue={selectedCharacter.name}
                    className={editorInputClassName}
                    aria-label="角色名"
                  />
                </label>
                <p>{summarize(selectedCharacter.appearance, selectedCharacter.personality || "补充外观、气质和第一印象。")}</p>
                <div className="kv-entity-hero__chips">
                  <span>{currentStageLabel}</span>
                  {relatedScenes.length > 0 ? <span>{relatedScenes.length} 个关联场景</span> : null}
                </div>
                <div className="kv-entity-hero__facts">
                  <span>
                    <b>{selectedCharacter.behaviorPatterns.length}</b>
                    行为
                  </span>
                  <span>
                    <b>{selectedCharacter.periods.length}</b>
                    时期
                  </span>
                  <span>
                    <b>{selectedCharacter.relationships.length}</b>
                    关系
                  </span>
                  <span>
                    <b>{selectedCharacter.capabilities.length}</b>
                    能力
                  </span>
                </div>
              </div>
              <CharacterRadarEditor
                key={`${selectedCharacter.id}-radar`}
                capabilitiesCount={selectedCharacter.capabilities.length}
                formId="kv-character-editor-form"
                initialTags={selectedCharacter.flavorTags}
                periodsCount={selectedCharacter.periods.length}
                relationshipsCount={selectedCharacter.relationships.length}
              />
            </section>

            <div className="kv-entity-detail__grid kv-entity-detail__grid--single">
              <form id="kv-character-editor-form" action={saveCharacterAction} className="kv-entity-form">
                <input type="hidden" name="projectId" value={project.id} />
                <input type="hidden" name="characterId" value={selectedCharacter.id} />

                <GlassPanel className="kv-entity-panel">
                  <SectionLabel>基础档案</SectionLabel>
                  <div className="kv-entity-form__grid">
                    <CharacterTagsEditor
                      formId="kv-character-editor-form"
                      initialTags={selectedCharacter.tags ?? []}
                    />
                    <label>
                      <span>剧情代称</span>
                      <input
                        name="narrativeAlias"
                        defaultValue={selectedCharacter.narrativeAlias ?? ""}
                        className={editorInputClassName}
                        placeholder="例如：井底的声音、黑衣修行者"
                      />
                      <small>姓名尚未在剧情中公布时，所有生成内容将使用这个代称。</small>
                    </label>
                    <div className="kv-entity-form__identity-controls">
                      <fieldset className="kv-entity-form__gender">
                        <legend>姓名公开状态</legend>
                        <label>
                          <input
                            type="radio"
                            name="identityStatus"
                            value="concealed"
                            defaultChecked={isCharacterIdentityConcealed(selectedCharacter)}
                          />
                          <span>未揭名（使用代称）</span>
                        </label>
                        <label>
                          <input
                            type="radio"
                            name="identityStatus"
                            value="revealed"
                            defaultChecked={!isCharacterIdentityConcealed(selectedCharacter)}
                          />
                          <span>姓名已公开</span>
                        </label>
                      </fieldset>
                      <fieldset className="kv-entity-form__gender">
                        <legend>性别</legend>
                        <label>
                          <input
                            type="radio"
                            name="gender"
                            value="female"
                            defaultChecked={resolveCharacterGender(selectedCharacter) === "female"}
                          />
                          <span>女</span>
                        </label>
                        <label>
                          <input
                            type="radio"
                            name="gender"
                            value="male"
                            defaultChecked={resolveCharacterGender(selectedCharacter) === "male"}
                          />
                          <span>男</span>
                        </label>
                      </fieldset>
                      <small>
                        未揭名角色仍有完整档案，但正文、大纲和摘要不会提前显示档案姓名。
                      </small>
                    </div>
                    <label>
                      <span>外观关键词</span>
                      <textarea
                        name="appearance"
                        rows={5}
                        defaultValue={selectedCharacter.appearance}
                        className={editorInputClassName}
                      />
                    </label>
                    <label>
                      <span>性格与气质</span>
                      <textarea
                        name="personality"
                        rows={5}
                        defaultValue={selectedCharacter.personality}
                        className={editorInputClassName}
                      />
                    </label>
                    <label>
                      <span>核心驱动</span>
                      <textarea
                        name="motivation"
                        rows={5}
                        defaultValue={selectedCharacter.motivation}
                        className={editorInputClassName}
                      />
                    </label>
                    <label className="kv-entity-form__wide">
                      <span>行为模式</span>
                      <textarea
                        name="behaviorPatterns"
                        rows={4}
                        defaultValue={selectedCharacter.behaviorPatterns.join("\n")}
                        className={editorInputClassName}
                        placeholder="每行一条：触发条件/心理惯性 → 可能行动方向 → 风险或约束"
                      />
                    </label>
                    <label className="kv-entity-form__wide">
                      <span>背景故事</span>
                      <textarea
                        name="backstory"
                        rows={4}
                        defaultValue={selectedCharacter.backstory}
                        className={editorInputClassName}
                      />
                    </label>
                  </div>
                  <div className="kv-entity-form__actions">
                    <button type="submit" className={primaryButtonClassName}>
                      保存角色
                    </button>
                    <ExportCharacterButton character={selectedCharacter} projectId={project.id} projectName={project.name} className={secondaryButtonClassName} />
                    <ConfirmDeleteCharacterButton
                      className={dangerButtonClassName}
                      formAction={deleteCharacterAction}
                    >
                      删除角色
                    </ConfirmDeleteCharacterButton>
                  </div>
                </GlassPanel>
                <div id="character-timeline">
                  <GlassPanel className="kv-entity-panel kv-entity-panel--timeline">
                    <CharacterTimelineEditor
                      key={`${selectedCharacter.id}-timeline`}
                      baseProfile={{
                        appearance: selectedCharacter.appearance,
                        backstory: selectedCharacter.backstory,
                        motivation: selectedCharacter.motivation,
                        name: selectedCharacter.name,
                        personality: selectedCharacter.personality,
                      }}
                      initialPeriods={selectedCharacter.periods}
                    />
                  </GlassPanel>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </WorkbenchShell>
  );
}
