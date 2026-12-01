/** @vitest-environment jsdom */

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FilePicker } from "./FilePicker";

describe("FilePicker", () => {
  it("opens on the first pointer press", () => {
    render(
      <FilePicker
        files={["src/App.tsx"]}
        selectedFile={null}
        onSelect={vi.fn()}
      />,
    );

    fireEvent.pointerDown(screen.getByRole("button", { name: /全部文件/ }));

    expect(screen.getByPlaceholderText("搜索文件路径")).toBeTruthy();
  });
});
