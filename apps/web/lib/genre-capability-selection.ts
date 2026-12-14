export interface GenreCapabilityPackCandidate {
  description: string;
  genreHints: readonly string[];
  id: string;
  label: string;
}

function normalize(value: string) {
  return value.trim().toLocaleLowerCase().replace(/[\s、，,;；/|｜]+/gu, "");
}

function overlapScore(left: string, right: string) {
  if (!left || !right) return 0;
  if (left === right) return 1_000 + left.length;
  if (left.includes(right) || right.includes(left)) return 700 + Math.min(left.length, right.length);

  const leftCharacters = new Set(left);
  const commonCharacters = [...new Set(right)].filter((character) => leftCharacters.has(character)).length;
  return commonCharacters >= 2 ? commonCharacters * 40 : 0;
}

function packScore(pack: GenreCapabilityPackCandidate, tags: readonly string[]) {
  const terms = [...pack.genreHints, pack.label].map(normalize).filter(Boolean);
  return tags.reduce((total, tag) => total + Math.max(0, ...terms.map((term) => overlapScore(tag, term))), 0);
}

/**
 * Select the small set of genre lenses worth showing beside the author's tags.
 * A generic narrative lens keeps the section useful before a tag is chosen.
 */
export function selectGenreCapabilityPacks<T extends GenreCapabilityPackCandidate>(
  packs: readonly T[],
  tags: readonly string[],
  limit = 3,
): T[] {
  const selectedTags = tags.map(normalize).filter(Boolean);
  const maximum = Math.max(1, Math.min(3, Math.trunc(limit) || 3));
  const ranked = packs
    .map((pack, index) => ({ index, pack, score: packScore(pack, selectedTags) }))
    .sort((left, right) => right.score - left.score || left.index - right.index);
  const matches = ranked.filter((item) => item.score > 0);

  if (matches.length > 0) return matches.slice(0, maximum).map((item) => item.pack);

  const fallback = packs.find((pack) => pack.id === "adventure-growth") ?? packs[0];
  return fallback ? [fallback] : [];
}
