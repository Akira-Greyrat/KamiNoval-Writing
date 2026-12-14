const CHINESE_DIGITS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

function positiveIntegerToChinese(value: number) {
  if (!Number.isFinite(value) || value <= 0) {
    return "一";
  }

  const integer = Math.floor(value);

  if (integer < 10) {
    return CHINESE_DIGITS[integer] ?? String(integer);
  }

  if (integer < 20) {
    return `十${integer % 10 === 0 ? "" : CHINESE_DIGITS[integer % 10]}`;
  }

  if (integer < 100) {
    const tens = Math.floor(integer / 10);
    const ones = integer % 10;

    return `${CHINESE_DIGITS[tens]}十${ones === 0 ? "" : CHINESE_DIGITS[ones]}`;
  }

  return String(integer);
}

export function chapterOrdinalLabel(index: number) {
  return `第${positiveIntegerToChinese(index + 1)}章`;
}

export function stripChapterOrdinalPrefix(title: string) {
  return title
    .trim()
    .replace(
      /^\s*(?:第\s*[\d一二三四五六七八九十百千万两〇零]+\s*[章节回]|chapter\s*\d+)\s*(?:[：:、.\-—·]\s*)?/iu,
      "",
    )
    .replace(/^[：:、.\-—·\s]+/u, "")
    .trim();
}

export function formatChapterDisplayTitle(title: string | undefined, index: number) {
  const ordinal = chapterOrdinalLabel(index);
  const cleanTitle = stripChapterOrdinalPrefix(title ?? "");

  return cleanTitle ? `${ordinal}：${cleanTitle}` : ordinal;
}
