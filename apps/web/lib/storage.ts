import { JsonFileStorage, SqliteFileStorage } from "@kaminoval/storage";

import { getDataDir } from "./data-dir";
import { createExampleProject } from "./example-project";

export function getStorage() {
  // JSON remains an explicit emergency rollback path while SQLite is the
  // canonical local store. Do not expose this through application settings.
  if (process.env.KAMINOVAL_STORAGE_BACKEND === "json") {
    return new JsonFileStorage({ baseDir: getDataDir() });
  }

  return new SqliteFileStorage({
    baseDir: getDataDir(),
    createExampleProject,
  });
}
