import { describe, expect, it } from "vitest";

import {
  createEmptyProject,
  type ArtifactPatchRecord,
  type NovelAgentSettings,
} from "@kaminoval/domain";

import {
  applyArtifactPatches,
  applyArtifactPatch,
  shouldAutoApplyPatch,
} from "./artifact-patches";

const autoSettings: NovelAgentSettings = {
  enabled: true,
  automationMode: "auto-safe-artifacts",
  autoMaintainProject: true,
  maxContextCharacters: 24000,
  defaultOptionCount: 3,
};

function patch(
  id: string,
  input: Partial<ArtifactPatchRecord> &
    Pick<ArtifactPatchRecord, "kind" | "operationsJson">,
): ArtifactPatchRecord {
  return {
    id,
    taskId: "task-1",
    risk: "low",
    summary: "Patch summary",
    status: "proposed",
    createdAt: "2026-07-06T00:00:00.000Z",
    ...input,
  };
}

function richFemaleCharacterFields(overrides: Record<string, unknown> = {}) {
  return {
    name: "沈小鱼",
    gender: "female",
    tags: ["丐帮帮主之女", "临时放贷人", "先钱后情"],
    appearance:
      "十五六岁，乱发用木簪别着，破旧水蓝短打外罩洗得发白的灰褂；右耳垂有一粒小痣，腰间别着三枚不同年份的铜钱，走路时总先用鞋尖试探地面。",
    personality:
      "精明、嘴甜，擅长把难听的话说成替人着想；她敢在强者面前讨价还价，却会在看见孩子挨饿时偷偷少算利息。长期跟着父亲收账使她习惯先把人当风险估价，真正害怕的却是自己终会变成只认账目、不认人的帮派继承者。",
    backstory:
      "她是丐帮帮主之女，幼时跟着父亲在码头、药铺和赌坊外收账，亲眼见过帮中老人因替穷户担保而被逐出堂口。母亲病逝后，父亲把她送去外地亲戚家避祸，她却偷偷记下每一笔欠账和借据的去向。如今她独自回到青云宗附近催收一笔旧债，表面是替父亲办事，实则想查清那笔债为何与帮中失踪的账房有关；若被父亲发现，她可能再也不能参与帮中事务。她把母亲留下的半枚铜钱缝在衣角，提醒自己不能再被人轻易送走。",
    motivation:
      "她想收回能保住帮众过冬的欠债，也想借此证明自己不是只能被保护的帮主之女；之所以现在亲自上门，是因为账本上的签名被人改过，而帮中没有人肯信她。她害怕追查会让父亲背上失信的名声，更害怕自己为了保住丐帮而逼死真正无力偿还的人。",
    behaviorPatterns: [
      "催债时先报出旧账的具体数额与死线，再观察对方先看谁、先摸哪里；这能判断其是否藏钱，却会让真正窘迫的人感到被当众羞辱。",
      "发现对方有翻身或还钱可能时，会临时改口给出分期并索要回程分利；她保住了本金，也把自己绑进对方后续的风险里。",
      "公开场合先用债务和规矩压住对方，私下若看见伤病或饥饿才会偷偷减免；这种反差能留住人情，却容易被同伴指责为心软坏账。",
    ],
    ...overrides,
  };
}

describe("artifact patch application", () => {
  it("keeps plot-branch updates proposed until a selected direction is adopted", () => {
    const project = createEmptyProject({ name: "Branch Project" });
    const characterPatch = patch("new-character", {
      kind: "character",
      risk: "medium",
      operationsJson: JSON.stringify([
        {
          op: "create-record",
          fields: {
            name: "沈夜舟",
            tags: ["调查者", "旧案证人", "谨慎合作者"],
            appearance:
              "二十七岁，身形清瘦却站得很稳，左眉有一道浅疤，常穿洗旧的深灰夹克；右手食指因旧伤略微僵直，翻看证物时总戴半指手套。",
            personality:
              "善于在杂乱信息里拆出先后顺序，面对威胁时表面平静，实则会把每一句话都当作证词保存；他愿意替弱者承担麻烦，却不肯轻易相信任何承诺。过度求证让他常错过求助时机，而他最不愿承认的是自己也会利用别人的愧疚。",
            backstory:
              "少年时父亲因一宗仓库火灾被定为纵火者，母亲为还债离开故乡，他靠替档案室抄录旧卷长大。成年后曾在调查公司做过取证员，却因坚持保留一份不利于雇主的录音被辞退。如今住在旧城区的合租房里，白天接零散调查，夜里替街坊核对债务单，既缺钱也缺能替他担保的人。那场火灾的幸存者仍把他当作麻烦，他却悄悄保存着每年寄来的匿名抚恤单，因为那可能是父亲被栽赃的唯一活线索。",
            motivation:
              "他想找到火灾里被人删掉的证据，为父亲洗清罪名，也想证明自己坚持的程序没有错；但越接近真相，越可能牵连仍靠那家仓储公司谋生的旧邻。他害怕自己最终只能在揭开真相和保住这些人的生计之间选一个。",
            behaviorPatterns: [
              "发现证词前后矛盾时，会先复原时间线并记录原话，再决定是否当面追问；这样能守住证据，却常令对方警觉并提前销毁线索。",
              "被人要求立刻站队时，他会提出交换条件或要求书面承诺，借此拖延判断；这能避免冲动，却会让需要即时援手的人觉得被抛下。",
              "见到与旧案相似的火痕或账目时，会强迫自己独自复核到深夜；他获得细节的同时，也会错过同伴给出的危险提醒。",
            ],
          },
        },
      ]),
    });

    const proposed = applyArtifactPatches(project, [characterPatch], {
      proposeOnly: true,
      settings: autoSettings,
    });
    expect(proposed.proposed).toHaveLength(1);
    expect(project.characters).toHaveLength(0);

    const adopted = applyArtifactPatches(project, [characterPatch], {
      patchIds: [characterPatch.id],
    });
    expect(adopted.applied).toHaveLength(1);
    expect(project.characters.map((character) => character.name)).toContain(
      "沈夜舟",
    );
  });

  it("rejects a thin protagonist archive instead of saving an empty role record", () => {
    const project = createEmptyProject({ name: "Opening Project" });
    const incomplete = patch("thin-protagonist", {
      kind: "character",
      risk: "medium",
      operationsJson: JSON.stringify([
        {
          op: "create-record",
          fields: {
            name: "沈小舟",
            tags: ["主角"],
            appearance: "年轻人。",
            personality: "聪明。",
            backstory: "来自小镇。",
            motivation: "想变强。",
            behaviorPatterns: ["先观察"],
            promptTemplate: "冷静。",
          },
        },
      ]),
    });

    const result = applyArtifactPatch(project, incomplete);

    expect(result.applied).toBe(false);
    expect(result.summary).toContain("protagonist dossier requires");
    expect(project.characters).toHaveLength(0);
  });

  it("rejects a thin supporting-character archive instead of saving a two-line sketch", () => {
    const project = createEmptyProject({ name: "Character archive" });
    const incomplete = patch("thin-supporting-character", {
      kind: "character",
      operationsJson: JSON.stringify([
        {
          op: "create-record",
          fields: {
            name: "沈小鱼",
            tags: ["收账人"],
            appearance: "十五六岁，腰间别着铜钱。",
            personality: "精明，嘴甜。",
            backstory: "替家里还债。",
            motivation: "收回欠债。",
            behaviorPatterns: ["先报数再试探"],
          },
        },
      ]),
    });

    const result = applyArtifactPatch(project, incomplete);

    expect(result.applied).toBe(false);
    expect(result.summary).toContain("character dossier requires");
    expect(project.characters).toHaveLength(0);
  });

  it("persists explicit gender and rejects a dossier that contradicts its own gendered facts", () => {
    const project = createEmptyProject({ name: "Gender consistency" });
    const matching = patch("female-character", {
      kind: "character",
      operationsJson: JSON.stringify([
        { op: "create-record", fields: richFemaleCharacterFields() },
      ]),
    });

    const matchingResult = applyArtifactPatch(project, matching);

    expect(matchingResult.applied).toBe(true);
    expect(project.characters[0]?.gender).toBe("female");

    const contradictory = patch("contradictory-character", {
      kind: "character",
      operationsJson: JSON.stringify([
        {
          op: "create-record",
          fields: richFemaleCharacterFields({
            gender: "male",
            name: "沈小舟",
          }),
        },
      ]),
    });

    const contradictoryResult = applyArtifactPatch(project, contradictory);

    expect(contradictoryResult.applied).toBe(false);
    expect(contradictoryResult.summary).toContain("gender conflicts");
    expect(project.characters).toHaveLength(1);
  });

  it("creates a new location profile from an adopted direction patch", () => {
    const project = createEmptyProject({ name: "Branch Project" });
    const locationPatch = patch("new-location", {
      kind: "location",
      operationsJson: JSON.stringify([
        {
          op: "create-record",
          fields: {
            name: "雾钟塔地下站",
            description: "废弃钟塔下方的封闭换乘站。",
            atmosphere: "潮湿、压抑，远处有齿轮低鸣。",
            visualTags: ["锈蚀轨道", "冷雾灯"],
            connectedTo: ["旧城区"],
          },
        },
      ]),
    });

    const adopted = applyArtifactPatches(project, [locationPatch], {
      patchIds: [locationPatch.id],
    });

    expect(adopted.applied).toHaveLength(1);
    expect(project.locations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: "雾钟塔地下站",
          description: "废弃钟塔下方的封闭换乘站。",
          atmosphere: "潮湿、压抑，远处有齿轮低鸣。",
          visualTags: ["锈蚀轨道", "冷雾灯"],
          connectedTo: ["旧城区"],
        }),
      ]),
    );
  });

  it("keeps an auto-named concealed identity out of narrative use until its reveal patch", () => {
    const project = createEmptyProject({ name: "Concealed Identity" });
    const createPatch = patch("concealed-character", {
      kind: "character",
      operationsJson: JSON.stringify([
        {
          op: "create-record",
          fields: {
            name: "陆知远",
            narrativeAlias: "井底的声音",
            identityStatus: "concealed",
            tags: ["重要人物", "神秘人物", "未揭名"],
            appearance:
              "三十岁上下，面色常年不见日光般苍白，右耳后有一枚被灼伤的铜钉印；他只在井口的倒影和湿石上留下模糊轮廓，黑色旧道袍的袖口缠着褪色麻线，指节总沾着洗不净的灰。",
            personality:
              "极少回答直问，善于把一句实话藏进看似无关的提醒里；他对陌生人冷硬，对无力自保的孩子却有近乎失控的耐心。长期独处令他习惯先切断关系再承担后果，表面克制，遇到井中旧事被提起时会以尖刻讥讽掩饰恐惧。他宁愿自己承受反噬，也不愿把无法回头的决定交给旁人。",
            backstory:
              "陆知远原是守井一脉最年轻的抄录人，十年前奉命封存映云井的失控记录，却发现师门把数名失踪者的名字改成了祭品。他私自带走半卷名册，导致同门将他定为叛徒；此后他借井底残阵藏身，以匿名方式阻止后来者重演旧案。如今他的肉身被阵法反噬，离井越远记忆越残缺，只能依靠旧铜钉和抄录习惯确认自己没有被替换。他仍欠着当年替他开井门的守夜人一条命，也始终不敢确认那人是否已经被写进名册。",
            motivation:
              "他想阻止任何人以牺牲活人换取映云井的力量，也想找回被抹去名字的人，让旧案不再被当成传说；但若公开名册，追索者会立刻定位井口并毁掉尚能维持的封印。他害怕自己救下一个后来者的代价，是让更多被困在井中的人永远失去归路，因此每一次递出线索前都会先计算谁会被留在门外。",
            behaviorPatterns: [
              "听见有人用真名呼唤井中失踪者时，会先用模棱两可的旧规试探对方来历，再决定是否给出一条可验证线索；这种防备能避开追兵，也可能让求助者错过逃离时机。",
              "发现对方准备以血或火触碰井沿时，会立刻切断水声、制造幻象逼其后退；他能阻止一次失控，却会因此暴露残阵位置并加速自身反噬。",
              "被追问身份或旧案责任时，会把话题转成对方必须选择的现实代价，只留下半句提示；这样能避免谎言，却常使同伴误以为他在操纵他们。",
            ],
            promptTemplate:
              "正文中在揭名之前始终称他为“井底的声音”或与场景相符的代称。他说话短、克制，常以旧规、物件和反问替代直答；面对弱者会先给能活下来的做法，再谈代价。局势失控时语句会更碎、更像抄录残句，但绝不凭空解释真相，也不会无条件替任何人承担选择；每次帮助都要留下他同样可能失去什么的痕迹。",
          },
        },
      ]),
    });

    applyArtifactPatches(project, [createPatch], {
      patchIds: [createPatch.id],
    });
    const character = project.characters[0]!;
    expect(character).toMatchObject({
      name: "陆知远",
      narrativeAlias: "井底的声音",
      identityStatus: "concealed",
    });
    expect(character.tags).toEqual(
      expect.arrayContaining(["重要人物", "未揭名"]),
    );

    const revealPatch = patch("reveal-character", {
      kind: "character",
      targetId: character.id,
      operationsJson: JSON.stringify([{ op: "reveal-identity" }]),
    });
    applyArtifactPatches(project, [revealPatch], {
      patchIds: [revealPatch.id],
    });

    expect(character.identityStatus).toBe("revealed");
    expect(character.tags).not.toContain("未揭名");
  });

  it("auto-applies only low and medium risk patches when safe automation is enabled", () => {
    expect(
      shouldAutoApplyPatch(
        autoSettings,
        patch("low", {
          kind: "writing-style",
          risk: "low",
          operationsJson: "[]",
        }),
      ),
    ).toBe(true);
    expect(
      shouldAutoApplyPatch(
        autoSettings,
        patch("medium", {
          kind: "writing-style",
          risk: "medium",
          operationsJson: "[]",
        }),
      ),
    ).toBe(true);
    expect(
      shouldAutoApplyPatch(
        autoSettings,
        patch("high", {
          kind: "writing-style",
          risk: "high",
          operationsJson: "[]",
        }),
      ),
    ).toBe(false);
    expect(
      shouldAutoApplyPatch(
        { ...autoSettings, autoMaintainProject: false },
        patch("disabled", {
          kind: "writing-style",
          risk: "low",
          operationsJson: "[]",
        }),
      ),
    ).toBe(false);
  });

  it("applies supported note append operations and leaves high-risk patches proposed", () => {
    const project = createEmptyProject({ name: "Patchable Project" });
    project.writingStyles.push({
      id: "style-1",
      name: "Noir",
      summary: "",
      tags: [],
      pointOfView: "",
      tense: "",
      narrativeDistance: "",
      sentenceRhythm: "",
      diction: "",
      languageDensity: "",
      imageryStyle: "",
      dialogueStyle: "",
      pacing: "",
      emotionalTemperature: "",
      preferredPatterns: [],
      avoidances: [],
      sampleExcerpt: "",
      sampleExcerpts: [],
      promptDirectives: "Keep it sharp.",
      createdAt: "2026-07-06T00:00:00.000Z",
      modifiedAt: "2026-07-06T00:00:00.000Z",
    });
    project.activeWritingStyleId = "style-1";

    const safePatch = patch("safe", {
      kind: "writing-style",
      risk: "medium",
      targetId: "style-1",
      operationsJson: JSON.stringify([
        { op: "append-note", note: "Lean into rain-slick imagery." },
      ]),
    });
    const highRiskPatch = patch("risky", {
      kind: "writing-style",
      risk: "high",
      targetId: "style-1",
      operationsJson: JSON.stringify([
        { op: "append-note", note: "Rewrite the style completely." },
      ]),
    });

    const result = applyArtifactPatches(project, [safePatch, highRiskPatch], {
      settings: autoSettings,
    });

    expect(result.applied).toHaveLength(1);
    expect(result.proposed).toHaveLength(1);
    expect(
      result.updatedPatches.find((candidate) => candidate.id === "safe")
        ?.status,
    ).toBe("applied");
    expect(
      result.updatedPatches.find((candidate) => candidate.id === "risky")
        ?.status,
    ).toBe("proposed");
    expect(project.writingStyles[0]?.promptDirectives).toContain(
      "Lean into rain-slick imagery.",
    );
    expect(project.writingStyles[0]?.promptDirectives).not.toContain(
      "Rewrite the style completely.",
    );
  });

  it("keeps unsupported operations proposed with a clear summary", () => {
    const project = createEmptyProject({ name: "Unsupported Project" });
    const unsupported = patch("unsupported", {
      kind: "worldbuilding",
      operationsJson: JSON.stringify([
        { op: "replace-entire-world", value: "new canon" },
      ]),
    });

    const result = applyArtifactPatch(project, unsupported);

    expect(result.patch.status).toBe("proposed");
    expect(result.applied).toBe(false);
    expect(result.summary).toMatch(/unsupported/i);
  });

  it("applies direct worldbuilding field and list updates", () => {
    const project = createEmptyProject({ name: "World Project" });
    const worldPatch = patch("world", {
      kind: "worldbuilding",
      operationsJson: JSON.stringify([
        {
          op: "set-field",
          field: "overview",
          value: "A brass city pinned to a broken moon.",
        },
        {
          op: "append-array-items",
          field: "glossary",
          items: ["Moon-anchor", "Clock debt"],
        },
      ]),
    });

    const result = applyArtifactPatch(project, worldPatch);

    expect(result.applied).toBe(true);
    expect(project.worldbuilding.overview).toBe(
      "A brass city pinned to a broken moon.",
    );
    expect(project.worldbuilding.glossary).toEqual([
      "Moon-anchor",
      "Clock debt",
    ]);
  });

  it("keeps populated worldbuilding fields append-only when an AI patch requests replacement", () => {
    const project = createEmptyProject({ name: "World canon" });
    project.worldbuilding.overview =
      "The brass city is built around a broken moon.";
    const worldPatch = patch("world-append-only", {
      kind: "worldbuilding",
      operationsJson: JSON.stringify([
        {
          op: "set-field",
          field: "overview",
          value: "The moon-anchor has begun to fail at dawn.",
        },
      ]),
    });

    const result = applyArtifactPatch(project, worldPatch);

    expect(result.applied).toBe(true);
    expect(project.worldbuilding.overview).toContain(
      "The brass city is built around a broken moon.",
    );
    expect(project.worldbuilding.overview).toContain(
      "The moon-anchor has begun to fail at dawn.",
    );
  });

  it("appends character archive tags, behavior patterns, and dated story periods", () => {
    const project = createEmptyProject({ name: "Character archive" });
    project.characters.push({
      id: "character-a",
      name: "沈观棠",
      appearance: "",
      personality: "",
      backstory: "",
      motivation: "",
      tags: ["调查者"],
      behaviorPatterns: [],
      flavorTags: [],
      capabilities: [],
      periods: [],
      relationships: [],
    });

    const result = applyArtifactPatches(project, [
      patch("character-archive", {
        kind: "character",
        targetId: "character-a",
        operationsJson: JSON.stringify([
          {
            op: "append-array-items",
            field: "tags",
            items: ["幸存者", "旧案证人"],
          },
          {
            op: "append-array-items",
            field: "behaviorPatterns",
            items: ["发现证据缺口时会先复核现场，再决定是否公开。"],
          },
          {
            op: "append-periods",
            periods: [
              {
                name: "第 3 幕 · 旧案浮出",
                triggerCondition: "在钟塔取得第二份账本。",
                triggerAuto: false,
                personalityShift: "从独自核验转为有限度地信任同伴。",
                keyEvents: ["确认账本与旧案有关"],
                promptModifier: "后续会优先保住证据链。",
                skillChanges: [],
              },
            ],
          },
        ]),
      }),
    ]);

    expect(result.applied).toHaveLength(1);
    expect(project.characters[0]?.tags).toEqual([
      "调查者",
      "幸存者",
      "旧案证人",
    ]);
    expect(project.characters[0]?.behaviorPatterns).toHaveLength(1);
    expect(project.characters[0]?.periods).toEqual([
      expect.objectContaining({
        name: "第 3 幕 · 旧案浮出",
        keyEvents: ["确认账本与旧案有关"],
      }),
    ]);
  });

  it("applies timeline list patches and relationship graph item patches", () => {
    const project = createEmptyProject({ name: "Continuity Project" });
    project.characters.push(
      {
        id: "character-a",
        name: "沈观棠",
        appearance: "",
        personality: "",
        backstory: "",
        motivation: "",
        behaviorPatterns: [],
        flavorTags: [],
        capabilities: [],
        periods: [],
        relationships: [],
      },
      {
        id: "character-b",
        name: "塞拉斯·索恩",
        appearance: "",
        personality: "",
        backstory: "",
        motivation: "",
        behaviorPatterns: [],
        flavorTags: [],
        capabilities: [],
        periods: [],
        relationships: [],
      },
    );

    const result = applyArtifactPatches(project, [
      patch("timeline", {
        kind: "timeline",
        operationsJson: JSON.stringify([
          {
            op: "append-array-items",
            field: "timeline",
            items: ["雾历四八九年，钟塔封锁旧城。"],
          },
        ]),
      }),
      patch("relationship", {
        kind: "relationship-graph",
        operationsJson: JSON.stringify([
          {
            op: "append-array-items",
            field: "relationships",
            items: [
              {
                sourceCharacterId: "character-a",
                targetCharacterId: "character-b",
                relationshipType: "allies",
                historyNote: "二人在钟塔事件后结盟。",
              },
            ],
          },
        ]),
      }),
    ]);

    expect(result.applied).toHaveLength(2);
    expect(project.worldbuilding.timeline).toContain(
      "雾历四八九年，钟塔封锁旧城。",
    );
    expect(project.characters[0]?.relationships).toEqual([
      expect.objectContaining({
        targetId: "character-b",
        type: "allies",
        history: ["二人在钟塔事件后结盟。"],
      }),
    ]);
  });

  it("normalizes common timeline and relationship graph operation variants", () => {
    const project = createEmptyProject({ name: "Legacy Patch Project" });
    project.characters.push(
      {
        id: "character-a",
        name: "沈砚棠",
        appearance: "",
        personality: "",
        backstory: "",
        motivation: "",
        behaviorPatterns: [],
        flavorTags: [],
        capabilities: [],
        periods: [],
        relationships: [],
      },
      {
        id: "character-b",
        name: "诺维斯先生",
        appearance: "",
        personality: "",
        backstory: "",
        motivation: "",
        behaviorPatterns: [],
        flavorTags: [],
        capabilities: [],
        periods: [],
        relationships: [],
      },
    );

    const result = applyArtifactPatches(project, [
      patch("timeline-legacy", {
        kind: "timeline",
        operationsJson: JSON.stringify([
          {
            op: "append-array-item",
            field: "events",
            items: [
              { label: "锚室开启", content: "两人共同打开通往锚室的铁门。" },
            ],
          },
        ]),
      }),
      patch("relationship-legacy", {
        kind: "relationship-graph",
        operationsJson: JSON.stringify([
          {
            op: "upsert-edge",
            fromId: "character-a",
            toId: "character-b",
            relation: "互相试探的同盟",
            intensity: 0.68,
            historyAppend: ["两人共同打开通往锚室的铁门。"],
          },
        ]),
      }),
      patch("relationship-names", {
        kind: "relationship-graph",
        operationsJson: JSON.stringify([
          {
            op: "append-array-item",
            items: [
              {
                from: "诺维斯先生",
                to: "沈砚棠",
                relationship: "守档人与修复师",
                history: "诺维斯先生交出家族截留的核心证据。",
              },
            ],
          },
        ]),
      }),
    ]);

    expect(result.applied).toHaveLength(3);
    expect(project.worldbuilding.timeline).toContain(
      "锚室开启：两人共同打开通往锚室的铁门。",
    );
    expect(project.characters[0]?.relationships).toEqual([
      expect.objectContaining({
        targetId: "character-b",
        type: "互相试探的同盟",
        intensity: 0.68,
        history: ["两人共同打开通往锚室的铁门。"],
      }),
    ]);
    expect(project.characters[1]?.relationships).toEqual([
      expect.objectContaining({
        targetId: "character-a",
        type: "守档人与修复师",
        history: ["诺维斯先生交出家族截留的核心证据。"],
      }),
    ]);
  });

  it("replaces a stale failure summary after a patch becomes applicable", () => {
    const project = createEmptyProject({ name: "Retry Project" });
    const result = applyArtifactPatch(
      project,
      patch("retry", {
        kind: "timeline",
        summary:
          "Unsupported artifact patch: unsupported timeline operation: append-array-item.",
        operationsJson: JSON.stringify([
          { op: "append-array-item", value: "钟塔重新鸣响。" },
        ]),
      }),
    );

    expect(result.applied).toBe(true);
    expect(result.patch.summary).toBe("已应用此前未能写入的项目档案更新。");
    expect(project.worldbuilding.timeline).toContain("钟塔重新鸣响。");
  });

  it("applies direct chapter and location profile updates", () => {
    const project = createEmptyProject({ name: "Archive Project" });
    project.chapters.push({
      id: "chapter-1",
      title: "Old title",
      summary: "Old summary",
      sceneIds: [],
    });
    project.locations.push({
      id: "location-1",
      name: "Clock Tower",
      description: "",
      atmosphere: "",
      visualTags: [],
      connectedTo: [],
    });

    const result = applyArtifactPatches(project, [
      patch("chapter", {
        kind: "chapter",
        targetId: "chapter-1",
        operationsJson: JSON.stringify([
          {
            op: "set-field",
            field: "summary",
            value: "The tower chapter escalates the time-anchor conflict.",
          },
        ]),
      }),
      patch("location", {
        kind: "location",
        targetId: "location-1",
        operationsJson: JSON.stringify([
          {
            op: "merge-field",
            field: "atmosphere",
            value: "Metallic, unstable, and prayer-quiet.",
          },
          {
            op: "append-array-items",
            field: "visualTags",
            items: ["brass snow", "dead clock face"],
          },
        ]),
      }),
    ]);

    expect(result.applied).toHaveLength(2);
    expect(project.chapters[0]?.summary).toBe(
      "The tower chapter escalates the time-anchor conflict.",
    );
    expect(project.locations[0]?.atmosphere).toContain("Metallic, unstable");
    expect(project.locations[0]?.visualTags).toEqual([
      "brass snow",
      "dead clock face",
    ]);
  });
});
