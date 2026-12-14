type ClassValue = false | null | string | undefined | Record<string, boolean | null | undefined>;

export function cn(...values: ClassValue[]) {
  return values
    .flatMap((value) => {
      if (!value) {
        return [];
      }

      if (typeof value === "string") {
        return value.trim().split(/\s+/);
      }

      return Object.entries(value)
        .filter(([, enabled]) => Boolean(enabled))
        .map(([className]) => className);
    })
    .filter(Boolean)
    .join(" ");
}
