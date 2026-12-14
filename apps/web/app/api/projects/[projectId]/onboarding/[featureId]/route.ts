import { NextResponse } from "next/server";

import {
  PROJECT_ONBOARDING_FEATURE_IDS,
  type ProjectOnboardingFeatureId,
} from "@kaminoval/domain";

import { getStorage } from "../../../../../../lib/storage";

interface OnboardingRouteContext {
  params: Promise<{ featureId: string; projectId: string }>;
}

function isFeatureId(value: string): value is ProjectOnboardingFeatureId {
  return PROJECT_ONBOARDING_FEATURE_IDS.some((featureId) => featureId === value);
}

export async function PATCH(request: Request, context: OnboardingRouteContext) {
  const { featureId, projectId } = await context.params;
  const payload = (await request.json().catch(() => null)) as {
    action?: unknown;
  } | null;
  const action = payload?.action;

  if (!isFeatureId(featureId)) {
    return NextResponse.json({ error: "未知的教程功能。" }, { status: 404 });
  }

  if (action !== "complete" && action !== "dismiss" && action !== "reset") {
    return NextResponse.json({ error: "未知的教程操作。" }, { status: 400 });
  }

  const storage = getStorage();
  const project = await storage.loadProject(projectId);

  if (!project) {
    return NextResponse.json({ error: "项目不存在。" }, { status: 404 });
  }

  const now = new Date().toISOString();

  if (action === "complete") {
    project.onboarding.completed[featureId] = true;
    delete project.onboarding.dismissedAt[featureId];
  } else if (action === "dismiss") {
    project.onboarding.completed[featureId] = false;
    project.onboarding.dismissedAt[featureId] = now;
  } else {
    project.onboarding.completed[featureId] = false;
    delete project.onboarding.dismissedAt[featureId];
  }

  project.modifiedAt = now;
  await storage.saveProject(project);

  return NextResponse.json({
    featureId,
    onboarding: project.onboarding,
  });
}
