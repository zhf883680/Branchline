/** @vitest-environment jsdom */

import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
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
});
