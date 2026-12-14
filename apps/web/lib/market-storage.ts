import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

import { getDataDir } from "./data-dir";

export type MarketCategory =
  "character" | "location" | "writing-style" | "worldbuilding";

export interface MarketEntry {
  id: string;
  category: MarketCategory;
  title: string;
  summary: string;
  author: string;
  tags: string[];
  downloads: number;
  createdAt: string;
  payload: unknown;
  isFavorited?: boolean;
}

interface MarketIndex {
  version: 1;
  entries: MarketEntry[];
}

const marketCategories = new Set<MarketCategory>([
  "character",
  "location",
  "writing-style",
  "worldbuilding",
]);

const starterEntries: MarketEntry[] = [
  {
    id: "market-character-clockmaker",
    category: "character",
    title: "守钟人 · 周明远",
    summary: "一位在废塔里修钟的沉默见证者，适合悬疑、奇幻与时代小说。",
    author: "Kami Novel 编辑部",
    tags: ["悬疑", "秘密", "守夜人"],
    downloads: 0,
    createdAt: "2026-07-15T08:00:00.000Z",
    payload: {
      name: "周明远",
      role: "守钟人",
      appearanceKeywords: "旧呢大衣，银灰短发，指节有细小铜屑",
      temperament: "克制，敏锐，不轻易许诺",
      coreDrive: "找回被钟声带走的名字",
    },
  },
  {
    id: "market-location-underbridge",
    category: "location",
    title: "雾桥下的旧渡口",
    summary: "可作为相遇、交易与告别发生的临水场景，含可触发的环境线索。",
    author: "北岸写作社",
    tags: ["场景", "雨雾", "渡口"],
    downloads: 0,
    createdAt: "2026-07-13T08:00:00.000Z",
    payload: {
      name: "雾桥下的旧渡口",
      atmosphere: "潮气贴着石阶上涌，废弃汽笛在凌晨三点鸣响。",
      details: ["褪色船票", "倒扣的煤油灯", "桥腹回声"],
    },
  },
  {
    id: "market-style-lantern",
    category: "writing-style",
    title: "冷灯叙事 · 克制悬疑",
    summary: "短句推进、细节留白、情绪压低后回响；适合都市奇谭与心理悬疑。",
    author: "雾港校稿室",
    tags: ["文风", "悬疑", "克制"],
    downloads: 0,
    createdAt: "2026-07-12T08:00:00.000Z",
    payload: {
      name: "冷灯叙事 · 克制悬疑",
      instruction: "以动作与物件替代直白情绪，每段保留一个未被解释的细节。",
      examples: ["灯没灭，只是照不到他。"],
    },
  },
  {
    id: "market-world-tidecalendar",
    category: "worldbuilding",
    title: "潮汐历与十二钟区",
    summary: "一套可直接放进奇幻城市的时间制度、地理分区和禁忌传说。",
    author: "架空设定馆",
    tags: ["世界观", "城市", "历法"],
    downloads: 0,
    createdAt: "2026-07-10T08:00:00.000Z",
    payload: {
      name: "潮汐历与十二钟区",
      premise: "潮水每退一次，城市便遗失一段公开记忆。",
      districts: ["钟港", "雾桥", "北岸档案区"],
    },
  },
];

function getMarketFilePath() {
  return path.join(getDataDir(), "market", "index.json");
}

async function writeIndex(index: MarketIndex) {
  const filePath = getMarketFilePath();
  await mkdir(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(index, null, 2)}\n`, "utf8");
  await rename(temporaryPath, filePath);
}

async function readIndex(): Promise<MarketIndex> {
  const filePath = getMarketFilePath();

  try {
    const raw = await readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<MarketIndex>;

    if (parsed.version === 1 && Array.isArray(parsed.entries)) {
      return {
        version: 1,
        entries: parsed.entries.filter(isMarketEntry),
      };
    }
    throw new Error("Invalid resource library format.");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return { version: 1, entries: structuredClone(starterEntries) };
  }
}

function isMarketEntry(value: unknown): value is MarketEntry {
  if (!value || typeof value !== "object") {
    return false;
  }

  const entry = value as Partial<MarketEntry>;
  return (
    typeof entry.id === "string" &&
    typeof entry.title === "string" &&
    typeof entry.summary === "string" &&
    typeof entry.author === "string" &&
    typeof entry.category === "string" &&
    marketCategories.has(entry.category as MarketCategory) &&
    Array.isArray(entry.tags) &&
    typeof entry.downloads === "number" &&
    typeof entry.createdAt === "string"
  );
}

export function isMarketCategory(value: string): value is MarketCategory {
  return marketCategories.has(value as MarketCategory);
}

export async function listMarketEntries(category?: MarketCategory) {
  const index = await readIndex();
  return index.entries
    .filter((entry) => !category || entry.category === category)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export function marketSummary(entry: MarketEntry) {
  const { payload: _payload, ...summary } = entry;
  return {
    ...summary,
    isMine: !starterEntries.some((item) => item.id === entry.id),
    isFavorited: entry.isFavorited === true,
  };
}

// Serialize read-modify-write operations in the single local runtime.
let pending = Promise.resolve();

function updateIndex<T>(update: (entries: MarketEntry[]) => T) {
  const operation = pending.then(async () => {
    const index = await readIndex();
    const result = update(index.entries);
    if (result !== null) await writeIndex(index);
    return result;
  });
  pending = operation.then(
    () => undefined,
    () => undefined,
  );
  return operation;
}

export function createMarketEntry(
  input: Pick<
    MarketEntry,
    "category" | "title" | "summary" | "tags" | "payload"
  >,
) {
  return updateIndex((entries) => {
    const entry: MarketEntry = {
      ...input,
      author: "本地导入",
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      downloads: 0,
    };
    entries.unshift(entry);
    return marketSummary(entry);
  });
}

export function recordMarketDownload(entryId: string) {
  return updateIndex((entries) => {
    const entry = entries.find((item) => item.id === entryId);
    if (!entry) return null;
    entry.downloads += 1;
    return entry;
  });
}

export function setMarketFavorite(entryId: string, value: boolean) {
  return updateIndex((entries) => {
    const entry = entries.find((item) => item.id === entryId);
    if (!entry) return null;
    entry.isFavorited = value;
    return marketSummary(entry);
  });
}

export function deleteMarketEntry(entryId: string) {
  return updateIndex((entries) => {
    const index = entries.findIndex((entry) => entry.id === entryId);
    if (index < 0 || !marketSummary(entries[index]!).isMine) return null;
    entries.splice(index, 1);
    return true;
  });
}
