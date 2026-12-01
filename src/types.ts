export type RepositorySnapshot = {
  root: string;
  name: string;
  currentBranch: string | null;
  detached: boolean;
  head: string | null;
  operation: string | null;
  branches: BranchInfo[];
  tags: TagInfo[];
  remotes: RemoteInfo[];
  stashes: StashInfo[];
  status: StatusEntry[];
  ahead: number;
  behind: number;
};

export type BranchInfo = {
  name: string;
  fullName: string;
  hash: string;
  current: boolean;
  remote: boolean;
  upstream: string | null;
  ahead: number;
  behind: number;
  subject: string;
};

export type TagInfo = {
  name: string;
  hash: string;
  subject: string;
};

export type RemoteInfo = {
  name: string;
  url: string;
};

export type StashInfo = {
  reference: string;
  hash: string;
  date: string;
  message: string;
};

export type StatusEntry = {
  path: string;
  originalPath: string | null;
  indexStatus: string;
  worktreeStatus: string;
  staged: boolean;
  unstaged: boolean;
  untracked: boolean;
  conflict: boolean;
};

export type CommitSummary = {
  hash: string;
  parents: string[];
  authorName: string;
  authorEmail: string;
  authoredAt: string;
  refs: string[];
  subject: string;
};

export type CommitFile = {
  status: string;
  path: string;
  originalPath: string | null;
};

export type CommitDetails = {
  summary: CommitSummary;
  body: string;
  files: CommitFile[];
  containingBranches: ContainingBranch[];
};

export type ContainingBranch = {
  name: string;
  fullName: string;
  current: boolean;
  remote: boolean;
};

export type DiffResult = {
  text: string;
  binary: boolean;
  truncated: boolean;
};

export type ResetMode = "soft" | "mixed" | "hard";

export type GitAction =
  | { type: "stage"; paths: string[] }
  | { type: "unstage"; paths: string[] }
  | { type: "discard"; paths: string[] }
  | { type: "commit"; message: string; amend: boolean }
  | { type: "checkout"; reference: string }
  | { type: "createBranch"; name: string; checkout: boolean }
  | { type: "deleteBranch"; name: string; force: boolean }
  | { type: "deleteRemoteBranch"; remote: string; branch: string }
  | {
      type: "createWorktree";
      path: string;
      branch: string;
      newBranch: string | null;
    }
  | { type: "renameBranch"; oldName: string; newName: string }
  | { type: "fetch"; remote: string | null }
  | { type: "pull"; remote: string | null; rebase: boolean }
  | {
      type: "push";
      remote: string | null;
      branch: string | null;
      setUpstream: boolean;
      forceWithLease: boolean;
    }
  | { type: "merge"; reference: string }
  | { type: "rebase"; reference: string }
  | { type: "cherryPick"; revision: string }
  | { type: "revert"; revision: string }
  | { type: "reset"; revision: string; mode: ResetMode }
  | { type: "createTag"; name: string; message: string | null }
  | { type: "deleteTag"; name: string }
  | { type: "stashSave"; message: string | null }
  | { type: "stashPop"; index: number | null }
  | { type: "stashDrop"; index: number }
  | {
      type: "resolveConflict";
      path: string;
      resolution: "ours" | "theirs";
    }
  | { type: "abortOperation" }
  | { type: "continueOperation" };
