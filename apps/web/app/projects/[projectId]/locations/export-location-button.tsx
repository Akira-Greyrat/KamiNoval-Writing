"use client";

import type { Location } from "@kaminoval/domain";
import { ExportSingleAssetButton } from "../export-single-asset-button";

export function ExportLocationButton(props: {
  location: Location;
  className?: string;
  projectId: string;
  projectName: string;
}) {
  return (
    <ExportSingleAssetButton
      item={props.location}
      type="locations"
      className={props.className}
      projectId={props.projectId}
      projectName={props.projectName}
    />
  );
}
