"use client";

import type { Character } from "@kaminoval/domain";
import { ExportSingleAssetButton } from "../export-single-asset-button";

interface ExportCharacterButtonProps {
  character: Character;
  className?: string;
  projectId: string;
  projectName: string;
}

export function ExportCharacterButton({
  character,
  className,
  projectId,
  projectName,
}: ExportCharacterButtonProps) {
  return (
    <ExportSingleAssetButton
      item={character}
      type="characters"
      className={className}
      projectId={projectId}
      projectName={projectName}
    />
  );
}
