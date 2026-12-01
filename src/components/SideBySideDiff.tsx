import { Binary, FileWarning, LoaderCircle } from "lucide-react";
import { useMemo } from "react";
import type { DiffResult } from "../types";
import { parseUnifiedDiff } from "../lib/split-diff";

type Props = {
  title: string;
  subtitle: string;
  diff: DiffResult | null;
  loading: boolean;
};

export function SideBySideDiff({ title, subtitle, diff, loading }: Props) {
  const rows = useMemo(() => parseUnifiedDiff(diff?.text ?? ""), [diff?.text]);

  return (
    <section className="split-diff-view">
      <div className="split-diff-toolbar">
        <div>
          <strong>{title}</strong>
          <span>{subtitle}</span>
        </div>
        {diff?.truncated && <span className="diff-limit">差异内容已截断</span>}
      </div>
      {loading ? (
        <div className="panel-empty compact">
          <LoaderCircle className="spin" size={18} />
          正在读取差异…
        </div>
      ) : diff?.binary ? (
        <div className="panel-empty compact">
          <Binary size={24} />
          这是二进制文件，无法进行文本对比
        </div>
      ) : rows.length === 0 ? (
        <div className="panel-empty compact">
          <FileWarning size={24} />
          没有可显示的文本差异
        </div>
      ) : (
        <div className="split-diff-scroll">
          <div className="split-diff-header">
            <span />
            <strong>旧版本</strong>
            <span />
            <strong>新版本</strong>
          </div>
          {rows.map((row, index) =>
            row.kind === "hunk" ? (
              <div className="split-diff-hunk" key={`hunk-${index}`}>
                {row.header}
              </div>
            ) : (
              <div
                className={`split-diff-row ${row.changed ? "changed" : ""}`}
                key={`row-${index}`}
              >
                <span className="split-line-number">
                  {row.oldLine ?? ""}
                </span>
                <code className={row.oldLine !== null ? "removed" : "empty"}>
                  {row.oldText}
                </code>
                <span className="split-line-number">
                  {row.newLine ?? ""}
                </span>
                <code className={row.newLine !== null ? "added" : "empty"}>
                  {row.newText}
                </code>
              </div>
            ),
          )}
        </div>
      )}
    </section>
  );
}
