"use client";

export async function saveAssetDownload(
  blob: Blob,
  fileName: string,
  projectId: string,
  title: string,
) {
  if (window.kamiDesktop) {
    const targetPath = await window.kamiDesktop.pickProjectExportTarget({
      defaultPath: fileName,
      title,
    });
    if (targetPath === null) return "已取消导出。";
    const saved = await window.kamiDesktop.saveProjectExportFile({
      blob,
      fileName,
      projectId,
      targetPath: targetPath || undefined,
    });
    return `已保存到：${saved.filePath}`;
  }
  const url = URL.createObjectURL(blob);
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    return "已交给浏览器下载。";
  } finally {
    URL.revokeObjectURL(url);
  }
}
