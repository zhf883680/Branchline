import { describe, expect, it } from "vitest";
import { loadViewCache, saveViewCache, type StorageLike } from "./view-cache";

function memoryStorage(): StorageLike {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

describe("repository view cache", () => {
  it("keeps filters and selected files separate for each repository", () => {
    const storage = memoryStorage();
    saveViewCache(
      "/repo/a",
      {
        query: "登录",
        author: "周峰",
        dateFilter: "month",
        selectedHash: "abc",
        selectedFile: "src/login.ts",
        historyFile: "src/auth.ts",
        historyReference: "feature/login",
      },
      storage,
    );
    saveViewCache(
      "/repo/b",
      {
        query: "支付",
        author: "",
        dateFilter: "all",
        selectedHash: null,
        selectedFile: null,
        historyFile: null,
        historyReference: "main",
      },
      storage,
    );

    expect(loadViewCache("/repo/a", storage)).toMatchObject({
      query: "登录",
      author: "周峰",
      selectedFile: "src/login.ts",
      historyFile: "src/auth.ts",
      historyReference: "feature/login",
    });
    expect(loadViewCache("/repo/b", storage)).toMatchObject({
      query: "支付",
      selectedFile: null,
      historyFile: null,
      historyReference: "main",
    });
  });

  it("ignores malformed cached values", () => {
    const storage = memoryStorage();
    storage.setItem("rebased-rust:view:/repo", "{bad json");

    expect(loadViewCache("/repo", storage)).toEqual({});
  });
});
