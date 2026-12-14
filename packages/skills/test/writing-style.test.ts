import { describe, expect, it } from "vitest";

import { createEmptyProject, createEmptyWritingStyle } from "@kaminoval/domain";

import {
  buildActiveWritingStylePrompt,
  buildWritingGuidancePrompt,
  prepareWritingAssistantPrompt,
  resolveWritingGuidance,
  toWritingStyleSkill,
} from "../src";

function projectWithActiveStyle() {
  const project = createEmptyProject({ name: "雾城" });
  const style = createEmptyWritingStyle({
    name: "冰面叙事",
    summary: "克制、冷静，在细节里留下压力。",
  });
  style.pointOfView = "第三人称限知";
  style.sentenceRhythm = "短句，停顿明确";
  style.preferredPatterns = ["用物件动作代替情绪解释"];
  style.avoidances = ["滥用感叹号"];
  style.sampleExcerpt = "钟摆停在雨声最重的那一秒。";
  style.fingerprint = {
    sourceCharacterCount: 2_400,
    sampledCharacterCount: 2_400,
    sampleRegions: ["开篇", "中段 1", "结尾"],
    sentenceCount: 160,
    averageSentenceLength: 15,
    sentenceLengthStdDev: 4,
    sentenceLengthP25: 11,
    sentenceLengthP75: 20,
    shortSentenceRatio: 0.28,
    paragraphCount: 40,
    averageParagraphLength: 60,
    paragraphLengthMinimum: 20,
    paragraphLengthMaximum: 130,
    characterDiversity: 0.21,
    dialogueRatio: 0.18,
    repeatedOpenings: [{ text: "他看", count: 3 }],
    signals: [
      { kind: "metaphor", count: 6, perThousand: 2.5 },
      { kind: "contrastReveal", count: 2, perThousand: 0.8 },
      { kind: "rhetoricalQuestion", count: 1, perThousand: 0.4 },
    ],
  };
  project.writingStyles = [style];
  project.activeWritingStyleId = style.id;
  return { project, style };
}

describe("writing style prompt adapter", () => {
  it("emits bounded active-style guidance", () => {
    const { project } = projectWithActiveStyle();
    const prompt = buildActiveWritingStylePrompt(project);

    expect(prompt).toContain('<writing_style name="冰面叙事">');
    expect(prompt).toContain("第三人称限知");
    expect(prompt).toContain("滥用感叹号");
    expect(prompt).toContain("<reference_excerpt>");
    expect(prompt).toContain("<style_fingerprint>");
    expect(prompt).toContain("median band 11-20 characters");
    expect(prompt).toContain("not...but");
    expect(prompt).toContain("</writing_style>");
  });

  it("injects the active style into assistant prompts", () => {
    const { project } = projectWithActiveStyle();
    const prepared = prepareWritingAssistantPrompt({
      attachedCharacters: [],
      chapter: null,
      contextText: "",
      location: null,
      project,
      prompt: "续写一段",
      scene: null,
      title: "测试",
    });

    expect(prepared.userPrompt).toContain("<writing_style");
    expect(prepared.userPrompt.indexOf("<writing_style")).toBeLessThan(
      prepared.userPrompt.indexOf("<current_draft>"),
    );
    expect(prepared.userPrompt).toContain(
      '<writing_guidance source="project">',
    );
  });

  it("lets scene guidance override chapter and project guidance", () => {
    const { project } = projectWithActiveStyle();
    const chapter = {
      id: "chapter-1",
      sceneIds: ["scene-1"],
      summary: "",
      title: "第一章",
      writingGuidance: {
        pacing: "紧凑" as const,
        turnDensity: "高密度" as const,
      },
    };
    const scene = {
      chapterId: chapter.id,
      characters: [],
      conflict: "",
      connections: [],
      context: "",
      dialogueHistory: [],
      dialogueMode: "guided" as const,
      dialogueScript: "",
      draftCandidates: [],
      granularity: "scene" as const,
      id: "scene-1",
      locationId: "",
      title: "雨夜",
      writingGuidance: {
        pacing: "慢燃" as const,
        techniques: ["悬念留白" as const],
      },
    };
    project.chapters = [chapter];
    project.scenes = [scene];

    const resolved = resolveWritingGuidance(project, { chapter, scene });
    const prompt = buildWritingGuidancePrompt(project, { chapter, scene });

    expect(resolved.pacing).toBe("慢燃");
    expect(resolved.turnDensity).toBe("高密度");
    expect(resolved.techniques).toEqual(["悬念留白"]);
    expect(prompt).toContain('<writing_guidance source="scene">');
  });

  it("exports the same guidance as a versioned skill document", () => {
    const { style } = projectWithActiveStyle();
    const skill = toWritingStyleSkill(style);

    expect(skill.id).toBe(`writing-style:${style.id}`);
    expect(skill.version).toBe(1);
    expect(skill.instructions).toContain("短句，停顿明确");
  });
});
