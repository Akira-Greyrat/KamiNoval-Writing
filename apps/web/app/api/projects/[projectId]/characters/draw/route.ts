import { NextResponse } from "next/server";

import { characterSchema, type Character } from "@kaminoval/domain";

import { loadEffectiveAiSettings } from "../../../../../../lib/effective-ai-settings";
import { loadLocalAppSettings } from "../../../../../../lib/local-app-settings";
import { drawCharacterCard } from "../../../../../../lib/project-ai-assets";
import { getStorage } from "../../../../../../lib/storage";

interface CharacterDrawRouteContext {
  params: Promise<{
    projectId: string;
  }>;
}

interface CharacterDrawPayload {
  action?: "draw" | "save";
  characters?: unknown;
  creativeMode?: boolean;
  query?: string;
}

interface CharacterDrawCandidate {
  character: Character;
  raw: unknown;
  sourceNote: string;
}

function readSourceNote(raw: unknown) {
  if (!raw || typeof raw !== "object" || !("sourceNote" in raw)) {
    return "";
  }

  const value = (raw as { sourceNote?: unknown }).sourceNote;

  return typeof value === "string" ? value : "";
}

function uniqueCharacters(characters: Character[], existingCharacters: Character[]) {
  const seenIds = new Set(existingCharacters.map((character) => character.id));
  const result: Character[] = [];

  for (const character of characters) {
    if (seenIds.has(character.id)) {
      continue;
    }

    seenIds.add(character.id);
    result.push(character);
  }

  return result;
}

export async function POST(request: Request, context: CharacterDrawRouteContext) {
  const { projectId } = await context.params;
  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "Project not found." }, { status: 404 });
  }

  try {
    const payload = (await request.json().catch(() => ({}))) as CharacterDrawPayload;

    if (payload.action === "save") {
      const parsed = characterSchema.array().safeParse(payload.characters);
      const selectedCharacters = parsed.success ? parsed.data : [];
      const characters = uniqueCharacters(selectedCharacters, project.characters);

      if (characters.length === 0) {
        return NextResponse.json({
          count: 0,
          saved: [],
        });
      }

      project.characters = [...characters, ...project.characters];
      project.modifiedAt = new Date().toISOString();
      await storage.saveProject(project);

      return NextResponse.json({
        count: characters.length,
        saved: characters,
        redirectTo:
          characters.length === 1
            ? `/projects/${project.id}/characters?characterId=${characters[0].id}`
            : `/projects/${project.id}/characters`,
      });
    }

    const [ai, localSettings] = await Promise.all([
      loadEffectiveAiSettings(storage),
      loadLocalAppSettings(),
    ]);
    const locale = typeof localSettings.locale === "string" ? localSettings.locale : undefined;
    const candidates: CharacterDrawCandidate[] = [];
    const errors: string[] = [];

    for (let index = 0; index < 3; index += 1) {
      try {
        const { character, raw } = await drawCharacterCard({
          ai,
          candidateMode: true,
          locale,
          project,
          projectId,
          creativeMode: payload.creativeMode !== false,
          generationTimeoutMs: Math.max(ai.streamIdleTimeoutMs, 120_000),
          query: [payload.query?.trim(), `候选 ${index + 1}`].filter(Boolean).join("；"),
          signal: request.signal,
        });

        candidates.push({
          character,
          raw,
          sourceNote: readSourceNote(raw),
        });
      } catch (error) {
        errors.push(error instanceof Error ? error.message : "候选生成失败。");
      }
    }

    if (candidates.length === 0) {
      throw new Error(
        errors[0]?.includes("timeout") || errors[0]?.includes("aborted")
          ? "角色抽卡超时。已降低候选生成复杂度，请稍后重试；如果仍失败，请在设置里把流式/请求超时时间调高。"
          : errors[0] ?? "角色抽卡失败。",
      );
    }

    return NextResponse.json({
      candidates,
      errors,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to draw character." },
      { status: 500 },
    );
  }
}

