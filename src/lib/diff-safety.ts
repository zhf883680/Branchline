export const LARGE_DIFF_BYTE_LIMIT = 512_000;
export const LARGE_DIFF_LINE_LIMIT = 8_000;
export const LARGE_DIFF_PREVIEW_LINES = 1_200;
const LARGE_DIFF_PREVIEW_LINE_CHARS = 2_000;
const LARGE_DIFF_PREVIEW_TOTAL_CHARS = 200_000;

export type DiffSafetyResult = {
  isLarge: boolean;
  reason: string | null;
  totalLines: number;
  previewLines: string[];
  previewTruncated: boolean;
  omittedLines: number;
};

export function analyzeDiffText(text: string): DiffSafetyResult {
  const lines = text.split("\n");
  const totalLines = lines.length;
  const tooLarge = text.length > LARGE_DIFF_BYTE_LIMIT;
  const tooManyLines = totalLines > LARGE_DIFF_LINE_LIMIT;
  if (!tooLarge && !tooManyLines) {
    return {
      isLarge: false,
      reason: null,
      totalLines,
      previewLines: lines,
      previewTruncated: false,
      omittedLines: 0,
    };
  }

  const previewLines: string[] = [];
  let usedChars = 0;
  let previewTruncated = false;
  for (const line of lines.slice(0, LARGE_DIFF_PREVIEW_LINES)) {
    const remaining = LARGE_DIFF_PREVIEW_TOTAL_CHARS - usedChars;
    if (remaining <= 0) {
      previewTruncated = true;
      break;
    }
    const clippedLine = line.length > LARGE_DIFF_PREVIEW_LINE_CHARS;
    const clipped = clippedLine
      ? `${line.slice(0, LARGE_DIFF_PREVIEW_LINE_CHARS)} …[当前行过长，已截断]`
      : line;
    if (clippedLine) previewTruncated = true;
    const visible = clipped.slice(0, remaining);
    previewLines.push(
      visible.length < clipped.length ? `${visible} …[预览内容已截断]` : visible,
    );
    if (visible.length < clipped.length) previewTruncated = true;
    usedChars += visible.length;
  }
  return {
    isLarge: true,
    reason: tooManyLines
      ? `文件差异超过 ${LARGE_DIFF_LINE_LIMIT.toLocaleString()} 行`
      : `文件差异大小超过 ${Math.round(LARGE_DIFF_BYTE_LIMIT / 1024)} KB`,
    totalLines,
    previewLines,
    previewTruncated,
    omittedLines: Math.max(0, totalLines - previewLines.length),
  };
}
