import Link from "next/link";

import {
  SNOWFLAKE_STAGE_DEFINITIONS,
  type SnowflakeStageOrder,
} from "@kaminoval/domain";

import type { ScenesWorkbenchStage } from "../../../../lib/inline-snowflake-workbench";

export function InlineSnowflakeProgress(props: {
  currentStage: ScenesWorkbenchStage;
  selectedStage: ScenesWorkbenchStage;
  buildHref: (stage: ScenesWorkbenchStage) => string;
}) {
  return (
    <nav className="kv-inline-snowflake-progress" aria-label="雪花阶段">
      {SNOWFLAKE_STAGE_DEFINITIONS.map((stageDefinition) => {
        const stage = stageDefinition.order as SnowflakeStageOrder;
        const className =
          stage === props.selectedStage
            ? "kv-inline-snowflake-progress__step is-active"
            : stage < props.currentStage
              ? "kv-inline-snowflake-progress__step is-complete"
              : "kv-inline-snowflake-progress__step";

        return (
          <Link key={stage} href={props.buildHref(stage)} className={className}>
            <span className="kv-inline-snowflake-progress__index">{stage}</span>
            <span className="kv-inline-snowflake-progress__label">
              {stageDefinition.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
