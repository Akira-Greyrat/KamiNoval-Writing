import type { ProjectData, ProjectStatus } from "@kaminoval/domain";

export interface ProjectCountSummary {
  label: string;
  value: string;
}

const STAGE_LABELS: Record<number, string> = {
  1: "\u4e00\u53e5\u8bdd\u6982\u8ff0",
  2: "\u4e00\u6bb5\u5f0f\u6982\u8981",
  3: "\u89d2\u8272\u6458\u8981",
  4: "\u6269\u5199\u6bb5\u843d",
  5: "\u89d2\u8272\u8be6\u60c5",
  6: "\u5206\u6bb5\u6982\u8981",
  7: "\u573a\u666f\u5217\u8868",
};

const STATUS_LABELS: Record<ProjectStatus, string> = {
  idea: "\u7075\u611f\u5b75\u5316\u4e2d",
  outlining: "\u7ed3\u6784\u642d\u5efa\u4e2d",
  drafting: "\u6b63\u6587\u521b\u4f5c\u4e2d",
  revising: "\u4fee\u8ba2\u5904\u7406\u4e2d",
  completed: "\u5df2\u5b8c\u7a3f",
};

export function getProjectProgressLabel(stage: number) {
  const label = STAGE_LABELS[stage];

  if (!label) {
    return "\u672a\u77e5\u9636\u6bb5";
  }

  return `\u7b2c ${stage} \u9636\u6bb5 \u00b7 ${label}`;
}

export function summarizeProjectCounts(input: {
  characters: number;
  scenes: number;
  locations: number;
}): ProjectCountSummary[] {
  return [
    { label: "\u89d2\u8272", value: String(input.characters) },
    { label: "\u573a\u666f", value: String(input.scenes) },
    { label: "\u573a\u5730", value: String(input.locations) },
  ];
}

export function getLinkedCastCount(project: Pick<ProjectData, "snowflake">) {
  return project.snowflake.stage3CharacterSummaries.filter(
    (entry) => entry.linkedCharacterId,
  ).length;
}

export function getProjectCollectionHeadline(projectCount: number) {
  if (projectCount <= 0) {
    return "\u8fd8\u6ca1\u6709\u8fdb\u884c\u4e2d\u7684\u4f5c\u54c1";
  }

  if (projectCount === 1) {
    return "1 \u4e2a\u8fdb\u884c\u4e2d\u7684\u9879\u76ee";
  }

  return `${projectCount} \u4e2a\u8fdb\u884c\u4e2d\u7684\u9879\u76ee`;
}

export function getProjectEmptyStateMessage() {
  return "\u5148\u586b\u5199\u6807\u9898\u3001\u9898\u6750\u548c\u7b80\u77ed\u8bbe\u5b9a\uff0cKamiNoval \u4f1a\u4e3a\u65b0\u9879\u76ee\u6253\u5f00\u4e00\u4e2a\u5168\u65b0\u7684\u6545\u4e8b\u63a7\u5236\u53f0\u3002";
}

export function getProjectStatusLabel(status: ProjectStatus) {
  return STATUS_LABELS[status];
}
