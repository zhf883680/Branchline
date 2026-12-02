import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Clock3,
  CloudDownload,
  FileCode2,
  FolderGit2,
  GitBranch,
  GitFork,
  History,
  ListFilter,
  LoaderCircle,
  MoreHorizontal,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { getCurrentWindow } from "@tauri-apps/api/window";
import * as api from "./api";
import { BranchesPanel } from "./components/BranchesPanel";
import { ChangesPanel } from "./components/ChangesPanel";
import { ContextMenu, type ContextMenuItem } from "./components/ContextMenu";
import { DetailsPanel } from "./components/DetailsPanel";
import { IconButton } from "./components/IconButton";
import { LogView } from "./components/LogView";
import { Modal } from "./components/Modal";
import { SideBySideDiff } from "./components/SideBySideDiff";
import { layoutCommitGraph } from "./lib/graph";
import { shortHash } from "./lib/format";
import { loadViewCache, saveViewCache } from "./lib/view-cache";
import type {
  CommitDetails,
  CommitSummary,
  DiffResult,
  GitAction,
  RepositorySnapshot,
  StatusEntry,
} from "./types";

type DialogConfig = {
  title: string;
  description?: string;
  fields?: Array<{
    key: string;
    label: string;
    initialValue?: string;
    placeholder?: string;
    multiline?: boolean;
  }>;
  confirmText?: string;
  danger?: boolean;
  onConfirm: (values: Record<string, string>) => boolean | Promise<boolean>;
};

type ToastState = { message: string; type: "success" | "error" };

type DiffTab = {
  id: string;
  title: string;
  subtitle: string;
  diff: DiffResult | null;
  loading: boolean;
};

type PaneSide = "left" | "right";

type PaneLayout = {
  left: number;
  right: number;
};

const DEFAULT_PANE_LAYOUT: PaneLayout = { left: 286, right: 390 };
const PANE_MIN_WIDTH = { left: 236, right: 300 };
const PANE_MAX_WIDTH = { left: 430, right: 560 };
const CENTER_MIN_WIDTH = 360;
const PANE_RESIZER_WIDTH = 7;
const PANE_LAYOUT_STORAGE_KEY = "rebased-rust:pane-layout";

const OPERATION_LABELS: Record<string, string> = {
  merge: "合并",
  rebase: "变基",
  "cherry-pick": "拣选",
  revert: "回退",
  bisect: "二分查找",
};

export default function App() {
  const [snapshot, setSnapshot] = useState<RepositorySnapshot | null>(null);
  const [commits, setCommits] = useState<CommitSummary[]>([]);
  const [selectedHash, setSelectedHash] = useState<string | null>(null);
  const [details, setDetails] = useState<CommitDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [diffTabs, setDiffTabs] = useState<DiffTab[]>([]);
  const [activeCenterTab, setActiveCenterTab] = useState("history");
  const [busy, setBusy] = useState(false);
  const [initialLoading, setInitialLoading] = useState(false);
  const [leftTab, setLeftTab] = useState<"changes" | "branches">("branches");
  const [historyReference, setHistoryReference] = useState<string | null>(null);
  const [historyFile, setHistoryFile] = useState<string | null>(null);
  const [repositoryFiles, setRepositoryFiles] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [author, setAuthor] = useState("");
  const [dateFilter, setDateFilter] = useState<"all" | "week" | "month" | "year">("all");
  const [dialog, setDialog] = useState<DialogConfig | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    items: ContextMenuItem[];
  } | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [recents, setRecents] = useState<string[]>(loadRecents);
  const [cacheReadyRoot, setCacheReadyRoot] = useState<string | null>(null);
  const [paneLayout, setPaneLayout] = useState<PaneLayout>(loadPaneLayout);
  const [resizingPane, setResizingPane] = useState<PaneSide | null>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const paneDragRef = useRef<{
    side: PaneSide;
    startX: number;
    left: number;
    right: number;
    total: number;
  } | null>(null);

  const repoRoot = snapshot?.root ?? null;
  const layout = useMemo(() => layoutCommitGraph(commits), [commits]);
  const filteredCommits = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const normalizedAuthor = author.trim().toLocaleLowerCase();
    const cutoff = dateCutoff(dateFilter);
    return commits.filter((commit) => {
      if (
        normalizedQuery &&
        !commit.subject.toLocaleLowerCase().includes(normalizedQuery) &&
        !commit.hash.toLocaleLowerCase().startsWith(normalizedQuery)
      ) {
        return false;
      }
      if (
        normalizedAuthor &&
        !commit.authorName.toLocaleLowerCase().includes(normalizedAuthor) &&
        !commit.authorEmail.toLocaleLowerCase().includes(normalizedAuthor)
      ) {
        return false;
      }
      return !cutoff || new Date(commit.authoredAt).getTime() >= cutoff;
    });
  }, [author, commits, dateFilter, query]);
  const activeDiffTab = diffTabs.find((tab) => tab.id === activeCenterTab);

  useEffect(() => {
    localStorage.setItem(PANE_LAYOUT_STORAGE_KEY, JSON.stringify(paneLayout));
  }, [paneLayout]);

  useEffect(() => {
    if (!resizingPane) return;

    document.body.classList.add("pane-resizing");
    const handlePointerMove = (event: PointerEvent) => {
      const drag = paneDragRef.current;
      if (!drag) return;
      const delta = event.clientX - drag.startX;
      const maxWidthFromWorkspace =
        drag.total -
        (drag.side === "left" ? drag.right : drag.left) -
        CENTER_MIN_WIDTH -
        PANE_RESIZER_WIDTH * 2;

      setPaneLayout((current) => {
        if (drag.side === "left") {
          return {
            ...current,
            left: clampNumber(
              drag.left + delta,
              PANE_MIN_WIDTH.left,
              Math.min(PANE_MAX_WIDTH.left, maxWidthFromWorkspace),
            ),
          };
        }
        return {
          ...current,
          right: clampNumber(
            drag.right - delta,
            PANE_MIN_WIDTH.right,
            Math.min(PANE_MAX_WIDTH.right, maxWidthFromWorkspace),
          ),
        };
      });
    };

    const finishResize = () => {
      paneDragRef.current = null;
      setResizingPane(null);
      document.body.classList.remove("pane-resizing");
    };

    document.addEventListener("pointermove", handlePointerMove);
    document.addEventListener("pointerup", finishResize);
    document.addEventListener("pointercancel", finishResize);
    return () => {
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerup", finishResize);
      document.removeEventListener("pointercancel", finishResize);
      document.body.classList.remove("pane-resizing");
    };
  }, [resizingPane]);

  function beginPaneResize(side: PaneSide, event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    paneDragRef.current = {
      side,
      startX: event.clientX,
      left: paneLayout.left,
      right: paneLayout.right,
      total: workspaceRef.current?.getBoundingClientRect().width ?? window.innerWidth,
    };
    setResizingPane(side);
  }

  function nudgePane(side: PaneSide, direction: -1 | 1, event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const keyboardDelta = event.key === "ArrowLeft" ? -18 : 18;
    const total = workspaceRef.current?.getBoundingClientRect().width ?? window.innerWidth;
    setPaneLayout((current) => {
      if (side === "left") {
        const maxWidthFromWorkspace =
          total - current.right - CENTER_MIN_WIDTH - PANE_RESIZER_WIDTH * 2;
        return {
          ...current,
          left: clampNumber(
            current.left + keyboardDelta * direction,
            PANE_MIN_WIDTH.left,
            Math.min(PANE_MAX_WIDTH.left, maxWidthFromWorkspace),
          ),
        };
      }
      const maxWidthFromWorkspace =
        total - current.left - CENTER_MIN_WIDTH - PANE_RESIZER_WIDTH * 2;
      return {
        ...current,
        right: clampNumber(
          current.right - keyboardDelta * direction,
          PANE_MIN_WIDTH.right,
          Math.min(PANE_MAX_WIDTH.right, maxWidthFromWorkspace),
        ),
      };
    });
  }

  function startWindowDrag(event: React.MouseEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    if (!("__TAURI_INTERNALS__" in window)) return;
    event.preventDefault();
    void getCurrentWindow().startDragging();
  }

  const notify = useCallback((message: string, type: ToastState["type"] = "success") => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3400);
  }, []);

  const rememberRepo = useCallback((root: string) => {
    setRecents((current) => {
      const next = [root, ...current.filter((item) => item !== root)].slice(0, 8);
      localStorage.setItem("rebased-rust:recent", JSON.stringify(next));
      return next;
    });
  }, []);

  const refreshRepository = useCallback(
    async (
      root: string,
      reference: string | null,
      filePath: string | null = null,
    ) => {
      const historyPromise = filePath
        ? api.loadFileHistory(root, filePath, reference)
        : api.loadCommitLog(root, reference);
      const [nextSnapshot, nextCommits, files] = await Promise.all([
        api.openRepository(root),
        historyPromise,
        api.listRepositoryFiles(root),
      ]);
      setSnapshot(nextSnapshot);
      setCommits(nextCommits);
      setRepositoryFiles(files);
      setSelectedHash((current) =>
        current && nextCommits.some((commit) => commit.hash === current)
          ? current
          : nextCommits[0]?.hash ?? null,
      );
      return nextSnapshot;
    },
    [],
  );

  const adoptRepository = useCallback(
    async (nextSnapshot: RepositorySnapshot) => {
      const cached = loadViewCache(nextSnapshot.root);
      const knownReferences = new Set([
        ...nextSnapshot.branches.map((branch) => branch.name),
        ...nextSnapshot.tags.map((tag) => tag.name),
      ]);
      const initialReference =
        cached.historyReference === null ||
        (cached.historyReference && knownReferences.has(cached.historyReference))
          ? cached.historyReference ?? nextSnapshot.currentBranch
          : nextSnapshot.currentBranch;
      const initialHistoryFile = cached.historyFile ?? null;
      setSnapshot(nextSnapshot);
      rememberRepo(nextSnapshot.root);
      setQuery(cached.query ?? "");
      setAuthor(cached.author ?? "");
      setDateFilter(cached.dateFilter ?? "all");
      setHistoryReference(initialReference);
      setHistoryFile(initialHistoryFile);
      const [nextCommits, files] = await Promise.all([
        initialHistoryFile
          ? api.loadFileHistory(
              nextSnapshot.root,
              initialHistoryFile,
              initialReference,
            )
          : api.loadCommitLog(nextSnapshot.root, initialReference),
        api.listRepositoryFiles(nextSnapshot.root),
      ]);
      setCommits(nextCommits);
      setRepositoryFiles(files);
      setSelectedHash(
        cached.selectedHash &&
          nextCommits.some((commit) => commit.hash === cached.selectedHash)
          ? cached.selectedHash
          : nextCommits[0]?.hash ?? null,
      );
      setSelectedFile(cached.selectedFile ?? null);
      setDiffTabs([]);
      setActiveCenterTab("history");
      setCacheReadyRoot(nextSnapshot.root);
    },
    [rememberRepo],
  );

  const openPath = useCallback(
    async (path: string) => {
      setInitialLoading(true);
      try {
        const nextSnapshot = await api.openRepository(path);
        await adoptRepository(nextSnapshot);
      } catch (error) {
        notify(errorMessage(error), "error");
      } finally {
        setInitialLoading(false);
      }
    },
    [adoptRepository, notify],
  );

  useEffect(() => {
    let active = true;
    api
      .startupRepository()
      .then((path) => {
        if (active && path) return openPath(path);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!repoRoot || !selectedHash) {
      setDetails(null);
      return;
    }
    let active = true;
    setDetailsLoading(true);
    api
      .loadCommitDetails(repoRoot, selectedHash)
      .then((nextDetails) => active && setDetails(nextDetails))
      .catch((error) => active && notify(errorMessage(error), "error"))
      .finally(() => active && setDetailsLoading(false));
    return () => {
      active = false;
    };
  }, [notify, repoRoot, selectedHash]);

  useEffect(() => {
    if (!repoRoot) return;
    let lastRefresh = 0;
    const refresh = () => {
      const now = Date.now();
      if (now - lastRefresh < 1500 || busy) return;
      lastRefresh = now;
      refreshRepository(repoRoot, historyReference, historyFile).catch(
        () => undefined,
      );
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [busy, historyFile, historyReference, refreshRepository, repoRoot]);

  useEffect(() => {
    if (!repoRoot || cacheReadyRoot !== repoRoot) return;
    saveViewCache(repoRoot, {
      query,
      author,
      dateFilter,
      selectedHash,
      selectedFile,
      historyFile,
      historyReference,
    });
  }, [
    author,
    cacheReadyRoot,
    dateFilter,
    historyFile,
    historyReference,
    query,
    repoRoot,
    selectedFile,
    selectedHash,
  ]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "o") {
        event.preventDefault();
        void pickRepository();
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "r") {
        event.preventDefault();
        if (repoRoot) void refresh();
      } else if (event.key === "Escape") {
        setContextMenu(null);
        setDialog(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  async function pickRepository() {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "选择 Git 仓库",
    });
    if (typeof selected === "string") await openPath(selected);
  }

  function openRepositoryMenu(event: React.MouseEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const items: ContextMenuItem[] = recents.map((path) => ({
      label: `${path === repoRoot ? "✓ " : ""}${basename(path)}`,
      disabled: path === repoRoot,
      onSelect: () => void openPath(path),
    }));
    items.push(
      { label: "打开其他仓库…", onSelect: () => void pickRepository() },
      { label: "克隆仓库…", onSelect: () => void cloneRepository() },
    );
    setContextMenu({
      x: rect.left,
      y: rect.bottom + 5,
      items,
    });
  }

  async function cloneRepository() {
    const parent = await open({
      directory: true,
      multiple: false,
      title: "选择克隆到哪个目录",
    });
    if (typeof parent !== "string") return;
    setDialog({
      title: "克隆仓库",
      description: `克隆到 ${parent}`,
      fields: [
        {
          key: "remote",
          label: "仓库地址",
          placeholder: "git@github.com:owner/repository.git",
        },
        { key: "name", label: "目录名（可选）", placeholder: "repository" },
      ],
      confirmText: "克隆",
      onConfirm: async (values) => {
        if (!values.remote.trim()) {
          notify("请输入仓库地址", "error");
          return false;
        }
        setInitialLoading(true);
        try {
          const nextSnapshot = await api.cloneRepository(
            values.remote.trim(),
            parent,
            values.name.trim() || undefined,
          );
          await adoptRepository(nextSnapshot);
          return true;
        } catch (error) {
          notify(errorMessage(error), "error");
          return false;
        } finally {
          setInitialLoading(false);
        }
      },
    });
  }

  async function promptCreateWorktree(branchName: string) {
    const parent = await open({
      directory: true,
      multiple: false,
      title: `选择 ${branchName} 的 Worktree 父目录`,
    });
    if (typeof parent !== "string") return;
    setDialog({
      title: "创建 Worktree",
      description: `将从 ${branchName} 创建 Worktree。若该分支已在当前工作区检出，请填写新分支名。`,
      fields: [
        {
          key: "name",
          label: "目录名",
          initialValue: sanitizeDirectoryName(branchName),
        },
        {
          key: "newBranch",
          label: "新分支名（可选）",
          placeholder: "留空则直接检出所选分支",
        },
      ],
      confirmText: "创建",
      onConfirm: async (values) => {
        const name = values.name.trim();
        if (!name || name.includes("/") || name.includes("\\")) {
          notify("目录名不能为空，也不能包含路径分隔符", "error");
          return false;
        }
        const separator = parent.includes("\\") ? "\\" : "/";
        const target = `${parent.replace(/[\\/]+$/, "")}${separator}${name}`;
        const created = await perform({
          type: "createWorktree",
          path: target,
          branch: branchName,
          newBranch: values.newBranch.trim() || null,
        });
        if (created) rememberRepo(target);
        return created;
      },
    });
  }

  async function refresh() {
    if (!repoRoot) return;
    setBusy(true);
    try {
      await refreshRepository(repoRoot, historyReference, historyFile);
      notify("仓库已刷新");
    } catch (error) {
      notify(errorMessage(error), "error");
    } finally {
      setBusy(false);
    }
  }

  async function loadHistory(
    reference: string | null,
    root = repoRoot,
    filePath: string | null = null,
  ): Promise<void> {
    if (!root) return;
    const nextCommits = filePath
      ? await api.loadFileHistory(root, filePath, reference)
      : await api.loadCommitLog(root, reference);
    setHistoryReference(reference);
    setHistoryFile(filePath);
    setCommits(nextCommits);
    setSelectedHash(nextCommits[0]?.hash ?? null);
    setSelectedFile(null);
  }

  async function selectHistory(reference: string) {
    if (!repoRoot || reference === historyReference) return;
    setBusy(true);
    try {
      await loadHistory(reference, repoRoot);
    } catch (error) {
      notify(errorMessage(error), "error");
    } finally {
      setBusy(false);
    }
  }

  async function showAllHistory() {
    if (!repoRoot) return;
    setBusy(true);
    try {
      await loadHistory(null, repoRoot);
    } catch (error) {
      notify(errorMessage(error), "error");
    } finally {
      setBusy(false);
    }
  }

  async function selectHistoryFile(path: string | null) {
    if (!repoRoot) return;
    setBusy(true);
    try {
      await loadHistory(historyReference, repoRoot, path);
    } catch (error) {
      notify(errorMessage(error), "error");
    } finally {
      setBusy(false);
    }
  }

  async function checkoutBranch(reference: string) {
    if (!repoRoot) return;
    const changed = await perform({ type: "checkout", reference });
    if (!changed) return;
    const nextSnapshot = await api.openRepository(repoRoot);
    setSnapshot(nextSnapshot);
    await loadHistory(nextSnapshot.currentBranch, repoRoot);
  }

  async function perform(action: GitAction, success?: string): Promise<boolean> {
    if (!repoRoot) return false;
    setBusy(true);
    try {
      const message = await api.runGitAction(repoRoot, action);
      await refreshRepository(repoRoot, historyReference, historyFile);
      notify(success ?? message);
      return true;
    } catch (error) {
      notify(errorMessage(error), "error");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function commit(message: string, amend: boolean, pushAfter: boolean) {
    if (!repoRoot) return;
    setBusy(true);
    try {
      await api.runGitAction(repoRoot, { type: "commit", message, amend });
      if (pushAfter) {
        try {
          await pushCurrentBranchAction();
          notify("提交并推送成功");
        } catch (pushError) {
          await refreshRepository(repoRoot, historyReference, historyFile);
          notify(`提交成功，但推送失败：${errorMessage(pushError)}`, "error");
          return;
        }
      } else {
        notify(amend ? "提交已修补" : "提交成功");
      }
      await refreshRepository(repoRoot, historyReference, historyFile);
    } catch (error) {
      notify(errorMessage(error), "error");
    } finally {
      setBusy(false);
    }
  }

  async function pushCurrentBranchAction() {
    if (!repoRoot) return;
    const current = snapshot?.branches.find(
      (branch) => !branch.remote && branch.current,
    );
    const preferredRemote =
      snapshot?.remotes.find((remote) => remote.name === "origin")?.name ??
      snapshot?.remotes[0]?.name ??
      null;
    const needsUpstream = Boolean(current && !current.upstream && preferredRemote);
    await api.runGitAction(repoRoot, {
      type: "push",
      remote: needsUpstream ? preferredRemote : null,
      branch: needsUpstream ? current?.name ?? null : null,
      setUpstream: needsUpstream,
      forceWithLease: false,
    });
  }

  async function pushCurrent() {
    setBusy(true);
    try {
      await pushCurrentBranchAction();
      await refreshRepository(snapshot!.root, historyReference, historyFile);
      notify("推送完成");
    } catch (error) {
      notify(errorMessage(error), "error");
    } finally {
      setBusy(false);
    }
  }

  function requestDiscard(paths: string[]) {
    setDialog({
      title: "丢弃文件修改",
      description: `将永久丢弃 ${paths.length} 个文件在本地的修改。此操作通常无法恢复。`,
      confirmText: "确认丢弃",
      danger: true,
      onConfirm: async () => perform({ type: "discard", paths }),
    });
  }

  function promptCreateBranch() {
    setDialog({
      title: "新建分支",
      fields: [{ key: "name", label: "分支名称", placeholder: "feature/my-change" }],
      confirmText: "创建并检出",
      onConfirm: async (values) => {
        const name = values.name.trim();
        if (!name) return false;
        const created = await perform({
          type: "createBranch",
          name,
          checkout: true,
        });
        if (created) await loadHistory(name);
        return created;
      },
    });
  }

  function promptCreateTag() {
    setDialog({
      title: "新建标签",
      fields: [
        { key: "name", label: "标签名称", placeholder: "v1.0.0" },
        { key: "message", label: "说明（可选）", placeholder: "版本说明" },
      ],
      confirmText: "创建",
      onConfirm: async (values) =>
        values.name.trim()
          ? perform({
              type: "createTag",
              name: values.name.trim(),
              message: values.message.trim() || null,
            })
          : false,
    });
  }

  function promptStash() {
    if (snapshot?.status.length === 0) {
      notify("当前没有可储藏的修改", "error");
      return;
    }
    setDialog({
      title: "储藏修改",
      fields: [{ key: "message", label: "储藏说明（可选）" }],
      confirmText: "储藏",
      onConfirm: async (values) =>
        perform({ type: "stashSave", message: values.message.trim() || null }),
    });
  }

  function handleBranchReference(reference: string) {
    if (reference.startsWith("merge:")) {
      const target = reference.slice(6);
      confirmAction(
        "合并分支",
        `确定将 ${target} 合并到当前分支吗？`,
        () => perform({ type: "merge", reference: target }),
      );
    } else if (reference.startsWith("rebase:")) {
      const target = reference.slice(7);
      confirmAction(
        "变基",
        `确定将当前分支变基到 ${target} 吗？`,
        () => perform({ type: "rebase", reference: target }),
      );
    } else if (reference.startsWith("rename:")) {
      const oldName = reference.slice(7);
      setDialog({
        title: "重命名分支",
        fields: [
          { key: "name", label: "新分支名称", initialValue: oldName },
        ],
        confirmText: "重命名",
        onConfirm: async (values) =>
          values.name.trim() && values.name.trim() !== oldName
            ? perform({
                type: "renameBranch",
                oldName,
                newName: values.name.trim(),
              })
            : false,
      });
    } else if (reference.startsWith("delete:")) {
      const target = reference.slice(7);
      confirmAction(
        "删除分支",
        `确定删除分支 ${target} 吗？尚未合并的提交会保留在对象库中，但分支引用会被移除。`,
        () => perform({ type: "deleteBranch", name: target, force: true }),
        true,
      );
    } else if (reference.startsWith("deleteRemote:")) {
      const remoteReference = reference.slice(13);
      const separator = remoteReference.indexOf("/");
      const remote = remoteReference.slice(0, separator);
      const branch = remoteReference.slice(separator + 1);
      confirmAction(
        "删除远端分支",
        `确定从 ${remote} 删除分支 ${branch} 吗？该操作会同时影响其他协作者。`,
        () =>
          perform({
            type: "deleteRemoteBranch",
            remote,
            branch,
          }),
        true,
      );
    } else if (reference.startsWith("deleteTag:")) {
      const target = reference.slice(10);
      confirmAction(
        "删除标签",
        `确定删除标签 ${target} 吗？`,
        () => perform({ type: "deleteTag", name: target }),
        true,
      );
    } else if (reference.startsWith("stash:")) {
      const index = Number(reference.slice(6));
      void perform({ type: "stashPop", index });
    } else if (reference.startsWith("dropStash:")) {
      const index = Number(reference.slice(10));
      confirmAction(
        "删除储藏",
        "确定永久删除此储藏吗？",
        () => perform({ type: "stashDrop", index }),
        true,
      );
    } else {
      void checkoutBranch(reference);
    }
  }

  function confirmAction(
    title: string,
    description: string,
    action: () => Promise<boolean>,
    danger = false,
  ) {
    setDialog({
      title,
      description,
      confirmText: danger ? "确认删除" : "确认",
      danger,
      onConfirm: action,
    });
  }

  function showCommitMenu(event: React.MouseEvent, commit: CommitSummary) {
    event.preventDefault();
    setContextMenu({
      x: event.clientX,
      y: event.clientY,
      items: [
        {
          label: "拣选此提交",
          onSelect: () =>
            confirmAction(
              "拣选提交",
              `确定将 ${shortHash(commit.hash)}“${commit.subject}”拣选到当前分支吗？`,
              () => perform({ type: "cherryPick", revision: commit.hash }),
            ),
        },
        {
          label: "回退此提交",
          onSelect: () =>
            confirmAction(
              "回退提交",
              `将创建一个新提交来撤销 ${shortHash(commit.hash)}。`,
              () => perform({ type: "revert", revision: commit.hash }),
            ),
        },
        {
          label: "软重置到此提交",
          onSelect: () =>
            confirmAction(
              "软重置",
              "移动当前分支，但保留已暂存和未暂存修改。",
              () => perform({ type: "reset", revision: commit.hash, mode: "soft" }),
            ),
        },
        {
          label: "混合重置到此提交",
          onSelect: () =>
            confirmAction(
              "混合重置",
              "移动当前分支，提交中的文件变更会回到工作区。",
              () => perform({ type: "reset", revision: commit.hash, mode: "mixed" }),
            ),
        },
        {
          label: "硬重置到此提交",
          danger: true,
          onSelect: () =>
            confirmAction(
              "硬重置",
              "移动当前分支并丢弃工作区全部修改。此操作通常无法恢复。",
              () => perform({ type: "reset", revision: commit.hash, mode: "hard" }),
              true,
            ),
        },
        {
          label: "复制完整哈希",
          onSelect: () => copyText(commit.hash),
        },
      ],
    });
  }

  function updateDiffTab(id: string, patch: Partial<DiffTab>) {
    setDiffTabs((current) =>
      current.map((tab) => (tab.id === id ? { ...tab, ...patch } : tab)),
    );
  }

  async function openDiffTab(
    tab: Omit<DiffTab, "diff" | "loading">,
    filePath: string,
    load: () => Promise<DiffResult>,
  ) {
    setSelectedFile(filePath);
    setActiveCenterTab(tab.id);
    setDiffTabs((current) =>
      current.some((item) => item.id === tab.id)
        ? current
        : [...current, { ...tab, diff: null, loading: true }],
    );
    try {
      const nextDiff = await load();
      updateDiffTab(tab.id, { diff: nextDiff, loading: false });
    } catch (error) {
      updateDiffTab(tab.id, { loading: false });
      notify(errorMessage(error), "error");
    }
  }

  async function openCommitFileDiff(path: string) {
    if (!repoRoot || !selectedHash) return;
    await openDiffTab(
      {
        id: `commit:${selectedHash}:${path}`,
        title: path.split("/").at(-1) ?? path,
        subtitle: `${shortHash(selectedHash)} · ${path}`,
      },
      path,
      () => api.loadCommitDiff(repoRoot, selectedHash, path),
    );
  }

  async function openWorkingChangeDiff(entry: StatusEntry, staged: boolean) {
    if (!repoRoot) return;
    await openDiffTab(
      {
        id: `worktree:${staged}:${entry.path}`,
        title: entry.path.split("/").at(-1) ?? entry.path,
        subtitle: `${staged ? "已暂存" : "未暂存"} · ${entry.path}`,
      },
      entry.path,
      () => api.loadWorktreeDiff(repoRoot, entry.path, staged),
    );
  }

  function closeDiffTab(id: string) {
    setDiffTabs((current) => current.filter((tab) => tab.id !== id));
    setActiveCenterTab("history");
  }

  async function copyText(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      notify("已复制到剪贴板");
    } catch {
      notify("复制失败", "error");
    }
  }

  function openBranchMenu(event: React.MouseEvent) {
    if (!snapshot) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setContextMenu({
      x: rect.left,
      y: rect.bottom + 5,
      items: snapshot.branches
        .filter((branch) => !branch.remote)
        .map((branch) => ({
          label: `${branch.current ? "✓ " : ""}${branch.name}`,
          disabled: branch.current,
          onSelect: () => handleBranchReference(branch.name),
        })),
    });
  }

  if (!snapshot) {
    return (
      <div className="app-shell welcome-shell">
        <div className="welcome-drag-region" data-tauri-drag-region />
        <div className="welcome">
          <div className="welcome-logo">
            <GitFork size={44} strokeWidth={1.8} />
          </div>
          <h1>Branch<span>line</span></h1>
          <p>轻量、专注 Git 工作流的桌面客户端</p>
          <div className="welcome-actions">
            <button type="button" className="button primary large" onClick={pickRepository}>
              <FolderGit2 size={18} />
              打开仓库
            </button>
            <button type="button" className="button secondary large" onClick={cloneRepository}>
              <CloudDownload size={18} />
              克隆仓库
            </button>
          </div>
          {initialLoading && (
            <div className="welcome-loading">
              <LoaderCircle className="spin" size={18} />
              正在读取仓库…
            </div>
          )}
          {recents.length > 0 && (
            <div className="recent-repositories">
              <div className="recent-title">
                <History size={15} />
                最近打开
              </div>
              {recents.map((path) => (
                <button type="button" key={path} onClick={() => openPath(path)}>
                  <GitBranch size={15} />
                  <span>
                    <strong>{basename(path)}</strong>
                    <small>{path}</small>
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className="welcome-footer">
            <Sparkles size={14} />
            Rust 后端 · 系统 Git · 中文界面
          </div>
        </div>
        <Toast toast={toast} />
        {dialog && <DialogHost dialog={dialog} onClose={() => setDialog(null)} />}
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="titlebar" data-tauri-drag-region>
        <div
          className="window-drag-region"
          onMouseDown={startWindowDrag}
        />
        <div className="titlebar-workspace">
          <button type="button" className="repo-switcher" onClick={openRepositoryMenu}>
            <FolderGit2 size={15} />
            <span>{snapshot.name}</span>
            <ChevronDown size={13} />
          </button>
          <button type="button" className="branch-switcher" onClick={openBranchMenu}>
            <GitBranch size={15} />
            <span>{snapshot.currentBranch ?? `游离 HEAD ${shortHash(snapshot.head ?? "")}`}</span>
            <ChevronDown size={13} />
          </button>
        </div>
        <div className="titlebar-spacer" />
        <div className="top-actions">
          <IconButton label="抓取远端" onClick={() => perform({ type: "fetch", remote: null })} disabled={busy}>
            <CloudDownload size={16} />
          </IconButton>
          <IconButton label="拉取" onClick={() => perform({ type: "pull", remote: null, rebase: false })} disabled={busy}>
            <ArrowDown size={16} />
          </IconButton>
          <IconButton label="推送" onClick={pushCurrent} disabled={busy}>
            <ArrowUp size={16} />
          </IconButton>
          <span className="top-divider" />
          <IconButton label="刷新" onClick={refresh} disabled={busy}>
            <RefreshCw size={16} className={busy ? "spin" : ""} />
          </IconButton>
        </div>
      </header>

      {snapshot.operation && (
        <div className="operation-banner">
          <span>
            <LoaderCircle size={14} />
            正在进行{OPERATION_LABELS[snapshot.operation] ?? snapshot.operation}，请处理冲突或选择操作。
          </span>
          <div>
            <button type="button" className="button secondary small" onClick={() => perform({ type: "abortOperation" })}>
              中止
            </button>
            <button type="button" className="button primary small" onClick={() => perform({ type: "continueOperation" })}>
              继续
            </button>
          </div>
        </div>
      )}

      <div className="workspace" ref={workspaceRef}>
        <aside className="left-pane" style={{ width: paneLayout.left }}>
          <div className="pane-tabs">
            <button
              type="button"
              className={leftTab === "changes" ? "active" : ""}
              onClick={() => setLeftTab("changes")}
            >
              更改
              {snapshot.status.length > 0 && <span>{snapshot.status.length}</span>}
            </button>
            <button
              type="button"
              className={leftTab === "branches" ? "active" : ""}
              onClick={() => setLeftTab("branches")}
            >
              分支
            </button>
          </div>
          {leftTab === "changes" ? (
            <ChangesPanel
              status={snapshot.status}
              busy={busy}
              onSelect={(entry) => setSelectedFile(entry.path)}
              onOpenDiff={openWorkingChangeDiff}
              onAction={(type, paths) => {
                if (type === "discard") requestDiscard(paths);
                else void perform({ type, paths });
              }}
              onResolve={(path, resolution) =>
                perform({ type: "resolveConflict", path, resolution })
              }
              onCommit={commit}
              onContextMenu={(x, y, items) => setContextMenu({ x, y, items })}
            />
          ) : (
            <BranchesPanel
              snapshot={snapshot}
              historyReference={historyReference}
              onSelectHistory={selectHistory}
              onCheckout={handleBranchReference}
              onCopyBranch={copyText}
              onCreateWorktree={promptCreateWorktree}
              onCreateBranch={promptCreateBranch}
              onCreateTag={promptCreateTag}
              onStash={promptStash}
              onContextMenu={(x, y, items) => setContextMenu({ x, y, items })}
            />
          )}
        </aside>

        <div
          role="separator"
          aria-label="调整左侧栏宽度"
          aria-orientation="vertical"
          aria-valuemin={PANE_MIN_WIDTH.left}
          aria-valuemax={PANE_MAX_WIDTH.left}
          aria-valuenow={Math.round(paneLayout.left)}
          tabIndex={0}
          className={`pane-resizer ${resizingPane === "left" ? "active" : ""}`}
          onPointerDown={(event) => beginPaneResize("left", event)}
          onKeyDown={(event) => nudgePane("left", 1, event)}
        >
          <span />
        </div>

        <main className="center-pane">
          <div className="workspace-tabs">
            <button
              type="button"
              className={!activeDiffTab ? "active" : ""}
              onClick={() => setActiveCenterTab("history")}
            >
              <History size={14} />
              提交历史
            </button>
            {diffTabs.map((tab) => (
              <button
                type="button"
                key={tab.id}
                className={activeCenterTab === tab.id ? "active" : ""}
                title={tab.subtitle}
                onClick={() => setActiveCenterTab(tab.id)}
              >
                <FileCode2 size={14} />
                <span>{tab.title}</span>
                <span
                  role="button"
                  tabIndex={0}
                  className="tab-close"
                  aria-label="关闭差异标签"
                  onClick={(event) => {
                    event.stopPropagation();
                    closeDiffTab(tab.id);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.stopPropagation();
                      closeDiffTab(tab.id);
                    }
                  }}
                >
                  <X size={12} />
                </span>
              </button>
            ))}
          </div>
          {activeDiffTab ? (
            <SideBySideDiff
              title={activeDiffTab.title}
              subtitle={activeDiffTab.subtitle}
              diff={activeDiffTab.diff}
              loading={activeDiffTab.loading}
            />
          ) : (
            <>
              <div className="log-heading">
                <div>
                  <History size={17} />
                  <strong>提交历史</strong>
                  <span className="head-chip" title="当前提交历史范围">
                    {historyReference ?? "全部分支"}
                  </span>
                  {historyReference && (
                    <IconButton label="查看全部分支历史" onClick={showAllHistory} disabled={busy}>
                      <X size={13} />
                    </IconButton>
                  )}
                </div>
                <div className="log-heading-actions">
                  {(snapshot.ahead > 0 || snapshot.behind > 0) && (
                    <span className="tracking-summary">
                      {snapshot.ahead > 0 && `↑ ${snapshot.ahead}`}
                      {snapshot.behind > 0 && `↓ ${snapshot.behind}`}
                    </span>
                  )}
                  <IconButton label="筛选" active={Boolean(query || author || dateFilter !== "all")} onClick={() => document.querySelector<HTMLInputElement>(".log-search input")?.focus()}>
                    <ListFilter size={16} />
                  </IconButton>
                  <IconButton label="更多操作" onClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    setContextMenu({
                      x: rect.right - 200,
                      y: rect.bottom + 5,
                      items: [
                        { label: "新建分支", onSelect: promptCreateBranch },
                        { label: "新建标签", onSelect: promptCreateTag },
                        { label: "储藏修改", onSelect: promptStash },
                        { label: "克隆其他仓库…", onSelect: cloneRepository },
                      ],
                    });
                  }}>
                    <MoreHorizontal size={17} />
                  </IconButton>
                </div>
              </div>
              <LogView
                commits={filteredCommits}
                layout={layout}
                selectedHash={selectedHash}
                query={query}
                author={author}
                dateFilter={dateFilter}
                repositoryFiles={repositoryFiles}
                historyFile={historyFile}
                onQueryChange={setQuery}
                onAuthorChange={setAuthor}
                onDateFilterChange={setDateFilter}
                onSelectHistoryFile={selectHistoryFile}
                onSelect={setSelectedHash}
                onCommitMenu={showCommitMenu}
              />
            </>
          )}
        </main>

        <div
          role="separator"
          aria-label="调整右侧栏宽度"
          aria-orientation="vertical"
          aria-valuemin={PANE_MIN_WIDTH.right}
          aria-valuemax={PANE_MAX_WIDTH.right}
          aria-valuenow={Math.round(paneLayout.right)}
          tabIndex={0}
          className={`pane-resizer ${resizingPane === "right" ? "active" : ""}`}
          onPointerDown={(event) => beginPaneResize("right", event)}
          onKeyDown={(event) => nudgePane("right", 1, event)}
        >
          <span />
        </div>

        <aside className="right-pane" style={{ width: paneLayout.right }}>
          <div className="right-pane-title">
            <div>
              <Clock3 size={16} />
              <strong>提交详情</strong>
            </div>
            {detailsLoading && <LoaderCircle className="spin" size={15} />}
          </div>
          <DetailsPanel
            details={details}
            selectedFile={selectedFile}
            onSelectFile={setSelectedFile}
            onOpenFile={openCommitFileDiff}
            onCopyHash={copyText}
            onSelectBranchHistory={selectHistory}
          />
        </aside>
      </div>

      <footer className="statusbar">
        <span><GitBranch size={13} />{snapshot.currentBranch ?? "游离 HEAD"}</span>
        <span>{snapshot.status.length} 个待处理更改</span>
        {snapshot.ahead > 0 && <span><ArrowUp size={12} />领先 {snapshot.ahead}</span>}
        {snapshot.behind > 0 && <span><ArrowDown size={12} />落后 {snapshot.behind}</span>}
        <span className="statusbar-path">{snapshot.root}</span>
      </footer>

      {contextMenu && (
        <ContextMenu
          {...contextMenu}
          onClose={() => setContextMenu(null)}
        />
      )}
      {dialog && <DialogHost dialog={dialog} onClose={() => setDialog(null)} />}
      <Toast toast={toast} />
    </div>
  );
}

function DialogHost({ dialog, onClose }: { dialog: DialogConfig; onClose: () => void }) {
  return (
    <Modal
      title={dialog.title}
      description={dialog.description}
      fields={dialog.fields}
      confirmText={dialog.confirmText}
      danger={dialog.danger}
      onClose={onClose}
      onConfirm={async (values) => {
        const shouldClose = await dialog.onConfirm(values);
        if (shouldClose) onClose();
      }}
    />
  );
}

function Toast({ toast }: { toast: ToastState | null }) {
  if (!toast) return null;
  return <div className={`toast ${toast.type}`}>{toast.message}</div>;
}

function loadRecents(): string[] {
  try {
    const stored = JSON.parse(localStorage.getItem("rebased-rust:recent") ?? "[]");
    return Array.isArray(stored) ? stored.filter((item) => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function loadPaneLayout(): PaneLayout {
  try {
    const stored = JSON.parse(
      localStorage.getItem(PANE_LAYOUT_STORAGE_KEY) ?? "null",
    ) as Partial<PaneLayout> | null;
    return {
      left: clampNumber(
        stored?.left ?? DEFAULT_PANE_LAYOUT.left,
        PANE_MIN_WIDTH.left,
        PANE_MAX_WIDTH.left,
      ),
      right: clampNumber(
        stored?.right ?? DEFAULT_PANE_LAYOUT.right,
        PANE_MIN_WIDTH.right,
        PANE_MAX_WIDTH.right,
      ),
    };
  } catch {
    return DEFAULT_PANE_LAYOUT;
  }
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function basename(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;
}

function sanitizeDirectoryName(branch: string): string {
  return branch
    .split("/")
    .filter(Boolean)
    .join("-")
    .replace(/[^\p{L}\p{N}._-]+/gu, "-")
    .replace(/^-+|-+$/g, "") || "worktree";
}

function errorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  return "操作失败，请检查仓库状态";
}

function dateCutoff(filter: "all" | "week" | "month" | "year"): number | null {
  if (filter === "all") return null;
  const days = filter === "week" ? 7 : filter === "month" ? 30 : 365;
  return Date.now() - days * 24 * 60 * 60 * 1000;
}
