export type SplitDiffRow =
  | { kind: "hunk"; header: string }
  | {
      kind: "row";
      oldLine: number | null;
      newLine: number | null;
      oldText: string;
      newText: string;
      changed: boolean;
    };

export function parseUnifiedDiff(text: string): SplitDiffRow[] {
  const lines = text.split("\n");
  const rows: SplitDiffRow[] = [];
  let oldLine: number | null = null;
  let newLine: number | null = null;
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    const hunk = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (hunk) {
      oldLine = Number(hunk[1]);
      newLine = Number(hunk[2]);
      rows.push({ kind: "hunk", header: line });
      index += 1;
      continue;
    }
    if (oldLine === null || newLine === null) {
      index += 1;
      continue;
    }
    if (line.startsWith(" ")) {
      rows.push({
        kind: "row",
        oldLine,
        newLine,
        oldText: line.slice(1),
        newText: line.slice(1),
        changed: false,
      });
      oldLine += 1;
      newLine += 1;
      index += 1;
      continue;
    }
    if (line.startsWith("-")) {
      const removed: string[] = [];
      while (
        index < lines.length &&
        lines[index].startsWith("-") &&
        !lines[index].startsWith("---")
      ) {
        removed.push(lines[index].slice(1));
        index += 1;
      }
      const added: string[] = [];
      while (
        index < lines.length &&
        lines[index].startsWith("+") &&
        !lines[index].startsWith("+++")
      ) {
        added.push(lines[index].slice(1));
        index += 1;
      }
      appendChangeRows(rows, removed, added, oldLine, newLine);
      oldLine += removed.length;
      newLine += added.length;
      continue;
    }
    if (line.startsWith("+")) {
      const added: string[] = [];
      while (
        index < lines.length &&
        lines[index].startsWith("+") &&
        !lines[index].startsWith("+++")
      ) {
        added.push(lines[index].slice(1));
        index += 1;
      }
      appendChangeRows(rows, [], added, oldLine, newLine);
      newLine += added.length;
      continue;
    }
    index += 1;
  }
  return rows;
}

export function buildDiffFileContents(text: string): {
  oldContent: string;
  newContent: string;
} {
  const rows = parseUnifiedDiff(text);
  const oldLines: string[] = [];
  const newLines: string[] = [];

  for (const row of rows) {
    if (row.kind === "row") {
      if (row.oldLine !== null) {
        oldLines[row.oldLine - 1] = row.oldText;
      }
      if (row.newLine !== null) {
        newLines[row.newLine - 1] = row.newText;
      }
    }
  }

  return {
    oldContent: joinLines(oldLines),
    newContent: joinLines(newLines),
  };
}

function joinLines(lines: string[]): string {
  if (lines.length === 0) return "";
  return Array.from({ length: lines.length }, (_, index) => lines[index] ?? "").join("\n");
}

function appendChangeRows(
  rows: SplitDiffRow[],
  removed: string[],
  added: string[],
  oldStart: number,
  newStart: number,
): void {
  const length = Math.max(removed.length, added.length);
  for (let offset = 0; offset < length; offset += 1) {
    rows.push({
      kind: "row",
      oldLine: offset < removed.length ? oldStart + offset : null,
      newLine: offset < added.length ? newStart + offset : null,
      oldText: removed[offset] ?? "",
      newText: added[offset] ?? "",
      changed: true,
    });
  }
}
