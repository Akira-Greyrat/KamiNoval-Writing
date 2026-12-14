export interface FlavorTag {
  name: string;
  intensity: number;
  description: string;
}

export interface Capability {
  name: string;
  level: number;
  description: string;
  unlocks: string[];
}

export interface SkillChange {
  target: string;
  newLevel: number;
  newTags: string[];
}

export interface Period {
  name: string;
  triggerCondition: string;
  triggerAuto: boolean;
  personalityShift: string;
  skillChanges: SkillChange[];
  keyEvents: string[];
  promptModifier: string;
}

export interface Relationship {
  targetId: string;
  type: string;
  intensity: number;
  history: string[];
}

export interface Character {
  id: string;
  /**
   * The canonical archive identity. For a concealed character this is an
   * author-facing value and must not be used in story prose until revealed.
   */
  name: string;
  /** The in-story form of address used while the canonical name is concealed. */
  narrativeAlias?: string;
  /** Missing on legacy records means the canonical name is already public. */
  identityStatus?: "concealed" | "revealed";
  gender?: "female" | "male";
  imagePath?: string;
  appearance: string;
  personality: string;
  backstory: string;
  motivation: string;
  /** User-managed labels, separate from the structured radar flavor tags. */
  tags?: string[];
  behaviorPatterns: string[];
  flavorTags: FlavorTag[];
  capabilities: Capability[];
  periods: Period[];
  relationships: Relationship[];
  promptTemplate?: string;
}

/**
 * Role labels are author-managed text, so accept the common Chinese forms
 * rather than introducing a second, competing role field.
 */
const PROTAGONIST_ROLE_TAGS = new Set(["主角", "主人公", "男主", "女主"]);

export function isCharacterProtagonist(character: Character) {
  return (character.tags ?? []).some((tag) =>
    PROTAGONIST_ROLE_TAGS.has(tag.trim()),
  );
}

export function isCharacterIdentityConcealed(character: Character) {
  return (
    character.identityStatus === "concealed" &&
    Boolean(character.narrativeAlias?.trim())
  );
}

/** The only name that generated story content may use at the current time. */
export function getCharacterNarrativeName(character: Character) {
  return isCharacterIdentityConcealed(character)
    ? character.narrativeAlias!.trim()
    : character.name.trim();
}
