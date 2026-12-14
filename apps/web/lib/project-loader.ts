import { cache } from "react";

import { getStorage } from "./storage";

/**
 * Shares a fully hydrated project within one server render. The project layout
 * needs the theme while the leaf route needs the same project data; without
 * this cache a navigation reads and parses every project artifact twice.
 */
export const loadProjectForRender = cache(async (projectId: string) =>
  getStorage().loadProject(projectId),
);
