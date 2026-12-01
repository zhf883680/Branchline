import { describe, expect, it } from "vitest";
import {
  getGraphMetrics,
  layoutCommitGraph,
  type GraphCommit,
} from "./graph";

function commit(
  hash: string,
  parents: string[],
  subject = hash,
): GraphCommit {
  return {
    hash,
    parents,
    authorName: "测试用户",
    authorEmail: "test@example.com",
    authoredAt: "2026-12-01T10:00:00+08:00",
    refs: [],
    subject,
  };
}

describe("layoutCommitGraph", () => {
  it("keeps a linear history in one lane", () => {
    const layout = layoutCommitGraph([
      commit("c3", ["c2"]),
      commit("c2", ["c1"]),
      commit("c1", []),
    ]);

    expect(layout.rows.map((row) => row.lane)).toEqual([0, 0, 0]);
    expect(layout.laneCount).toBe(1);
  });

  it("assigns a merge parent to a second lane", () => {
    const layout = layoutCommitGraph([
      commit("merge", ["main", "feature"]),
      commit("main", ["base"]),
      commit("feature", ["base"]),
      commit("base", []),
    ]);

    expect(layout.rows[0].lane).toBe(0);
    expect(layout.rows[1].lane).toBe(0);
    expect(layout.rows[2].lane).toBe(1);
    expect(layout.rows[0].parents).toEqual([
      { hash: "main", lane: 0 },
      { hash: "feature", lane: 1 },
    ]);
  });
});

describe("getGraphMetrics", () => {
  it("caps graph width when a repository has many active lanes", () => {
    const normal = getGraphMetrics(4);
    const crowded = getGraphMetrics(80);

    expect(normal.width).toBeLessThan(crowded.width);
    expect(crowded.width).toBeLessThanOrEqual(180);
    expect(crowded.laneSpacing).toBeLessThan(normal.laneSpacing);
  });
});
