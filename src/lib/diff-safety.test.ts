import { describe, expect, it } from "vitest";
import { analyzeDiffText } from "./diff-safety";

describe("analyzeDiffText", () => {
  it("keeps normal code diffs on the rich renderer", () => {
    const result = analyzeDiffText("@@ -1 +1 @@\n-old\n+new");

    expect(result.isLarge).toBe(false);
    expect(result.previewLines).toHaveLength(3);
  });

  it("switches large line counts to a bounded preview", () => {
    const text = Array.from({ length: 9_000 }, (_, index) => `line ${index}`).join("\n");

    const result = analyzeDiffText(text);

    expect(result.isLarge).toBe(true);
    expect(result.reason).toContain("行");
    expect(result.previewLines).toHaveLength(1_200);
    expect(result.omittedLines).toBe(7_800);
  });

  it("limits oversized single-line content", () => {
    const result = analyzeDiffText("x".repeat(600_000));

    expect(result.isLarge).toBe(true);
    expect(result.reason).toContain("大小");
    expect(result.previewLines[0]).toContain("当前行过长");
    expect(result.previewLines[0].length).toBeLessThan(2_100);
    expect(result.previewTruncated).toBe(true);
  });
});
