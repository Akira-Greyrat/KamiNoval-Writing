export type Result<T, E = Error> =
  | { ok: true; value: T }
  | { ok: false; error: E };

export const createId = (prefix: string) =>
  `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
