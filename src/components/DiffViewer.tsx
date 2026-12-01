import { FileWarning } from "lucide-react";
import type { DiffResult } from "../types";

type Props = {
  diff: DiffResult | null;
  title: string;
  loading: boolean;
};

export function DiffViewer({ diff, title, loading }: Props) {
  return (
    <section className="diff-viewer">
      <div className="diff-title" title={title}>
        {title}
      </div>
      {loading ? (
        <div className="panel-empty compact">正在读取差异…</div>
      ) : !diff?.text ? (
        <div className="panel-empty compact">
          <FileWarning size={22} />
          没有可显示的文本差异
        </div>
      ) : (
        <div className="diff-content">
          {diff.binary && <div className="diff-notice">二进制文件差异</div>}
          {diff.truncated && <div className="diff-notice">差异过大，内容已截断</div>}
          <pre>
            {diff.text.split("\n").map((line, index) => (
              <span
                key={`${index}-${line.slice(0, 12)}`}
                className={diffLineClass(line)}
              >
                {line || " "}
                {"\n"}
              </span>
            ))}
          </pre>
        </div>
      )}
    </section>
  );
}

function diffLineClass(line: string): string {
  if (line.startsWith("+++") || line.startsWith("---")) return "diff-file-header";
  if (line.startsWith("@@")) return "diff-hunk";
  if (line.startsWith("+")) return "diff-add";
  if (line.startsWith("-")) return "diff-remove";
  if (line.startsWith("diff --git") || line.startsWith("index ")) return "diff-meta";
  return "";
}
