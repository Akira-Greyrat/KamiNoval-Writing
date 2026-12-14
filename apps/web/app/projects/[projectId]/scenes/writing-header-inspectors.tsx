import Link from "next/link";

import type { Character, Location, ProjectData } from "@kaminoval/domain";

import { GlassPanel, SectionLabel } from "@kaminoval/ui";

import { WorkbenchToolrail, WorkbenchToolrailItem } from "./workbench-toolrail";

function preview(value: string, fallback: string) {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized ? (normalized.length > 76 ? `${normalized.slice(0, 75)}…` : normalized) : fallback;
}

export function WritingHeaderInspectors({
  characters,
  locations,
  project,
}: {
  characters: Character[];
  locations: Location[];
  project: ProjectData;
}) {
  return (
    <WorkbenchToolrail className="kv-writing-header-inspectors">
      <WorkbenchToolrailItem icon="✦" label="项目纲要">
        <SectionLabel>项目纲要</SectionLabel>
        <p className="kv-writing-header-inspectors__summary">
          {preview(project.snowflake.stage6FullSynopsis || project.snowflake.stage2OneParagraph || project.description, "尚未填写整体故事概要。")}
        </p>
        <div className="kv-writing-header-inspectors__links">
          <Link href={`/projects/${project.id}/scenes?mode=chapter`}>打开项目画布</Link>
          <Link href={`/projects/${project.id}/snowflake`}>雪花步骤</Link>
        </div>
      </WorkbenchToolrailItem>
      <WorkbenchToolrailItem icon="角" label="本章角色">
        <SectionLabel>本章角色</SectionLabel>
        <div className="kv-writing-header-inspectors__list">
          {characters.length > 0 ? characters.map((character) => (
            <Link key={character.id} href={`/projects/${project.id}/characters?characterId=${character.id}`}>
              <strong>{character.name || "新角色"}</strong>
              <span>{preview(character.motivation || character.personality, "等待补充角色动机。")}</span>
            </Link>
          )) : <p>本场景还没有挂载角色。</p>}
        </div>
      </WorkbenchToolrailItem>
      <WorkbenchToolrailItem icon="地" label="本章场地">
        <SectionLabel>本章场地</SectionLabel>
        <div className="kv-writing-header-inspectors__list">
          {locations.length > 0 ? locations.map((location) => (
            <Link key={location.id} href={`/projects/${project.id}/locations?locationId=${location.id}`}>
              <strong>{location.name || "新场地"}</strong>
              <span>{preview(location.atmosphere || location.description, "等待补充场地信息。")}</span>
            </Link>
          )) : <p>本章还没有关联场地。</p>}
        </div>
      </WorkbenchToolrailItem>
    </WorkbenchToolrail>
  );
}
