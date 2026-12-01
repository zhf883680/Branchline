import {
  ChevronDown,
  ChevronRight,
  Cloud,
  GitBranch,
  Plus,
  Tag,
  Archive,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { RepositorySnapshot } from "../types";
import type { ContextMenuItem } from "./ContextMenu";
import { IconButton } from "./IconButton";
import { formatRelativeTime } from "../lib/format";

type Props = {
  snapshot: RepositorySnapshot;
  onCheckout: (reference: string) => void;
  onCreateBranch: () => void;
  onCreateTag: () => void;
  onStash: () => void;
  onContextMenu: (x: number, y: number, items: ContextMenuItem[]) => void;
};

export function BranchesPanel({
  snapshot,
  onCheckout,
  onCreateBranch,
  onCreateTag,
  onStash,
  onContextMenu,
}: Props) {
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const normalized = query.trim().toLocaleLowerCase();
  const local = snapshot.branches.filter(
    (branch) => !branch.remote && branch.name.toLocaleLowerCase().includes(normalized),
  );
  const remote = snapshot.branches.filter(
    (branch) => branch.remote && branch.name.toLocaleLowerCase().includes(normalized),
  );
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

  function toggle(section: string) {
    setCollapsed((current) => ({ ...current, [section]: !current[section] }));
  }

  function branchMenu(name: string, isCurrent: boolean, isRemote: boolean) {
    const items: ContextMenuItem[] = [];
    if (!isCurrent) {
      items.push({
        label: isRemote ? "检出并建立本地分支" : "检出",
        onSelect: () => onCheckout(name),
      });
    }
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
    if (!isRemote) {
      items.push(
        { label: "重命名分支", onSelect: () => onCheckout(`rename:${name}`) },
        { label: "删除分支", danger: true, onSelect: () => onCheckout(`delete:${name}`) },
      );
    }
    return items;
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
          {local.map((branch) => (
            <div
              key={branch.fullName}
              className={`branch-row ${branch.current ? "current" : ""}`}
              role="button"
              tabIndex={0}
              onClick={() => !branch.current && onCheckout(branch.name)}
              onKeyDown={(event) => event.key === "Enter" && !branch.current && onCheckout(branch.name)}
              onContextMenu={(event) => {
                event.preventDefault();
                onContextMenu(event.clientX, event.clientY, branchMenu(branch.name, branch.current, false));
              }}
            >
              <GitBranch size={14} />
              <span className="branch-name">{branch.name}</span>
              {(branch.ahead > 0 || branch.behind > 0) && (
                <span className="track-count">
                  {branch.ahead > 0 && `↑${branch.ahead}`}
                  {branch.behind > 0 && `↓${branch.behind}`}
                </span>
              )}
            </div>
          ))}
        </BranchSection>
        <BranchSection
          title="远端"
          icon={<Cloud size={14} />}
          expanded={!collapsed.remote}
          onToggle={() => toggle("remote")}
          count={remote.length}
        >
          {remote.map((branch) => (
            <div
              className="branch-row remote"
              key={branch.fullName}
              role="button"
              tabIndex={0}
              onClick={() => onCheckout(branch.name)}
              onKeyDown={(event) => event.key === "Enter" && onCheckout(branch.name)}
              onContextMenu={(event) => {
                event.preventDefault();
                onContextMenu(event.clientX, event.clientY, branchMenu(branch.name, false, true));
              }}
            >
              <Cloud size={14} />
              <span className="branch-name">{branch.name}</span>
            </div>
          ))}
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
              className="branch-row"
              key={tag.name}
              onContextMenu={(event) => {
                event.preventDefault();
                onContextMenu(event.clientX, event.clientY, [
                  { label: "检出标签", onSelect: () => onCheckout(tag.name) },
                  {
                    label: "删除标签",
                    danger: true,
                    onSelect: () => onCheckout(`deleteTag:${tag.name}`),
                  },
                ]);
              }}
            >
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
                  { label: "恢复储藏", onSelect: () => onCheckout(`stash:${stashIndex}`) },
                  {
                    label: "删除储藏",
                    danger: true,
                    onSelect: () => onCheckout(`dropStash:${stashIndex}`),
                  },
                ]);
              }}
            >
              <Archive size={14} />
              <span className="branch-name" title={stash.message}>
                {stash.message.replace(/^WIP on [^:]+:\s*/, "")}
              </span>
              <span className="branch-date">{formatRelativeTime(stash.date)}</span>
            </div>
          ))}
        </BranchSection>
      </div>
    </div>
  );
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
  icon: React.ReactNode;
  expanded: boolean;
  onToggle: () => void;
  count: number;
  children: React.ReactNode;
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
