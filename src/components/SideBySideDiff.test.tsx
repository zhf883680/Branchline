/** @vitest-environment jsdom */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SideBySideDiff } from "./SideBySideDiff";

vi.mock("@git-diff-view/react", () => ({
  DiffModeEnum: {
    SplitGitHub: 1,
    Unified: 4,
  },
  DiffView: ({ diffViewWrap }: { diffViewWrap: boolean }) => (
    <div data-testid="diff-view" data-library-wrap={String(diffViewWrap)} />
  ),
}));

describe("SideBySideDiff", () => {
  afterEach(cleanup);

  beforeEach(() => {
    localStorage.clear();
  });

  it("enables visual wrapping by default while keeping resizable split panes", () => {
    render(
      <SideBySideDiff
        title="file.ts"
        subtitle="HEAD · file.ts"
        loading={false}
        diff={{
          binary: false,
          truncated: false,
          text: `diff --git a/file.ts b/file.ts
--- a/file.ts
+++ b/file.ts
@@ -1 +1 @@
-const before = "a very long line";
+const after = "a very long line";
`,
        }}
      />,
    );

    const wrapButton = screen.getByRole("button", { name: /自动换行/ });
    const content = screen.getByTestId("diff-view").parentElement;

    expect(wrapButton.getAttribute("aria-pressed")).toBe("true");
    expect(content?.classList.contains("wrap-enabled")).toBe(true);
    expect(screen.getByTestId("diff-view").getAttribute("data-library-wrap")).toBe("false");
  });

  it("uses the bounded preview instead of the rich diff renderer for large files", () => {
    const text = Array.from({ length: 9_000 }, (_, index) => `+line ${index}`).join("\n");

    render(
      <SideBySideDiff
        title="large.log"
        subtitle="HEAD · large.log"
        loading={false}
        diff={{ binary: false, truncated: false, text }}
      />,
    );

    expect(screen.queryByTestId("diff-view")).toBeNull();
    expect(screen.getByText("已启用大文件安全模式")).toBeTruthy();
    expect(screen.getByText(/另有 7,800 行未显示/)).toBeTruthy();
  });
});
