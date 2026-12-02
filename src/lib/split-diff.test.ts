import { describe, expect, it } from "vitest";
import { buildDiffFileContents, parseUnifiedDiff } from "./split-diff";

describe("parseUnifiedDiff", () => {
  it("pairs removed and added lines for side-by-side rendering", () => {
    const rows = parseUnifiedDiff(`diff --git a/file.ts b/file.ts
--- a/file.ts
+++ b/file.ts
@@ -2,3 +2,4 @@
 context
-before
+after
+extra
 tail
`);

    expect(rows).toHaveLength(5);
    expect(rows[2]).toMatchObject({
      kind: "row",
      oldLine: 3,
      newLine: 3,
      oldText: "before",
      newText: "after",
      changed: true,
    });
    expect(rows[3]).toMatchObject({
      oldLine: null,
      newLine: 4,
      oldText: "",
      newText: "extra",
      changed: true,
    });
    expect(rows[4]).toMatchObject({
      oldLine: 4,
      newLine: 5,
      oldText: "tail",
      newText: "tail",
      changed: false,
    });
  });

  it("renders added-only lines against an empty left side", () => {
    const rows = parseUnifiedDiff(`@@ -0,0 +1,2 @@
+one
+two
`);

    expect(rows.slice(1)).toEqual([
      {
        kind: "row",
        oldLine: null,
        newLine: 1,
        oldText: "",
        newText: "one",
        changed: true,
      },
      {
        kind: "row",
        oldLine: null,
        newLine: 2,
        oldText: "",
        newText: "two",
        changed: true,
      },
    ]);
  });

  it("reconstructs file contents with original line numbers for diff highlighting", () => {
    const content = buildDiffFileContents(`diff --git a/file.ts b/file.ts
--- a/file.ts
+++ b/file.ts
@@ -2,3 +2,4 @@
 context
-before
+after
+extra
 tail
`);

    expect(content).toEqual({
      oldContent: "\ncontext\nbefore\ntail",
      newContent: "\ncontext\nafter\nextra\ntail",
    });
  });
});
