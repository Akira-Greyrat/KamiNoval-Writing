import { createId } from "@kaminoval/common";
import type { Chapter, Character, Location, ProjectWorkspaceItem, Scene, SceneCharacter } from "@kaminoval/domain";

function compactLine(label: string, value: string | undefined) {
  const normalized = value?.trim();

  if (!normalized) {
    return `- ${label}: 未填写`;
  }

  return `- ${label}: ${normalized}`;
}

function compactList(label: string, values: string[]) {
  const normalized = values.map((value) => value.trim()).filter(Boolean);

  if (normalized.length === 0) {
    return `- ${label}: 未填写`;
  }

  return `- ${label}: ${normalized.join("、")}`;
}

export function createCharacterTrashItem(
  character: Character,
  deletedAt = new Date().toISOString(),
  sceneCharacters: Array<{ sceneId: string; character: SceneCharacter }> = [],
): ProjectWorkspaceItem {
  const title = character.name.trim() || "未命名角色";

  return {
    id: createId("trash"),
    kind: "trash",
    title: `角色 · ${title}`,
    body: [
      "## 角色快照",
      compactLine("名称", title),
      compactLine("图片", character.imagePath),
      compactLine("核心驱动", character.motivation),
      compactLine("性格", character.personality),
      compactLine("外观", character.appearance),
      compactLine("背景", character.backstory),
      compactList(
        "风味标签",
        character.flavorTags.map((tag) => tag.name),
      ),
      compactList(
        "能力",
        character.capabilities.map((capability) => capability.name),
      ),
      compactLine("删除时间", deletedAt),
    ].join("\n"),
    sourceType: "character",
    sourceId: character.id,
    restoreData: {
      type: "character",
      character: structuredClone(character),
      sceneCharacters: sceneCharacters.map((entry) => ({
        sceneId: entry.sceneId,
        character: structuredClone(entry.character),
      })),
    },
    createdAt: deletedAt,
    modifiedAt: deletedAt,
  };
}

export function createLocationTrashItem(
  location: Location,
  deletedAt = new Date().toISOString(),
  sceneIds: string[] = [],
): ProjectWorkspaceItem {
  const title = location.name.trim() || "未命名场地";

  return {
    id: createId("trash"),
    kind: "trash",
    title: `场地 · ${title}`,
    body: [
      "## 场地快照",
      compactLine("名称", title),
      compactLine("图片", location.imagePath),
      compactLine("氛围", location.atmosphere),
      compactLine("描述", location.description),
      compactList("视觉标签", location.visualTags),
      compactList("关联节点", location.connectedTo),
      compactLine("删除时间", deletedAt),
    ].join("\n"),
    sourceType: "location",
    sourceId: location.id,
    restoreData: {
      type: "location",
      location: structuredClone(location),
      sceneIds: [...sceneIds],
    },
    createdAt: deletedAt,
    modifiedAt: deletedAt,
  };
}

export function createChapterTrashItem(
  chapter: Chapter,
  deletedAt = new Date().toISOString(),
  scenes: Scene[] = [],
): ProjectWorkspaceItem {
  const title = chapter.title.trim() || "未命名章节";
  const sceneLines = scenes.length
    ? scenes.map((scene, index) => {
        const sceneTitle = scene.title.trim() || `场景 ${index + 1}`;
        const sceneBody =
          scene.richContent?.trim() ||
          scene.context.trim() ||
          scene.dialogueScript.trim() ||
          "未填写";

        return [`### ${sceneTitle}`, sceneBody].join("\n");
      })
    : ["未关联正文场景。"];

  return {
    id: createId("trash"),
    kind: "trash",
    title: `章节 · ${title}`,
    body: [
      "## 章节快照",
      compactLine("标题", title),
      compactLine("摘要", chapter.summary),
      compactLine("删除时间", deletedAt),
      "",
      "## 正文场景",
      ...sceneLines,
    ].join("\n"),
    sourceType: "scene",
    sourceId: chapter.id,
    createdAt: deletedAt,
    modifiedAt: deletedAt,
  };
}
