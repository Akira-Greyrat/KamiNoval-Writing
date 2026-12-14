export interface SceneEditorSnapshot {
  plainText: string;
  richContent: string;
  sceneId: string;
  title: string;
}

interface SceneEditorSource {
  context: string;
  id: string;
  richContent?: string;
  title: string;
}

export function createSceneEditorSnapshot(
  source: SceneEditorSource,
): SceneEditorSnapshot {
  return {
    plainText: source.context,
    richContent: source.richContent?.trim() || source.context,
    sceneId: source.id,
    title: source.title,
  };
}

export function shouldApplyIncomingSceneSnapshot(_input: {
  current: SceneEditorSnapshot;
  incoming: SceneEditorSnapshot;
  loaded: SceneEditorSnapshot;
}) {
  const { current, incoming, loaded } = _input;
  const matches = (left: SceneEditorSnapshot, right: SceneEditorSnapshot) =>
    left.plainText === right.plainText &&
    left.richContent === right.richContent &&
    left.sceneId === right.sceneId &&
    left.title === right.title;

  return !matches(incoming, loaded) && matches(current, loaded);
}
