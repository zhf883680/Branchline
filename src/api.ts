import { invoke } from "@tauri-apps/api/core";
import type {
  CommitDetails,
  CommitSummary,
  DiffResult,
  GitAction,
  RepositorySnapshot,
} from "./types";

async function command<T>(name: string, args?: Record<string, unknown>) {
  if (import.meta.env.DEV && !("__TAURI_INTERNALS__" in window)) {
    const { demoInvoke } = await import("./lib/demo");
    return demoInvoke<T>(name, args);
  }
  return invoke<T>(name, args);
}

export function openRepository(path: string) {
  return command<RepositorySnapshot>("open_repo", { path });
}

export function cloneRepository(remote: string, parent: string, name?: string) {
  return command<RepositorySnapshot>("clone_repo", { remote, parent, name: name ?? null });
}

export function loadCommitLog(
  repoPath: string,
  reference: string | null,
  limit = 1500,
  skip = 0,
) {
  return command<CommitSummary[]>("load_commit_log", {
    repoPath,
    reference,
    limit,
    skip,
  });
}

export function loadCommitDetails(repoPath: string, hash: string) {
  return command<CommitDetails>("load_commit_details", { repoPath, hash });
}

export function loadCommitDiff(repoPath: string, hash: string, path?: string) {
  return command<DiffResult>("load_commit_diff", {
    repoPath,
    hash,
    path: path ?? null,
  });
}

export function loadWorktreeDiff(repoPath: string, path: string, staged: boolean) {
  return command<DiffResult>("load_worktree_diff", { repoPath, path, staged });
}

export function loadFileHistory(
  repoPath: string,
  path: string,
  reference: string | null,
  limit = 200,
) {
  return command<CommitSummary[]>("load_file_history", {
    repoPath,
    path,
    reference,
    limit,
  });
}

export function listRepositoryFiles(repoPath: string) {
  return command<string[]>("list_repo_files", { repoPath });
}

export function runGitAction(repoPath: string, action: GitAction) {
  return command<string>("run_git_action", { repoPath, action });
}

export function startupRepository() {
  return command<string | null>("startup_repository");
}
