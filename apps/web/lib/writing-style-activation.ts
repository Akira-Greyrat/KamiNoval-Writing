export function nextActiveWritingStyleId(
  activeWritingStyleId: string | undefined,
  selectedStyleId: string,
) {
  return activeWritingStyleId === selectedStyleId
    ? undefined
    : selectedStyleId;
}
