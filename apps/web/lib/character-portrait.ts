import type { Character } from "@kaminoval/domain";

export const DEFAULT_CHARACTER_PORTRAITS = {
  female: "/characters/default-character-female.png",
  male: "/characters/default-character-male.png",
} as const;

export type CharacterPortraitGender = keyof typeof DEFAULT_CHARACTER_PORTRAITS;

type CharacterPortraitSource = Pick<
  Character,
  "appearance" | "backstory" | "gender" | "imagePath" | "motivation" | "name" | "personality"
>;

const MALE_PROFILE_PATTERN =
  /(?:\bmale\b|男性|男人|男孩|少年|青年男子|中年男子|老者|父亲|哥哥|弟弟|丈夫|男主|他(?:的|是|有|在|将|会|曾))/i;
const FEMALE_PROFILE_PATTERN =
  /(?:\bfemale\b|女性|女人|女孩|少女|青年女子|中年女子|老妇|母亲|姐姐|妹妹|妻子|女主|她(?:的|是|有|在|将|会|曾))/i;

export function resolveCharacterGender(
  character: CharacterPortraitSource,
): CharacterPortraitGender {
  if (character.gender === "male" || character.gender === "female") {
    return character.gender;
  }

  const profile = [
    character.name,
    character.appearance,
    character.personality,
    character.backstory,
    character.motivation,
  ].join(" ");

  if (MALE_PROFILE_PATTERN.test(profile)) {
    return "male";
  }

  if (FEMALE_PROFILE_PATTERN.test(profile)) {
    return "female";
  }

  return "female";
}

export function resolveCharacterPortrait(
  character: CharacterPortraitSource,
): string {
  const uploadedPortrait = character.imagePath?.trim();

  if (uploadedPortrait) {
    return uploadedPortrait;
  }

  return DEFAULT_CHARACTER_PORTRAITS[resolveCharacterGender(character)];
}
