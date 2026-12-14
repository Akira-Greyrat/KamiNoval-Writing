const ZIP_END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const ZIP_CENTRAL_DIRECTORY_FILE = 0x02014b50;
const MAX_ARCHIVE_ENTRIES = 200;
const MAX_ARCHIVE_ENTRY_BYTES = 10 * 1024 * 1024;
const MAX_ARCHIVE_UNCOMPRESSED_BYTES = 64 * 1024 * 1024;

function readUint32(view: DataView, offset: number) {
  return view.getUint32(offset, true);
}

function readUint16(view: DataView, offset: number) {
  return view.getUint16(offset, true);
}

function findEndOfCentralDirectory(view: DataView) {
  const earliestOffset = Math.max(0, view.byteLength - 22 - 65_535);

  for (let offset = view.byteLength - 22; offset >= earliestOffset; offset -= 1) {
    if (readUint32(view, offset) === ZIP_END_OF_CENTRAL_DIRECTORY) return offset;
  }

  throw new Error("ZIP 文件缺少有效目录。");
}

/**
 * Reject oversized, encrypted, split, and ZIP64 archives before handing them
 * to an in-memory decompressor. This keeps imported asset archives bounded.
 */
export function assertSafeZipArchive(bytes: Uint8Array) {
  if (bytes.byteLength < 22) throw new Error("ZIP 文件过小或无效。");

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const endOffset = findEndOfCentralDirectory(view);
  const diskNumber = readUint16(view, endOffset + 4);
  const centralDirectoryDisk = readUint16(view, endOffset + 6);
  const entriesOnDisk = readUint16(view, endOffset + 8);
  const entryCount = readUint16(view, endOffset + 10);
  const centralDirectorySize = readUint32(view, endOffset + 12);
  const centralDirectoryOffset = readUint32(view, endOffset + 16);

  if (
    diskNumber !== 0 ||
    centralDirectoryDisk !== 0 ||
    entriesOnDisk !== entryCount ||
    entryCount > MAX_ARCHIVE_ENTRIES ||
    centralDirectoryOffset + centralDirectorySize > endOffset
  ) {
    throw new Error("ZIP 文件结构不受支持或包含过多条目。");
  }

  let offset = centralDirectoryOffset;
  let totalUncompressedBytes = 0;

  for (let index = 0; index < entryCount; index += 1) {
    if (offset + 46 > endOffset || readUint32(view, offset) !== ZIP_CENTRAL_DIRECTORY_FILE) {
      throw new Error("ZIP 文件目录损坏。");
    }

    const flags = readUint16(view, offset + 8);
    const compressedSize = readUint32(view, offset + 20);
    const uncompressedSize = readUint32(view, offset + 24);
    const fileNameLength = readUint16(view, offset + 28);
    const extraLength = readUint16(view, offset + 30);
    const commentLength = readUint16(view, offset + 32);

    if (
      (flags & 0x1) !== 0 ||
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      uncompressedSize > MAX_ARCHIVE_ENTRY_BYTES
    ) {
      throw new Error("ZIP 文件包含不受支持或过大的条目。");
    }

    totalUncompressedBytes += uncompressedSize;
    if (totalUncompressedBytes > MAX_ARCHIVE_UNCOMPRESSED_BYTES) {
      throw new Error("ZIP 解压后的内容超过 64MB 限制。");
    }

    offset += 46 + fileNameLength + extraLength + commentLength;
  }

  if (offset > centralDirectoryOffset + centralDirectorySize) {
    throw new Error("ZIP 文件目录长度无效。");
  }
}
