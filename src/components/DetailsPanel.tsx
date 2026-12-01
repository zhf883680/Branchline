import {
  Copy,
  FileCode2,
  GitBranch,
  GitCommitHorizontal,
  History,
  Cloud,
  UserRound,
} from "lucide-react";
import type { CommitDetails } from "../types";
import { formatFileStatus, shortHash } from "../lib/format";
import { IconButton } from "./IconButton";

type Props = {
  details: CommitDetails | null;
  selectedFile: string | null;
  onSelectFile: (path: string) => void;
  onOpenFile: (path: string) => void;
  onShowFileHistory: (path: string) => void;
  onCopyHash: (hash: string) => void;
  onSelectBranchHistory: (reference: string) => void;
};

export function DetailsPanel({
  details,
  selectedFile,
  onSelectFile,
  onOpenFile,
  onShowFileHistory,
  onCopyHash,
  onSelectBranchHistory,
}: Props) {
  if (!details) {
    return (
      <div className="details-panel">
        <div className="panel-empty">
          <GitCommitHorizontal size={30} />
          选择一个提交查看详情
        </div>
      </div>
    );
  }

  const { summary, body, files } = details;
  return (
    <div className="details-panel">
      <div className="details-files">
        <div className="panel-heading">
          <div>
            <strong>变更文件</strong>
            <span className="muted-count">{files.length} 个文件</span>
          </div>
          <FileCode2 size={16} />
        </div>
        <div className="details-files-scroll">
          {files.map((file) => (
            <div
              role="button"
              tabIndex={0}
              className={`detail-file-row ${
                selectedFile === file.path ? "selected" : ""
              }`}
              key={`${file.status}-${file.path}`}
              onClick={() => onSelectFile(file.path)}
              onDoubleClick={() => onOpenFile(file.path)}
              onKeyDown={(event) => {
                if (event.key === "Enter") onOpenFile(file.path);
              }}
              onContextMenu={(event) => {
                event.preventDefault();
                onShowFileHistory(file.path);
              }}
              title="单击选中，双击在新标签页中进行左右对比"
            >
              <span className={`file-status status-${file.status}`}>
                {formatFileStatus(file.status)}
              </span>
              <span className="file-path" title={file.originalPath ? `${file.originalPath} → ${file.path}` : file.path}>
                {file.path}
              </span>
              <button
                type="button"
                className="detail-file-history"
                title="查看文件历史"
                onClick={(event) => {
                  event.stopPropagation();
                  onShowFileHistory(file.path);
                }}
              >
                <History size={13} />
              </button>
            </div>
          ))}
          {files.length === 0 && <div className="section-empty">该提交没有文件变更</div>}
        </div>
      </div>
      <div className="commit-detail">
        <div className="commit-detail-heading">
          <div>
            <h2>{summary.subject}</h2>
            <div className="commit-hash-line">
              <span>{shortHash(summary.hash)}</span>
              <IconButton label="复制完整哈希" onClick={() => onCopyHash(summary.hash)}>
                <Copy size={13} />
              </IconButton>
            </div>
          </div>
          <div className="commit-ref-list">
            {summary.refs.map((reference) => (
              <span className="ref-chip branch" key={reference}>{reference}</span>
            ))}
          </div>
        <div className="containing-branches">
          <div className="containing-branches-title">
            <GitBranch size={13} />
            存在于 {details.containingBranches.length} 个分支
          </div>
          <div className="containing-branch-list">
            {details.containingBranches.map((branch) => (
              <button
                type="button"
                key={branch.fullName}
                className={`containing-branch ${branch.current ? "current" : ""}`}
                title="查看此分支历史（不会切换当前分支）"
                onClick={() => onSelectBranchHistory(branch.name)}
              >
                {branch.remote ? <Cloud size={11} /> : <GitBranch size={11} />}
                <span>{branch.name}</span>
                {branch.current && <small>当前</small>}
              </button>
            ))}
            {details.containingBranches.length === 0 && (
              <span className="muted">没有分支包含此提交</span>
            )}
          </div>
        </div>
        </div>
        {body && body.trim() !== summary.subject && (
          <pre className="commit-body">{body.replace(summary.subject, "").trim()}</pre>
        )}
        <div className="commit-author-block">
          <span className="avatar">
            <UserRound size={16} />
          </span>
          <div>
            <strong>{summary.authorName}</strong>
            <span>{summary.authorEmail}</span>
          </div>
        </div>
        <div className="commit-meta-grid">
          <span>提交时间</span>
          <strong>{formatFullDate(summary.authoredAt)}</strong>
          <span>父提交</span>
          <strong>{summary.parents.length > 0 ? summary.parents.map(shortHash).join(" · ") : "无"}</strong>
        </div>
      </div>
    </div>
  );
}

function formatFullDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(date);
}
