import {
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  FileDiff,
  GitCommitHorizontal,
  Minus,
  RotateCcw,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { StatusEntry } from "../types";
import type { ContextMenuItem } from "./ContextMenu";
import { IconButton } from "./IconButton";

type Props = {
  status: StatusEntry[];
  busy: boolean;
  onSelect: (entry: StatusEntry, staged: boolean) => void;
  onOpenDiff: (entry: StatusEntry, staged: boolean) => void;
  onAction: (type: "stage" | "unstage" | "discard", paths: string[]) => void;
  onResolve: (path: string, resolution: "ours" | "theirs") => void;
  onCommit: (message: string, amend: boolean, push: boolean) => void;
  onContextMenu: (x: number, y: number, items: ContextMenuItem[]) => void;
};

export function ChangesPanel({
  status,
  busy,
  onSelect,
  onOpenDiff,
  onAction,
  onResolve,
  onCommit,
  onContextMenu,
}: Props) {
  const [message, setMessage] = useState("");
  const [amend, setAmend] = useState(false);
  const [showStaged, setShowStaged] = useState(true);
  const [showUnstaged, setShowUnstaged] = useState(true);
  const staged = useMemo(() => status.filter((entry) => entry.staged || entry.conflict), [status]);
  const unstaged = useMemo(() => status.filter((entry) => entry.unstaged), [status]);
  const conflicts = status.filter((entry) => entry.conflict);

  function submit(push: boolean) {
    if (!message.trim() || staged.length === 0) return;
    onCommit(message.trim(), amend, push);
    setMessage("");
    setAmend(false);
  }

  function rowMenu(entry: StatusEntry, isStaged: boolean) {
    const common: ContextMenuItem[] = [
      {
        label: isStaged ? "取消暂存" : "暂存文件",
        onSelect: () => onAction(isStaged ? "unstage" : "stage", [entry.path]),
      },
      {
        label: "丢弃修改",
        danger: true,
        onSelect: () => onAction("discard", [entry.path]),
      },
    ];
    if (entry.conflict) {
      common.unshift(
        { label: "采用当前分支版本", onSelect: () => onResolve(entry.path, "ours") },
        { label: "采用对方分支版本", onSelect: () => onResolve(entry.path, "theirs") },
      );
    }
    return common;
  }

  function section(
    title: string,
    entries: StatusEntry[],
    expanded: boolean,
    toggle: () => void,
    stagedSection: boolean,
  ) {
    return (
      <div className="changes-section">
        <button type="button" className="section-heading" onClick={toggle}>
          {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <span>{title}</span>
          <span className="section-count">{entries.length}</span>
          {entries.length > 0 && (
            <span
              role="button"
              tabIndex={0}
              className="section-heading-action"
              title={stagedSection ? "全部取消暂存" : "全部暂存"}
              onClick={(event) => {
                event.stopPropagation();
                onAction(stagedSection ? "unstage" : "stage", entries.map((entry) => entry.path));
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.stopPropagation();
                  onAction(stagedSection ? "unstage" : "stage", entries.map((entry) => entry.path));
                }
              }}
            >
              {stagedSection ? <Minus size={14} /> : <Check size={14} />}
            </span>
          )}
        </button>
        {expanded &&
          entries.map((entry) => (
            <div
              className={`change-row ${entry.conflict ? "conflict" : ""}`}
              key={`${stagedSection}-${entry.path}`}
              role="button"
              tabIndex={0}
              title="单击选中，双击在新标签页中查看左右对比"
              onClick={() => onSelect(entry, stagedSection)}
              onDoubleClick={() => onOpenDiff(entry, stagedSection)}
              onKeyDown={(event) =>
                event.key === "Enter" && onOpenDiff(entry, stagedSection)
              }
              onContextMenu={(event) => {
                event.preventDefault();
                onContextMenu(event.clientX, event.clientY, rowMenu(entry, stagedSection));
              }}
            >
              <span className={`file-status status-${statusClass(entry, stagedSection)}`}>
                {statusLetter(entry, stagedSection)}
              </span>
              <span className="file-path" title={entry.path}>
                {entry.path}
              </span>
              <span className="row-actions">
                <IconButton
                  label={stagedSection ? "取消暂存" : "暂存"}
                  onClick={(event) => {
                    event.stopPropagation();
                    onAction(stagedSection ? "unstage" : "stage", [entry.path]);
                  }}
                >
                  {stagedSection ? <Minus size={13} /> : <Check size={13} />}
                </IconButton>
                <IconButton
                  label="丢弃修改"
                  danger
                  onClick={(event) => {
                    event.stopPropagation();
                    onAction("discard", [entry.path]);
                  }}
                >
                  <RotateCcw size={13} />
                </IconButton>
              </span>
            </div>
          ))}
        {expanded && entries.length === 0 && (
          <div className="section-empty">{stagedSection ? "没有已暂存文件" : "工作区干净"}</div>
        )}
      </div>
    );
  }

  return (
    <div className="changes-panel">
      <div className="panel-heading">
        <div>
          <strong>更改</strong>
          <span className="muted-count">{status.length} 个文件</span>
        </div>
        <span className="panel-heading-icon">
          <FileDiff size={16} />
        </span>
      </div>
      <div className="changes-scroll">
        {conflicts.length > 0 && (
          <div className="conflict-hint">
            <Circle size={9} fill="currentColor" />
            有 {conflicts.length} 个文件存在冲突
          </div>
        )}
        {section("已暂存", staged, showStaged, () => setShowStaged((value) => !value), true)}
        {section("未暂存", unstaged, showUnstaged, () => setShowUnstaged((value) => !value), false)}
      </div>
      <div className="commit-composer">
        <label className="amend-row">
          <input type="checkbox" checked={amend} onChange={(event) => setAmend(event.target.checked)} />
          <span>修补上一次提交</span>
        </label>
        <textarea
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          onKeyDown={(event) => {
            if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
              event.preventDefault();
              submit(false);
            }
          }}
          placeholder="提交说明"
          rows={3}
        />
        <div className="commit-actions">
          <button
            className="button primary"
            type="button"
            disabled={busy || !message.trim() || staged.length === 0}
            onClick={() => submit(false)}
          >
            <GitCommitHorizontal size={15} />
            提交
          </button>
          <button
            className="button secondary"
            type="button"
            disabled={busy || !message.trim() || staged.length === 0}
            onClick={() => submit(true)}
          >
            提交并推送…
          </button>
        </div>
      </div>
    </div>
  );
}

function statusLetter(entry: StatusEntry, staged: boolean): string {
  if (entry.untracked) return "?";
  if (entry.conflict) return "!";
  return staged ? entry.indexStatus : entry.worktreeStatus;
}

function statusClass(entry: StatusEntry, staged: boolean): string {
  return statusLetter(entry, staged).toUpperCase();
}
