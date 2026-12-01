import type {
  CommitDetails,
  CommitSummary,
  DiffResult,
  RepositorySnapshot,
} from "../types";

const commits: CommitSummary[] = [
  summary("9e7c4a1", "合并提交图与中文界面", ["3b81f20", "67ad8cc"], ["HEAD -> main", "origin/main"], "5 分钟前"),
  summary("3b81f20", "补充 macOS 打包与安装说明", ["ab69c10"], ["main"], "18 分钟前"),
  summary("67ad8cc", "完善冲突处理中文提示", ["5f2419d"], ["feature/history"], "42 分钟前"),
  summary("ab69c10", "增加文件历史与差异面板", ["f0d7221"], [], "1 小时前"),
  summary("5f2419d", "设计提交图并行分支布局", ["f0d7221"], ["tag: v0.1.0"], "昨天"),
  summary("f0d7221", "实现 Rust Git 命令层", ["02ebc92"], [], "昨天"),
  summary("02ebc92", "初始化桌面应用与中文主题", [], ["origin/release/1.0"], "2 天前"),
].map((commit, index) => ({
  ...commit,
  authoredAt: new Date(Date.now() - (index + 1) * 37 * 60 * 1000).toISOString(),
  authorName: index % 2 === 0 ? "周峰" : "测试用户",
  authorEmail: "zhoufeng@example.com",
}));

const details: Record<string, CommitDetails> = Object.fromEntries(
  commits.map((commit, index) => [
    commit.hash,
    {
      summary: commit,
      body:
        index === 0
          ? "将提交图、提交详情和工作区差异整合到同一套中文工作流中。\n\n保留 Rebased 的三栏布局，同时移除 IntelliJ 平台相关配置。"
          : "用于本地可视化验收的演示提交。",
      files:
        index === 0
          ? [
              { status: "M", path: "src/components/CommitGraph.tsx", originalPath: null },
              { status: "A", path: "src/components/DetailsPanel.tsx", originalPath: null },
              { status: "M", path: "src/styles.css", originalPath: null },
              { status: "R", path: "src/lib/graph.ts", originalPath: "src/lib/layout.ts" },
            ]
          : [{ status: "M", path: "README.md", originalPath: null }],
      containingBranches:
        commit.hash.startsWith("67ad8cc")
          ? [
              {
                name: "main",
                fullName: "refs/heads/main",
                current: true,
                remote: false,
              },
              {
                name: "feature/history",
                fullName: "refs/heads/feature/history",
                current: false,
                remote: false,
              },
              {
                name: "origin/main",
                fullName: "refs/remotes/origin/main",
                current: false,
                remote: true,
              },
            ]
          : [
              {
                name: "main",
                fullName: "refs/heads/main",
                current: true,
                remote: false,
              },
              {
                name: "origin/main",
                fullName: "refs/remotes/origin/main",
                current: false,
                remote: true,
              },
            ],
    },
  ]),
);

const snapshot: RepositorySnapshot = {
  root: "/Users/zhoufeng/Projects/rebased-rust",
  name: "rebased-rust",
  currentBranch: "main",
  detached: false,
  head: commits[0].hash,
  operation: null,
  ahead: 1,
  behind: 0,
  branches: [
    {
      name: "main",
      fullName: "refs/heads/main",
      hash: commits[0].hash,
      current: true,
      remote: false,
      upstream: "origin/main",
      ahead: 1,
      behind: 0,
      subject: commits[0].subject,
    },
    {
      name: "feature/history",
      fullName: "refs/heads/feature/history",
      hash: "67ad8cc",
      current: false,
      remote: false,
      upstream: null,
      ahead: 0,
      behind: 0,
      subject: "完善冲突处理中文提示",
    },
    {
      name: "release/1.0",
      fullName: "refs/heads/release/1.0",
      hash: "02ebc92",
      current: false,
      remote: false,
      upstream: "origin/release/1.0",
      ahead: 0,
      behind: 0,
      subject: "初始化桌面应用与中文主题",
    },
    {
      name: "origin/main",
      fullName: "refs/remotes/origin/main",
      hash: "3b81f20",
      current: false,
      remote: true,
      upstream: null,
      ahead: 0,
      behind: 0,
      subject: "补充 macOS 打包与安装说明",
    },
    {
      name: "origin/release/1.0",
      fullName: "refs/remotes/origin/release/1.0",
      hash: "02ebc92",
      current: false,
      remote: true,
      upstream: null,
      ahead: 0,
      behind: 0,
      subject: "初始化桌面应用与中文主题",
    },
  ],
  tags: [
    {
      name: "v0.1.0",
      hash: "5f2419d",
      subject: "首个可用版本",
    },
  ],
  remotes: [{ name: "origin", url: "git@github.com:zhoufeng/rebased-rust.git" }],
  stashes: [
    {
      reference: "stash@{0}",
      hash: "80f32ac",
      date: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
      message: "WIP on main: 临时保存分支树样式",
    },
  ],
  status: [
    {
      path: "README.md",
      originalPath: null,
      indexStatus: "M",
      worktreeStatus: "M",
      staged: true,
      unstaged: true,
      untracked: false,
      conflict: false,
    },
    {
      path: "src/styles.css",
      originalPath: null,
      indexStatus: "M",
      worktreeStatus: ".",
      staged: true,
      unstaged: false,
      untracked: false,
      conflict: false,
    },
    {
      path: "notes.txt",
      originalPath: null,
      indexStatus: "?",
      worktreeStatus: "?",
      staged: false,
      unstaged: true,
      untracked: true,
      conflict: false,
    },
  ],
};

export async function demoInvoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  await new Promise((resolve) => window.setTimeout(resolve, 40));
  let value: unknown;
  switch (command) {
    case "startup_repository":
      value = new URLSearchParams(window.location.search).has("welcome")
        ? null
        : snapshot.root;
      break;
    case "open_repo":
      value = snapshot;
      break;
    case "load_commit_log":
      value = commitsForReference(
        typeof args?.reference === "string" ? args.reference : null,
      );
      break;
    case "load_commit_details":
      value = details[String(args?.hash)] ?? details[commits[0].hash];
      break;
    case "load_commit_diff":
      value = demoDiff(String(args?.path ?? "src/components/CommitGraph.tsx"));
      break;
    case "load_worktree_diff":
      value = demoDiff(String(args?.path ?? "README.md"));
      break;
    case "load_file_history":
      value = commits.slice(0, 4);
      break;
    case "list_repo_files":
      value = [
        "README.md",
        "docs/history.md",
        "src/App.tsx",
        "src/components/CommitGraph.tsx",
        "src/components/DetailsPanel.tsx",
        "src/lib/graph.ts",
        "src/styles.css",
      ];
      break;
    case "run_git_action":
      value = "浏览器预览模式不执行 Git 操作";
      break;
    case "clone_repo":
      value = snapshot;
      break;
    default:
      throw new Error(`未知演示命令：${command}`);
  }
  return value as T;
}

function commitsForReference(reference: string | null): CommitSummary[] {
  if (!reference) return commits;
  if (reference === "feature/history") {
    return commits.filter((commit) =>
      ["67ad8cc", "5f2419d", "f0d7221", "02ebc92"].includes(
        commit.hash.slice(0, 7),
      ),
    );
  }
  if (reference === "release/1.0") {
    return commits.filter((commit) =>
      ["02ebc92"].includes(commit.hash.slice(0, 7)),
    );
  }
  return commits;
}

function summary(
  hash: string,
  subject: string,
  parents: string[],
  refs: string[],
  _relative: string,
): CommitSummary {
  return {
    hash: hash.padEnd(40, "0"),
    parents: parents.map((parent) => parent.padEnd(40, "0")),
    authorName: "",
    authorEmail: "",
    authoredAt: "",
    refs,
    subject,
  };
}

function demoDiff(path: string): DiffResult {
  return {
    binary: false,
    truncated: false,
    text: `diff --git a/${path} b/${path}
index 10a2f6c..7b9ed41 100644
--- a/${path}
+++ b/${path}
@@ -1,8 +1,12 @@
 import { useMemo } from "react";
-import { buildGraph } from "./layout";
+import { layoutCommitGraph } from "./graph";
 
 export function CommitHistory({ commits }) {
-  const graph = buildGraph(commits);
+  const graph = useMemo(
+    () => layoutCommitGraph(commits),
+    [commits],
+  );
 
   return (
     <div className="commit-history">
-      {graph.rows.map(renderCommit)}
+      {commits.map((commit, index) =>
+        renderCommit(commit, graph.rows[index]),
+      )}
     </div>
   );
 }`,
  };
}
