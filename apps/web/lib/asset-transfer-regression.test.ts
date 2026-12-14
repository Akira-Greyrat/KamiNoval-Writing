import { mkdtemp, rm, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createEmptyProject as createProject,
  createEmptyWorkspace,
  type Character,
} from "@kaminoval/domain";
import { getStorage } from "./storage";
import {
  buildSingleProjectAssetExport,
  importProjectAssets,
  normalizeProjectCharacter,
} from "./project-asset-transfer";
import {
  encodeDispositionFilename,
  readDownloadFilename,
} from "./download-filename";
import { saveAssetDownload } from "./save-asset-download";
import {
  GET as exportAssets,
  POST as importAssets,
} from "../app/api/projects/[projectId]/assets/route";
import {
  GET as exportWorld,
  POST as importWorld,
} from "../app/api/projects/[projectId]/worldbuilding/route";
import { strFromU8, unzipSync } from "fflate";

const character: Character = {
  id: "char-a",
  name: "沈小鱼",
  gender: "female",
  tags: ["女主", "收账人"],
  narrativeAlias: "收账少女",
  identityStatus: "concealed",
  imagePath: "/project-assets/test/portrait.png",
  appearance: "水蓝短打与铜钱",
  personality: "精明而有底线",
  backstory: "帮主之女",
  motivation: "守护家人",
  behaviorPatterns: ["先谈钱，再讲情"],
  flavorTags: [{ name: "智力", intensity: 0.8, description: "洞察" }],
  capabilities: [
    { name: "算账", level: 8, description: "过目不忘", unlocks: ["账册"] },
  ],
  periods: [
    {
      name: "当前",
      triggerCondition: "入局",
      triggerAuto: true,
      personalityShift: "独立",
      skillChanges: [{ target: "算账", newLevel: 9, newTags: ["熟练"] }],
      keyEvents: ["收账"],
      promptModifier: "谨慎",
    },
  ],
  relationships: [
    { targetId: "char-b", type: "同盟", intensity: 0.6, history: ["相识"] },
  ],
  promptTemplate: "保留档案",
};
let testDir: string | undefined;
const createEmptyProject = (name: string) => createProject({ name });
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  if (testDir) {
    await rm(testDir, { recursive: true, force: true });
    testDir = undefined;
  }
});
async function fixture() {
  const root = path.resolve(".tmp");
  await mkdir(root, { recursive: true });
  testDir = await mkdtemp(path.join(root, "asset-transfer-"));
  vi.stubEnv("KAMINOVAL_DATA_DIR", testDir);
  vi.stubEnv("KAMINOVAL_STORAGE_BACKEND", "json");
  const project = createEmptyProject("中文项目");
  const workspace = createEmptyWorkspace({
    directoryPath: path.join(testDir, "workspace"),
  });
  project.workspaceId = workspace.id;
  await getStorage().saveWorkspaceConfig(workspace);
  project.characters = [
    character,
    { ...character, id: "char-b", name: "陆知远", relationships: [] },
  ];
  project.locations = [
    {
      id: "loc-a",
      name: "寒井村",
      description: "古井",
      atmosphere: "潮冷",
      visualTags: ["山雾"],
      connectedTo: ["山路"],
      imagePath: "",
    },
  ];
  project.worldbuilding.overview = "世界概览";
  project.worldbuilding.rules = "已确立的规则";
  await getStorage().saveProject(project);
  return {
    project,
    context: { params: Promise.resolve({ projectId: project.id }) },
  };
}
describe("archive transfer regressions", () => {
  it("still enriches AI character extractions while archive import stays lossless", () => {
    expect(normalizeProjectCharacter(character)!.periods).toHaveLength(5);
  });
  it("uses the desktop save dialog and cancellation never writes a file", async () => {
    const writes: unknown[] = [];
    let cancelled = false;
    vi.stubGlobal("window", {
      kamiDesktop: {
        pickProjectExportTarget: async (options: { defaultPath: string }) => {
          expect(options.defaultPath).toBe("角色.json");
          return cancelled ? null : "D:/export/角色.json";
        },
        saveProjectExportFile: async (input: unknown) => {
          writes.push(input);
          return { filePath: "D:/export/角色.json" };
        },
      },
    });
    const blob = new Blob(["档案"]);
    expect(
      await saveAssetDownload(blob, "角色.json", "test", "导出角色"),
    ).toContain("已保存到");
    expect(writes).toEqual([
      {
        blob,
        fileName: "角色.json",
        projectId: "test",
        targetPath: "D:/export/角色.json",
      },
    ]);
    cancelled = true;
    expect(await saveAssetDownload(blob, "角色.json", "test", "导出角色")).toBe(
      "已取消导出。",
    );
    expect(writes).toHaveLength(1);
  });
  it("decodes international filenames and safely falls back for malformed headers", () => {
    const name = "中文 '项目'.zip";
    expect(
      readDownloadFilename(encodeDispositionFilename(name), "fallback.zip"),
    ).toBe(name);
    expect(
      readDownloadFilename(
        "attachment; filename=\"safe.zip\"; filename*=UTF-8''%ZZ",
        "fallback.zip",
      ),
    ).toBe("safe.zip");
  });
  it("rejects a corrupt world map rather than silently replacing it with an empty map", async () => {
    const { context } = await fixture();
    const form = new FormData();
    form.set(
      "worldbuildingFile",
      new File(
        [
          JSON.stringify({
            worldbuilding: {
              overview: "导入内容",
              mapDocument: { markers: "broken" },
            },
          }),
        ],
        "bad.json",
      ),
    );
    const response = await importWorld(
      new Request("http://localhost/worldbuilding", {
        method: "POST",
        body: form,
      }),
      context,
    );
    expect(response.status).toBe(400);
  });
  it("exports ZIPs with Chinese project names and imports every profile without losing fields", async () => {
    const { project, context } = await fixture();
    const response = await exportAssets(
      new Request(`http://localhost/assets?type=characters`),
      context,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Disposition")).toContain(
      "filename*=UTF-8''",
    );
    const bytes = new Uint8Array(await response.arrayBuffer());
    const entries = unzipSync(bytes);
    expect(
      Object.keys(entries).filter(
        (name) => name.endsWith(".json") && name !== "manifest.json",
      ),
    ).toHaveLength(2);
    const form = new FormData();
    form.append(
      "assetFiles",
      new File([bytes], "角色.zip", { type: "application/zip" }),
    );
    const imported = await importAssets(
      new Request("http://localhost/assets?type=characters", {
        method: "POST",
        body: form,
      }),
      context,
    );
    expect(imported.status).toBe(200);
    const saved = (await getStorage().loadProject(project.id))!;
    const a = saved.characters[0]!;
    const b = saved.characters[1]!;
    expect(a).toEqual({
      ...character,
      id: a.id,
      relationships: [{ ...character.relationships[0], targetId: b.id }],
    });
    expect(a.id).not.toBe(character.id);
  });
  it("imports a single character with gender, tags, skill changes and identity intact", () => {
    const project = createEmptyProject("目标");
    project.characters = [{ ...character, id: "char-b", relationships: [] }];
    expect(
      importProjectAssets(
        project,
        "characters",
        buildSingleProjectAssetExport({
          project,
          item: character,
          type: "characters",
          exportedAt: "now",
        }),
      ).count,
    ).toBe(1);
    expect(project.characters[0]).toEqual({
      ...character,
      id: project.characters[0]!.id,
    });
  });
  it("rejects unrelated JSON rather than creating placeholder characters or locations", () => {
    for (const type of ["characters", "locations"] as const) {
      expect(
        importProjectAssets(createEmptyProject("目标"), type, {
          nonsense: true,
        }).count,
      ).toBe(0);
    }
  });
  it("round trips Chinese location exports", async () => {
    const { project, context } = await fixture();
    const response = await exportAssets(
      new Request("http://localhost/assets?type=locations"),
      context,
    );
    expect(response.status).toBe(200);
    const entries = unzipSync(new Uint8Array(await response.arrayBuffer()));
    const payload = JSON.parse(
      strFromU8(
        Object.entries(entries).find(([name]) =>
          name.startsWith("locations/"),
        )![1],
      ),
    );
    const target = createEmptyProject("目标");
    importProjectAssets(target, "locations", payload);
    expect(target.locations[0]).toEqual({
      ...project.locations[0],
      id: target.locations[0]!.id,
    });
  });
  it("round trips worldbuilding including empty settings and map document", async () => {
    const { project, context } = await fixture();
    project.worldbuilding.factions = Array.from(
      { length: 205 },
      (_, index) => `势力${index}`,
    );
    for (const worldbuilding of [
      project.worldbuilding,
      createEmptyProject("空").worldbuilding,
    ]) {
      project.worldbuilding = worldbuilding;
      await getStorage().saveProject(project);
      const response = await exportWorld(
        new Request("http://localhost/worldbuilding"),
        context,
      );
      expect(response.status).toBe(200);
      const form = new FormData();
      form.set(
        "worldbuildingFile",
        new File([await response.text()], "世界观.json"),
      );
      expect(
        (
          await importWorld(
            new Request("http://localhost/worldbuilding", {
              method: "POST",
              body: form,
            }),
            context,
          )
        ).status,
      ).toBe(200);
      const saved = (await getStorage().loadProject(project.id))!;
      expect(saved.worldbuilding).toEqual({
        ...worldbuilding,
        modifiedAt: saved.worldbuilding.modifiedAt,
      });
    }
  });
  it("keeps tags compact and adds single exports between save and delete without zero scene chips", async () => {
    const css = await readFile(
      new URL("../app/globals.css", import.meta.url),
      "utf8",
    );
    expect(css.match(/\.kv-entity-card__meta \{([^}]+)\}/u)?.[1]).toContain(
      "align-items: flex-start",
    );
    expect(css.match(/\.kv-entity-card__meta \{([^}]+)\}/u)?.[1]).toContain(
      "align-content: flex-start",
    );
    for (const [type, entity] of [
      ["characters", "Character"],
      ["locations", "Location"],
    ]) {
      const source = await readFile(
        new URL(
          `../app/projects/[projectId]/${type}/page.tsx`,
          import.meta.url,
        ),
        "utf8",
      );
      expect(source).toContain("relatedSceneCount > 0");
      expect(source).toContain("relatedScenes.length > 0 ? <span>");
      expect(
        source.slice(
          source.indexOf(`保存${entity === "Character" ? "角色" : "地点"}`),
        ),
      ).toMatch(new RegExp(`<Export${entity}Button[\\s\\S]+删除`));
    }
  });
});
