import {
  Archive,
  ChevronDown,
  ChevronRight,
  Cloud,
  Folder,
  FolderOpen,
  GitBranch,
  Plus,
  Tag,
} from "lucide-react";
import {
  Fragment,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { BranchInfo, RepositorySnapshot } from "../types";
import type { ContextMenuItem } from "./ContextMenu";
import { IconButton } from "./IconButton";
import { formatRelativeTime } from "../lib/format";
import { buildRefTree, type RefTreeNode } from "../lib/ref-tree";

type Props = {
  snapshot: RepositorySnapshot;
  historyReference: string | null;
  onSelectHistory: (reference: string) => void;
  onCheckout: (reference: string) => void;
  onCopyBranch: (name: string) => void;
  onCreateWorktree: (reference: string) => void;
  onCreateBranch: () => void;
  onCreateTag: () => void;
  onStash: () => void;
  onContextMenu: (x: number, y: number, items: ContextMenuItem[]) => void;
};

export function BranchesPanel({
  snapshot,
  historyReference,
  onSelectHistory,
  onCheckout,
  onCopyBranch,
  onCreateWorktree,
  onCreateBranch,
  onCreateTag,
  onStash,
  onContextMenu,
}: Props) {
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [focusedReference, setFocusedReference] = useState<string | null>(
    historyReference,
  );
  const normalized = query.trim().toLocaleLowerCase();
  const local = useMemo(
    () =>
      snapshot.branches.filter(
        (branch) =>
          !branch.remote &&
          branch.name.toLocaleLowerCase().includes(normalized),
      ),
    [normalized, snapshot.branches],
  );
  const remote = useMemo(
    () =>
      snapshot.branches.filter(
        (branch) =>
          branch.remote &&
          branch.name.toLocaleLowerCase().includes(normalized),
      ),
    [normalized, snapshot.branches],
  );
  const localTree = useMemo(() => buildRefTree(local), [local]);
  const remoteTree = useMemo(() => buildRefTree(remote), [remote]);
  const tags = snapshot.tags.filter((tag) =>
    tag.name.toLocaleLowerCase().includes(normalized),
  );
  const stashes = useMemo(
    () =>
      snapshot.stashes.filter((stash) =>
        stash.message.toLocaleLowerCase().includes(normalized),
      ),
    [normalized, snapshot.stashes],
  );

  useEffect(() => {
    setFocusedReference(historyReference);
  }, [historyReference]);

  function toggle(section: string) {
    setCollapsed((current) => ({ ...current, [section]: !current[section] }));
  }

  function branchMenu(name: string, isCurrent: boolean, isRemote: boolean) {
    const items: ContextMenuItem[] = [
      {
        label: "查看此分支历史",
        onSelect: () => onSelectHistory(name),
      },
      {
        label: "创建 Worktree…",
        onSelect: () => onCreateWorktree(name),
      },
    ];
    if (!isCurrent) {
      items.push({
        label: isRemote ? "检出并建立本地分支" : "检出分支",
        onSelect: () => onCheckout(name),
      });
      items.push(
        {
          label: "合并到当前分支",
          onSelect: () => onCheckout(`merge:${name}`),
        },
        {
          label: "将当前分支变基到此分支",
          onSelect: () => onCheckout(`rebase:${name}`),
        },
      );
    }
    if (!isRemote) {
      items.push({
        label: "重命名分支",
        onSelect: () => onCheckout(`rename:${name}`),
      });
      if (!isCurrent) {
        items.push({
          label: "删除分支",
          danger: true,
          onSelect: () => onCheckout(`delete:${name}`),
        });
      }
    } else {
      items.push({
        label: "删除远端分支",
        danger: true,
        onSelect: () => onCheckout(`deleteRemote:${name}`),
      });
    }
    items.push({
      label: "复制分支名",
      onSelect: () => onCopyBranch(name),
    });
    return items;
  }

  function renderBranchNodes(
    nodes: RefTreeNode<BranchInfo>[],
    depth: number,
    remoteBranches: boolean,
  ): ReactNode {
    return nodes.map((node) => {
      if (node.type === "folder") {
        const isCollapsed = Boolean(collapsed[`tree:${node.path}`]);
        return (
          <Fragment key={node.path}>
            <button
              type="button"
              className="ref-folder-row"
              style={{ paddingLeft: 20 + depth * 16 }}
              onClick={() =>
                setCollapsed((current) => ({
                  ...current,
                  [`tree:${node.path}`]: !isCollapsed,
                }))
              }
              title={node.path}
            >
              {isCollapsed ? (
                <ChevronRight size={13} />
              ) : (
                <ChevronDown size={13} />
              )}
              {isCollapsed ? <Folder size={14} /> : <FolderOpen size={14} />}
              <span>{node.name}</span>
              <small>{countLeaves(node)}</small>
            </button>
            {!isCollapsed &&
              renderBranchNodes(node.children, depth + 1, remoteBranches)}
          </Fragment>
        );
      }

      const branch = node.data;
      const isHistoryScope = historyReference === branch.name;
      const isFocused = focusedReference === branch.name;
      return (
        <div
          key={branch.fullName}
          className={[
            "branch-row",
            remoteBranches ? "remote" : "",
            branch.current ? "current" : "",
            isFocused ? "focused" : "",
            isHistoryScope ? "history-scope" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          style={{ paddingLeft: 20 + depth * 16 }}
          role="button"
          tabIndex={0}
          title={`${branch.name}\n单击选中，双击查看历史；右键进行 Git 操作`}
          onClick={() => setFocusedReference(branch.name)}
          onDoubleClick={() => {
            setFocusedReference(branch.name);
            onSelectHistory(branch.name);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              setFocusedReference(branch.name);
              onSelectHistory(branch.name);
            }
          }}
          onContextMenu={(event) => {
            event.preventDefault();
            setFocusedReference(branch.name);
            onContextMenu(
              event.clientX,
              event.clientY,
              branchMenu(branch.name, branch.current, remoteBranches),
            );
          }}
        >
          <span className="tree-chevron-spacer" aria-hidden="true" />
          {remoteBranches ? (
            <Cloud
              size={14}
              className={branch.current ? "current-branch-icon" : ""}
            />
          ) : (
            <GitBranch
              size={14}
              className={branch.current ? "current-branch-icon" : ""}
            />
          )}
          <span className="branch-name">{node.name}</span>
          {(branch.ahead > 0 || branch.behind > 0) && (
            <span className="track-count">
              {branch.ahead > 0 && `↑${branch.ahead}`}
              {branch.behind > 0 && `↓${branch.behind}`}
            </span>
          )}
        </div>
      );
    });
  }

  return (
    <div className="branches-panel">
      <div className="panel-heading">
        <div>
          <strong>分支与引用</strong>
          <span className="muted-count">{snapshot.branches.length} 个分支</span>
        </div>
        <span className="panel-heading-icon">
          <GitBranch size={16} />
        </span>
      </div>
      <div className="branch-search">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="筛选分支、标签、储藏"
        />
        <IconButton label="新建分支" onClick={onCreateBranch}>
          <Plus size={15} />
        </IconButton>
        <IconButton label="新建标签" onClick={onCreateTag}>
          <Tag size={15} />
        </IconButton>
        <IconButton label="储藏修改" onClick={onStash}>
          <Archive size={15} />
        </IconButton>
      </div>
      <div className="branches-scroll">
        <BranchSection
          title="本地"
          icon={<GitBranch size={14} />}
          expanded={!collapsed.local}
          onToggle={() => toggle("local")}
          count={local.length}
        >
          {renderBranchNodes(localTree, 0, false)}
        </BranchSection>
        <BranchSection
          title="远端"
          icon={<Cloud size={14} />}
          expanded={!collapsed.remote}
          onToggle={() => toggle("remote")}
          count={remote.length}
        >
          {renderBranchNodes(remoteTree, 0, true)}
        </BranchSection>
        <BranchSection
          title="标签"
          icon={<Tag size={14} />}
          expanded={!collapsed.tags}
          onToggle={() => toggle("tags")}
          count={tags.length}
        >
          {tags.map((tag) => (
            <div
              className={`branch-row ${
                focusedReference === tag.name ? "focused" : ""
              } ${historyReference === tag.name ? "history-scope" : ""}`}
              key={tag.name}
              role="button"
              tabIndex={0}
              title="单击选中，双击查看历史；右键进行 Git 操作"
              onClick={() => setFocusedReference(tag.name)}
              onDoubleClick={() => onSelectHistory(tag.name)}
              onKeyDown={(event) =>
                event.key === "Enter" && onSelectHistory(tag.name)
              }
              onContextMenu={(event) => {
                event.preventDefault();
                setFocusedReference(tag.name);
                onContextMenu(event.clientX, event.clientY, [
                  {
                    label: "查看标签历史",
                    onSelect: () => onSelectHistory(tag.name),
                  },
                  {
                    label: "检出标签",
                    onSelect: () => onCheckout(tag.name),
                  },
                  {
                    label: "删除标签",
                    danger: true,
                    onSelect: () => onCheckout(`deleteTag:${tag.name}`),
                  },
                ]);
              }}
            >
              <span className="tree-chevron-spacer" aria-hidden="true" />
              <Tag size={14} />
              <span className="branch-name">{tag.name}</span>
            </div>
          ))}
        </BranchSection>
        <BranchSection
          title="储藏"
          icon={<Archive size={14} />}
          expanded={!collapsed.stashes}
          onToggle={() => toggle("stashes")}
          count={stashes.length}
        >
          {stashes.map((stash, index) => (
            <div
              className="branch-row stash-row"
              key={stash.reference}
              onContextMenu={(event) => {
                event.preventDefault();
                const stashIndex = Number(
                  stash.reference.match(/\d+/)?.[0] ?? index,
                );
                onContextMenu(event.clientX, event.clientY, [
                  {
                    label: "恢复储藏",
                    onSelect: () => onCheckout(`stash:${stashIndex}`),
                  },
                  {
                    label: "删除储藏",
                    danger: true,
                    onSelect: () => onCheckout(`dropStash:${stashIndex}`),
                  },
                ]);
              }}
            >
              <span className="tree-chevron-spacer" aria-hidden="true" />
              <Archive size={14} />
              <span className="branch-name" title={stash.message}>
                {stash.message.replace(/^WIP on [^:]+:\s*/, "")}
              </span>
              <span className="branch-date">
                {formatRelativeTime(stash.date)}
              </span>
            </div>
          ))}
        </BranchSection>
      </div>
      <div className="branch-tree-hint">
        双击分支只查看历史，不会切换工作区
      </div>
    </div>
  );
}

function countLeaves(node: RefTreeNode<BranchInfo>): number {
  if (node.type === "leaf") return 1;
  return node.children.reduce((count, child) => count + countLeaves(child), 0);
}

function BranchSection({
  title,
  icon,
  expanded,
  onToggle,
  count,
  children,
}: {
  title: string;
  icon: ReactNode;
  expanded: boolean;
  onToggle: () => void;
  count: number;
  children: ReactNode;
}) {
  return (
    <div className="branch-section">
      <button type="button" className="section-heading" onClick={onToggle}>
        {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        {icon}
        <span>{title}</span>
        <span className="section-count">{count}</span>
      </button>
      {expanded && children}
    </div>
  );
}
