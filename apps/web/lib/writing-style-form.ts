import type { ProjectData, WritingStyleDraft } from "@kaminoval/domain";

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

function textList(formData: FormData, key: string) {
  return text(formData, key)
    .split(/[,，\n]/u)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function sampleExcerpts(formData: FormData) {
  const samples = ["sampleExcerpt1", "sampleExcerpt2", "sampleExcerpt3"]
    .map((key) => text(formData, key))
    .filter(Boolean)
    .slice(0, 3);
  const legacy = text(formData, "sampleExcerpt");

  return samples.length > 0 ? samples : legacy ? [legacy] : [];
}

export function parseWritingStyleFormData(formData: FormData): WritingStyleDraft {
  const samples = sampleExcerpts(formData);

  return {
    name: text(formData, "name") || "未命名文风",
    summary: text(formData, "summary"),
    tags: textList(formData, "tags"),
    pointOfView: text(formData, "pointOfView"),
    tense: text(formData, "tense"),
    narrativeDistance: text(formData, "narrativeDistance"),
    sentenceRhythm: text(formData, "sentenceRhythm"),
    diction: text(formData, "diction"),
    languageDensity: text(formData, "languageDensity"),
    imageryStyle: text(formData, "imageryStyle"),
    dialogueStyle: text(formData, "dialogueStyle"),
    pacing: text(formData, "pacing"),
    emotionalTemperature: text(formData, "emotionalTemperature"),
    preferredPatterns: textList(formData, "preferredPatterns"),
    avoidances: textList(formData, "avoidances"),
    sampleExcerpt: samples[0] ?? "",
    sampleExcerpts: samples,
    promptDirectives: text(formData, "promptDirectives"),
  };
}

export function deleteWritingStyle(project: ProjectData, styleId: string) {
  project.writingStyles = project.writingStyles.filter((style) => style.id !== styleId);

  if (project.activeWritingStyleId === styleId) {
    project.activeWritingStyleId = undefined;
  }
}
