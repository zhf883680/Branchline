import { ArrowDownUp, CalendarDays, Search, UserRound } from "lucide-react";
import type { CommitSummary } from "../types";
import type { GraphLayout } from "../lib/graph";
import { CommitGraph } from "./CommitGraph";
import { FilePicker } from "./FilePicker";
import {
  formatCommitDateTime,
  formatRelativeTime,
  shortHash,
} from "../lib/format";

type Props = {
  commits: CommitSummary[];
  layout: GraphLayout;
  selectedHash: string | null;
  query: string;
  author: string;
  dateFilter: "all" | "week" | "month" | "year";
  repositoryFiles: string[];
  historyFile: string | null;
  onQueryChange: (value: string) => void;
  onAuthorChange: (value: string) => void;
  onDateFilterChange: (value: "all" | "week" | "month" | "year") => void;
  onSelectHistoryFile: (path: string | null) => void;
  onSelect: (hash: string) => void;
  onCommitMenu: (event: React.MouseEvent, commit: CommitSummary) => void;
};

export function LogView({
  commits,
  layout,
  selectedHash,
  query,
  author,
  dateFilter,
  repositoryFiles,
  historyFile,
  onQueryChange,
  onAuthorChange,
  onDateFilterChange,
  onSelectHistoryFile,
  onSelect,
  onCommitMenu,
}: Props) {
  const visibleHashes = new Set(commits.map((commit) => commit.hash));

  return (
    <div className="log-view">
      <div className="log-filters">
        <label className="log-search">
          <Search size={15} />
          <input
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="搜索提交信息或哈希"
          />
          <kbd>⌘F</kbd>
        </label>
        <FilePicker
          files={repositoryFiles}
          selectedFile={historyFile}
          onSelect={onSelectHistoryFile}
        />
        <label className="filter-control">
          <UserRound size={14} />
          <input
            value={author}
            onChange={(event) => onAuthorChange(event.target.value)}
            placeholder="作者"
          />
        </label>
        <label className="filter-control">
          <CalendarDays size={14} />
          <select
            value={dateFilter}
            onChange={(event) =>
              onDateFilterChange(event.target.value as "all" | "week" | "month" | "year")
            }
          >
            <option value="all">全部时间</option>
            <option value="week">最近一周</option>
            <option value="month">最近一月</option>
            <option value="year">最近一年</option>
          </select>
        </label>
        <span className="log-count">
          <ArrowDownUp size={13} />
          {commits.length} 个提交
        </span>
      </div>
      {commits.length === 0 ? (
        <div className="panel-empty">
          <Search size={28} />
          没有符合条件的提交
        </div>
      ) : (
        <div className="commit-scroll">
          <div className="commit-content" style={{ height: commits.length * 38 }}>
            <div className="commit-graph-column">
              <CommitGraph layout={layout} visibleHashes={visibleHashes} />
            </div>
            <div className="commit-rows">
              {commits.map((commit) => (
                <div
                  role="button"
                  tabIndex={0}
                  key={commit.hash}
                  className={`commit-row ${selectedHash === commit.hash ? "selected" : ""}`}
                  onClick={() => onSelect(commit.hash)}
                  onKeyDown={(event) => event.key === "Enter" && onSelect(commit.hash)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    onCommitMenu(event, commit);
                  }}
                >
                  <div className="commit-subject-line">
                    <span className="commit-subject" title={commit.subject}>
                      {commit.subject}
                    </span>
                    {commit.refs.map((reference) => (
                      <span className={`ref-chip ${refClass(reference)}`} key={reference}>
                        {reference}
                      </span>
                    ))}
                  </div>
                  <span className="commit-author" title={commit.authorEmail}>
                    {commit.authorName}
                  </span>
                  <span
                    className="commit-date"
                    title={formatRelativeTime(commit.authoredAt)}
                  >
                    {formatCommitDateTime(commit.authoredAt)}
                  </span>
                  <span className="commit-hash">{shortHash(commit.hash)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function refClass(reference: string): string {
  if (reference.includes("/")) return "remote";
  if (reference.startsWith("v")) return "tag";
  return "branch";
}
