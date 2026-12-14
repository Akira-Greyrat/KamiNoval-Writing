import { describe, expect, it } from "vitest";

import {
  createEmptyProject,
  type ArtifactPatchRecord,
} from "@kaminoval/domain";

import { applyConfirmedOutlineProfiles } from "./outline-confirmation-artifacts";

function profilePatch(
  id: string,
  taskId: string,
  optionId: string,
  kind: "character" | "location",
  fields: Record<string, unknown>,
): ArtifactPatchRecord {
  return {
    id,
    taskId,
    optionId,
    kind,
    risk: "low",
    summary: "质检确认时同步档案",
    operationsJson: JSON.stringify([{ op: "create-record", fields }]),
    status: "proposed",
    createdAt: "2026-08-21T00:00:00.000Z",
  };
}

describe("confirmed outline profile synchronization", () => {
  it("creates complete profiles from the latest quality check and reuses existing names", () => {
    const project = createEmptyProject({ name: "雾港" });
    const newCharacter = {
      name: "林岚",
      tags: ["调查者", "失踪者家属", "潮汐记录员"],
      appearance:
        "二十七岁，利落短发被海风吹得微乱，常穿深蓝防水雨衣与旧皮靴；左手腕留有一道浅色烫伤，随身携带刻着潮位线的黄铜怀表。",
      personality:
        "敏锐克制，习惯先核对事实再表达判断，对陌生人保持礼貌却刻意留出距离。她珍视承诺，也会因姐姐的失踪而对敷衍与隐瞒格外敏感；压力越大，语气反而越平静，但面对亲近的人时会显露固执、保护欲和不愿示弱的一面。",
      backstory:
        "林岚出生在雾港旧城区，父亲曾是灯塔维修员，姐姐林汐则在港务局负责潮汐记录。六年前的一场港口事故夺走父亲，此后姐妹相依为命，她离开故乡学习海事测绘，并在沿海勘测队积累了识别暗流、旧航线和伪造记录的经验。三个月前姐姐在值夜后失踪，港务局以意外落水结案，却没有找到遗体，关键日志也被替换。林岚辞去稳定工作回到雾港，表面接受民间测绘委托，暗中追查事故当晚进入禁区的船只、被删改的潮位数据以及姐姐留下的暗号。她既需要旧日人脉，又担心自己的调查把仍在港口生活的亲友拖进危险。",
      motivation:
        "她要查明姐姐失踪与港口旧事故之间的真实联系，找到足以公开且能经受质疑的证据，而不是只凭愤怒指认凶手；同时希望阻止相同的掩盖再次伤害码头工人，并证明自己有能力承担真相带来的代价。",
      behaviorPatterns: [
        "进入陌生地点后先记录出口、潮湿痕迹与钟表时间，再决定向谁提问以及保留哪些观察。",
        "被逼问或遭到挑衅时不会立刻辩解，而是用一个可验证的细节反问对方，观察其停顿和措辞变化。",
        "作出高风险决定前会摩挲黄铜怀表并列出最坏后果，一旦承诺行动便主动安排退路和同伴撤离顺序。",
      ],
      promptTemplate: "林岚会先观察证据，再做出克制但坚定的回应。",
    };
    project.characters.push({
      id: "character-existing",
      name: "沈夜舟",
      appearance: "旧呢大衣，左眉有疤。",
      personality: "沉静谨慎。",
      backstory: "曾在港务局任职。",
      motivation: "守住失踪者的秘密。",
      behaviorPatterns: ["思考时摩挲戒指。"],
      flavorTags: [],
      capabilities: [],
      periods: [],
      relationships: [],
    });
    project.locations.push({
      id: "location-existing",
      name: "海雾码头",
      description: "终年被雾包围的旧码头。",
      atmosphere: "湿冷、嘈杂。",
      visualTags: ["锈蚀吊机"],
      connectedTo: ["旧城区"],
    });

    project.novelAgentTasks.push({
      id: "quality-current",
      type: "review-draft",
      chapterId: "act-1",
      plotTreeActId: "act-1",
      prompt: "质检大纲",
      contextManifest: [],
      createdAt: "2026-08-21T00:00:00.000Z",
    });
    project.novelAgentResults.push({
      id: "result-current",
      taskId: "quality-current",
      createdAt: "2026-08-21T00:00:00.000Z",
      qualityReview: { overallSummary: "可确认", items: [] },
      options: [
        {
          id: "quality-option",
          title: "档案同步",
          summary: "为本幕创建缺失档案。",
          rationale: "",
          risks: [],
          artifactPatchIds: [
            "character-existing-patch",
            "character-new-patch",
            "location-existing-patch",
            "location-new-patch",
          ],
        },
      ],
    });
    project.artifactPatchHistory.push(
      profilePatch(
        "character-existing-patch",
        "quality-current",
        "quality-option",
        "character",
        { name: " 沈 夜舟 ", appearance: "不应覆盖已有档案。" },
      ),
      profilePatch(
        "character-new-patch",
        "quality-current",
        "quality-option",
        "character",
        newCharacter,
      ),
      profilePatch(
        "location-existing-patch",
        "quality-current",
        "quality-option",
        "location",
        { name: "海雾码头", description: "不应覆盖已有档案。" },
      ),
      profilePatch(
        "location-new-patch",
        "quality-current",
        "quality-option",
        "location",
        {
          name: "钟楼档案室",
          description: "钟楼地下封存潮汐记录的狭长档案室。",
          atmosphere: "尘封、潮湿，纸页翻动声格外清晰。",
          visualTags: ["铜制钟摆", "积水石阶", "泛黄档案柜"],
          connectedTo: ["海雾码头", "旧城区"],
        },
      ),
    );

    const synced = applyConfirmedOutlineProfiles(project, "act-1");

    expect(synced).toEqual({ characterCount: 1, locationCount: 1 });
    expect(project.characters).toHaveLength(2);
    expect(project.characters).toContainEqual(
      expect.objectContaining({
        ...newCharacter,
      }),
    );
    expect(project.locations).toHaveLength(2);
    expect(project.locations).toContainEqual(
      expect.objectContaining({
        name: "钟楼档案室",
        description: "钟楼地下封存潮汐记录的狭长档案室。",
        atmosphere: "尘封、潮湿，纸页翻动声格外清晰。",
        visualTags: ["铜制钟摆", "积水石阶", "泛黄档案柜"],
        connectedTo: ["海雾码头", "旧城区"],
      }),
    );
  });

  it("does not apply profile proposals from an older or unrelated review", () => {
    const project = createEmptyProject({ name: "雾港" });
    project.novelAgentTasks.push({
      id: "quality-old",
      type: "review-draft",
      chapterId: "act-1",
      plotTreeActId: "act-1",
      prompt: "旧质检",
      contextManifest: [],
      createdAt: "2026-08-20T00:00:00.000Z",
    });
    project.novelAgentResults.push({
      id: "result-old",
      taskId: "quality-old",
      createdAt: "2026-08-20T00:00:00.000Z",
      qualityReview: { overallSummary: "旧报告", items: [] },
      options: [
        {
          id: "old-option",
          title: "",
          summary: "",
          rationale: "",
          risks: [],
          artifactPatchIds: ["old-patch"],
        },
      ],
    });
    project.artifactPatchHistory.push(
      profilePatch("old-patch", "quality-old", "old-option", "character", {
        name: "旧提议",
      }),
    );

    expect(applyConfirmedOutlineProfiles(project, "act-2")).toEqual({
      characterCount: 0,
      locationCount: 0,
    });
    expect(project.characters).toHaveLength(0);
  });

  it("keeps an outline-only reveal proposed until the chapter prose confirms it", () => {
    const project = createEmptyProject({ name: "雾港" });
    project.characters.push({
      id: "character-hidden",
      name: "陆知远",
      narrativeAlias: "井底的声音",
      identityStatus: "concealed",
      appearance: "未现身。",
      personality: "克制。",
      backstory: "未知。",
      motivation: "阻止主角。",
      behaviorPatterns: [],
      flavorTags: [],
      capabilities: [],
      periods: [],
      relationships: [],
      tags: ["未揭名"],
    });
    project.novelAgentTasks.push({
      id: "quality-reveal",
      type: "review-draft",
      chapterId: "act-1",
      plotTreeActId: "act-1",
      prompt: "质检大纲",
      contextManifest: [],
      createdAt: "2026-08-21T01:00:00.000Z",
    });
    project.novelAgentResults.push({
      id: "result-reveal",
      taskId: "quality-reveal",
      createdAt: "2026-08-21T01:00:00.000Z",
      qualityReview: { overallSummary: "姓名已公开", items: [] },
      options: [{
        id: "reveal-option",
        title: "档案同步",
        summary: "揭示身份。",
        rationale: "",
        risks: [],
        artifactPatchIds: ["reveal-patch"],
      }],
    });
    project.artifactPatchHistory.push({
      id: "reveal-patch",
      taskId: "quality-reveal",
      optionId: "reveal-option",
      kind: "character",
      targetId: "character-hidden",
      risk: "low",
      summary: "剧情已明确公开井底声音的姓名。",
      operationsJson: JSON.stringify([{ op: "reveal-identity" }]),
      status: "proposed",
      createdAt: "2026-08-21T01:00:00.000Z",
    });

    expect(applyConfirmedOutlineProfiles(project, "act-1")).toEqual({
      characterCount: 0,
      locationCount: 0,
    });
    expect(project.characters).toHaveLength(1);
    expect(project.characters[0]).toMatchObject({ identityStatus: "concealed" });
    expect(project.artifactPatchHistory[0]).toMatchObject({ status: "proposed" });
  });
});
