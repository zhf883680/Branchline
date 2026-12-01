import { describe, expect, it } from "vitest";
import { buildRefTree } from "./ref-tree";

describe("buildRefTree", () => {
  it("groups branch names into nested folders", () => {
    const tree = buildRefTree([
      { name: "main", fullName: "refs/heads/main" },
      { name: "feature/history", fullName: "refs/heads/feature/history" },
      { name: "feature/ui/products", fullName: "refs/heads/feature/ui/products" },
      { name: "release/1.0", fullName: "refs/heads/release/1.0" },
    ]);

    expect(tree.map((node) => `${node.type}:${node.name}`)).toEqual([
      "folder:feature",
      "folder:release",
      "leaf:main",
    ]);
    expect(tree[0]).toMatchObject({
      type: "folder",
      name: "feature",
      children: [
        {
          type: "folder",
          name: "ui",
          children: [{ type: "leaf", name: "products" }],
        },
        { type: "leaf", name: "history" },
      ],
    });
  });

  it("keeps the complete reference while shortening the displayed label", () => {
    const tree = buildRefTree([
      { name: "origin/feature/login", fullName: "refs/remotes/origin/feature/login" },
    ]);

    const origin = tree[0];
    expect(origin.type).toBe("folder");
    if (origin.type === "folder") {
      const feature = origin.children[0];
      expect(feature.type).toBe("folder");
      if (feature.type === "folder") {
        expect(feature.children[0]).toMatchObject({
          type: "leaf",
          name: "login",
          data: { name: "origin/feature/login" },
        });
      }
    }
  });
});
