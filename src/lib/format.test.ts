import { describe, expect, it } from "vitest";
import {
  formatCommitDateTime,
  formatFileStatus,
  formatRelativeTime,
  shortHash,
} from "./format";

describe("format helpers", () => {
  it("formats recent timestamps in Chinese", () => {
    const now = new Date("2026-12-01T12:00:00+08:00");
    expect(formatRelativeTime("2026-12-01T10:00:00+08:00", now)).toBe(
      "2 小时前",
    );
    expect(formatRelativeTime("2026-11-29T12:00:00+08:00", now)).toBe(
      "2 天前",
    );
  });

  it("uses localized file status labels", () => {
    expect(formatFileStatus("A")).toBe("新增");
    expect(formatFileStatus("M")).toBe("修改");
    expect(formatFileStatus("D")).toBe("删除");
    expect(formatFileStatus("R")).toBe("重命名");
  });

  it("shortens commit hashes", () => {
    expect(shortHash("578a2c695f5f8696fbc2da4754474493e6e918eb")).toBe(
      "578a2c6",
    );
  });

  it("shows an exact commit date and time without changing lines", () => {
    const now = new Date("2026-12-01T20:00:00+08:00");
    expect(formatCommitDateTime("2026-12-01T14:35:00+08:00", now)).toBe(
      "12-01 14:35",
    );
    expect(formatCommitDateTime("2025-06-08T09:07:00+08:00", now)).toBe(
      "2025-06-08 09:07",
    );
  });
});
