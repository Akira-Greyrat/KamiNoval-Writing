"use client";

import type {
  CharacterDetail,
  ProjectData,
  Stage3CharacterSummary,
  Stage4ExpandedParagraph,
  Stage6SynopsisSection,
  Stage7SceneCard,
} from "@kaminoval/domain";
import { GlassPanel, SectionLabel } from "@kaminoval/ui";

import type { ScenesWorkbenchStage } from "../../../../lib/inline-snowflake-workbench";
import { Stage3Editor } from "../snowflake/stage3-editor";
import { Stage4Editor } from "../snowflake/stage4-editor";
import { Stage5Editor } from "../snowflake/stage5-editor";
import { Stage6Editor } from "../snowflake/stage6-editor";
import { Stage7Editor } from "../snowflake/stage7-editor";
import { SnowflakeStageEditor } from "../snowflake/stage-editor";

export type InlineSnowflakeSaveStage12Action = (formData: FormData) => void | Promise<void>;
export type InlineSnowflakeGenerateStage12SuggestionsAction = (formData: FormData) => Promise<{
  suggestions: { value: string }[];
  error?: string;
}>;
export type InlineSnowflakeGenerateStage3Action = () => Promise<{
  summaries: Stage3CharacterSummary[];
  error?: string;
}>;
export type InlineSnowflakeSaveStage3Action = (formData: FormData) => Promise<{
  summaries: Stage3CharacterSummary[];
  error?: string;
  saved?: boolean;
}>;
export type InlineSnowflakeImportStage3Action = (formData: FormData) => Promise<{
  summaries: Stage3CharacterSummary[];
  error?: string;
  importedCount?: number;
}>;
export type InlineSnowflakeGenerateStage4Action = () => Promise<{
  paragraphs: Stage4ExpandedParagraph[];
  error?: string;
}>;
export type InlineSnowflakeSaveStage4Action = (formData: FormData) => Promise<{
  paragraphs: Stage4ExpandedParagraph[];
  error?: string;
  saved?: boolean;
}>;
export type InlineSnowflakeGenerateStage5Action = () => Promise<{
  cards: CharacterDetail[];
  error?: string;
}>;
export type InlineSnowflakeRegenerateStage5Action = (formData: FormData) => Promise<{
  card?: CharacterDetail;
  error?: string;
}>;
export type InlineSnowflakeSaveStage5Action = (formData: FormData) => Promise<{
  cards: CharacterDetail[];
  error?: string;
  saved?: boolean;
}>;
export type InlineSnowflakeGenerateStage6Action = () => Promise<{
  sections: Stage6SynopsisSection[];
  error?: string;
}>;
export type InlineSnowflakeRegenerateStage6Action = (formData: FormData) => Promise<{
  section?: Stage6SynopsisSection;
  error?: string;
}>;
export type InlineSnowflakeSaveStage6Action = (formData: FormData) => Promise<{
  sections: Stage6SynopsisSection[];
  error?: string;
  saved?: boolean;
}>;
export type InlineSnowflakeGenerateStage7Action = () => Promise<{
  cards: Stage7SceneCard[];
  error?: string;
}>;
export type InlineSnowflakeRegenerateStage7Action = (formData: FormData) => Promise<{
  card?: Stage7SceneCard;
  error?: string;
}>;
export type InlineSnowflakeSaveStage7Action = (formData: FormData) => Promise<{
  cards: Stage7SceneCard[];
  error?: string;
  saved?: boolean;
}>;
export type InlineSnowflakeFinishCycleAction = (formData: FormData) => Promise<{
  cards: Stage7SceneCard[];
  error?: string;
  reset?: boolean;
  saved?: boolean;
}>;

const STAGE_META: Record<
  ScenesWorkbenchStage,
  {
    title: string;
    description: string;
  }
> = {
  1: {
    title: "一句话种子",
    description: "先钉住故事核心冲突与吸引力，后续所有扩写都会围绕这句话继续推进。",
  },
  2: {
    title: "一段式概要",
    description: "把起因、升级、赌注和方向补齐，让后续角色与篇章结构都有稳定上文。",
  },
  3: {
    title: "角色摘要",
    description: "先确定关键角色的动机、冲突与功能，再决定谁真正进入当前作品。",
  },
  4: {
    title: "扩写段落",
    description: "把概要拆成更可写的段落骨架，方便后续展开成角色卡与篇章脉络。",
  },
  5: {
    title: "角色详卡",
    description: "把角色摘要补成长期可复用的角色卡，并同步回正式角色档案。",
  },
  6: {
    title: "完整概要",
    description: "把扩写段落整理成完整分段概要，为章节落地提供稳定的结构骨架。",
  },
  7: {
    title: "场景列表",
    description: "把分段概要细化成场景卡，确认后即可继续沉淀为正式篇章与场景骨架。",
  },
};

export function InlineSnowflakeStagePanel(props: {
  id?: string;
  project: ProjectData;
  stage: ScenesWorkbenchStage;
  saveSnowflakeStageAction: InlineSnowflakeSaveStage12Action;
  generateSnowflakeSuggestionsAction: InlineSnowflakeGenerateStage12SuggestionsAction;
  generateStage3Action: InlineSnowflakeGenerateStage3Action;
  saveStage3Action: InlineSnowflakeSaveStage3Action;
  importStage3Action: InlineSnowflakeImportStage3Action;
  generateStage4Action: InlineSnowflakeGenerateStage4Action;
  saveStage4Action: InlineSnowflakeSaveStage4Action;
  generateStage5Action: InlineSnowflakeGenerateStage5Action;
  regenerateStage5Action: InlineSnowflakeRegenerateStage5Action;
  saveStage5Action: InlineSnowflakeSaveStage5Action;
  generateStage6Action: InlineSnowflakeGenerateStage6Action;
  regenerateStage6Action: InlineSnowflakeRegenerateStage6Action;
  saveStage6Action: InlineSnowflakeSaveStage6Action;
  generateStage7Action: InlineSnowflakeGenerateStage7Action;
  regenerateStage7Action: InlineSnowflakeRegenerateStage7Action;
  saveStage7Action: InlineSnowflakeSaveStage7Action;
  finishSnowflakeCycleAction?: InlineSnowflakeFinishCycleAction;
  onSaved?: () => void;
}) {
  const { id, onSaved, project, stage } = props;
  const stageMeta = STAGE_META[stage];

  async function saveStage3ActionWithState(formData: FormData) {
    const result = await props.saveStage3Action(formData);

    if (result.saved) {
      onSaved?.();
    }

    return result;
  }

  async function importStage3ActionWithState(formData: FormData) {
    const result = await props.importStage3Action(formData);

    if (
      typeof result.importedCount === "number" &&
      result.importedCount >= 0 &&
      !result.error
    ) {
      onSaved?.();
    }

    return result;
  }

  async function saveStage4ActionWithState(formData: FormData) {
    const result = await props.saveStage4Action(formData);

    if (result.saved) {
      onSaved?.();
    }

    return result;
  }

  async function saveStage5ActionWithState(formData: FormData) {
    const result = await props.saveStage5Action(formData);

    if (result.saved) {
      onSaved?.();
    }

    return result;
  }

  async function saveStage6ActionWithState(formData: FormData) {
    const result = await props.saveStage6Action(formData);

    if (result.saved) {
      onSaved?.();
    }

    return result;
  }

  async function saveStage7ActionWithState(formData: FormData) {
    const result = await props.saveStage7Action(formData);

    if (result.saved) {
      onSaved?.();
    }

    return result;
  }

  async function finishSnowflakeCycleActionWithState(formData: FormData) {
    const result = await props.finishSnowflakeCycleAction?.(formData);

    if (result?.saved || result?.reset) {
      onSaved?.();
    }

    return result ?? { cards: [], error: "当前入口不支持结束雪花步骤。", reset: false };
  }

  return (
    <div id={id}>
      <GlassPanel className="kv-inline-snowflake-stage-panel">
        <div className="kv-inline-snowflake-stage-panel__head">
          <div>
            <SectionLabel>{`雪花阶段 ${stage}`}</SectionLabel>
            <h2 className="kv-inline-snowflake-stage-panel__title">{stageMeta.title}</h2>
            <p className="kv-inline-snowflake-stage-panel__description">{stageMeta.description}</p>
          </div>
        </div>

        <div className="kv-inline-snowflake-stage-panel__body">
          {stage === 1 ? (
            <SnowflakeStageEditor
              projectId={project.id}
              stage={1}
              initialValue={project.snowflake.stage1OneSentence}
              saveAction={props.saveSnowflakeStageAction}
              generateSuggestionsAction={props.generateSnowflakeSuggestionsAction}
            />
          ) : null}

          {stage === 2 ? (
            <SnowflakeStageEditor
              projectId={project.id}
              stage={2}
              initialValue={project.snowflake.stage2OneParagraph}
              saveAction={props.saveSnowflakeStageAction}
              generateSuggestionsAction={props.generateSnowflakeSuggestionsAction}
            />
          ) : null}

          {stage === 3 ? (
            <Stage3Editor
              projectId={project.id}
              initialSummaries={project.snowflake.stage3CharacterSummaries}
              generateAction={props.generateStage3Action}
              saveAction={saveStage3ActionWithState}
              importAction={importStage3ActionWithState}
            />
          ) : null}

          {stage === 4 ? (
            <Stage4Editor
              projectId={project.id}
              initialParagraphs={project.snowflake.stage4ExpandedParagraphs}
              generateAction={props.generateStage4Action}
              saveAction={saveStage4ActionWithState}
            />
          ) : null}

          {stage === 5 ? (
            <Stage5Editor
              projectId={project.id}
              initialCards={project.snowflake.stage5CharacterDetails}
              generateAllAction={props.generateStage5Action}
              regenerateOneAction={props.regenerateStage5Action}
              saveAction={saveStage5ActionWithState}
            />
          ) : null}

          {stage === 6 ? (
            <Stage6Editor
              initialSections={project.snowflake.stage6SynopsisSections}
              generateAllAction={props.generateStage6Action}
              regenerateOneAction={props.regenerateStage6Action}
              saveAction={saveStage6ActionWithState}
            />
          ) : null}

          {stage === 7 ? (
            <Stage7Editor
              initialCards={project.snowflake.stage7SceneList}
              generateAllAction={props.generateStage7Action}
              regenerateOneAction={props.regenerateStage7Action}
              saveAction={saveStage7ActionWithState}
              finishCycleAction={
                props.finishSnowflakeCycleAction
                  ? finishSnowflakeCycleActionWithState
                  : undefined
              }
            />
          ) : null}
        </div>
      </GlassPanel>
    </div>
  );
}
