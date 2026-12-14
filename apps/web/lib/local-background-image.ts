import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { getProjectAssetRoot } from "./project-asset-upload";

const MAX_BACKGROUND_SIZE_BYTES = 10 * 1024 * 1024;

const IMAGE_EXTENSIONS = new Map([
  ["image/jpeg", "jpg"],
  ["image/png", "png"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
]);

function backgroundExtension(file: File) {
  const mimeExtension = IMAGE_EXTENSIONS.get(file.type.toLowerCase());

  if (mimeExtension) {
    return mimeExtension;
  }

  const fileExtension = file.name.split(".").pop()?.toLowerCase();
  return fileExtension === "jpeg"
    ? "jpg"
    : fileExtension && new Set(IMAGE_EXTENSIONS.values()).has(fileExtension)
      ? fileExtension
      : null;
}

export async function storeLocalBackgroundImage(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || file.size === 0) {
    throw new Error("请选择背景图片。");
  }

  if (file.size > MAX_BACKGROUND_SIZE_BYTES) {
    throw new Error("背景图片不能超过 10MB。");
  }

  const extension = backgroundExtension(file);

  if (!extension) {
    throw new Error("仅支持 JPG、PNG、WEBP、GIF 图片。");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const hash = createHash("sha256").update(buffer).digest("hex").slice(0, 16);
  const fileName = `background-${hash}.${extension}`;
  const directory = path.join(getProjectAssetRoot(), "backgrounds");

  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, fileName), buffer);

  return `/project-assets/backgrounds/${fileName}`;
}
