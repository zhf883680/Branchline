import { DiffModeEnum, DiffView } from "@git-diff-view/react";
import "@git-diff-view/react/styles/diff-view-pure.css";
import {
  AlertTriangle,
  Binary,
  Columns2,
  FileCode2,
  FileWarning,
  LoaderCircle,
  Rows3,
  WrapText,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { DiffResult } from "../types";
import { buildDiffFileContents } from "../lib/split-diff";
import {
  analyzeDiffText,
  type DiffSafetyResult,
} from "../lib/diff-safety";

const DIFF_SPLIT_STORAGE_KEY = "rebased-rust:diff-split";
const DIFF_WRAP_STORAGE_KEY = "rebased-rust:diff-wrap";
const DEFAULT_DIFF_SPLIT = 50;
const MIN_DIFF_SPLIT = 24;
const MAX_DIFF_SPLIT = 76;

type Props = {
  title: string;
  subtitle: string;
  diff: DiffResult | null;
  loading: boolean;
};

export function SideBySideDiff({ title, subtitle, diff, loading }: Props) {
  const [mode, setMode] = useState(DiffModeEnum.SplitGitHub);
  const [wrap, setWrap] = useState(loadDiffWrap);
  const [splitPercent, setSplitPercent] = useState(loadDiffSplit);
  const [resizingSplit, setResizingSplit] = useState(false);
  const diffContentRef = useRef<HTMLDivElement>(null);
  const splitDragRef = useRef<{
    startX: number;
    startPercent: number;
    width: number;
  } | null>(null);
  const safety = useMemo(
    () => analyzeDiffText(diff?.text ?? ""),
    [diff?.text],
  );
  const presentation = useMemo(
    () =>
      safety.isLarge
        ? { oldFileName: title, newFileName: title, additions: 0, deletions: 0 }
        : summarizeDiff(diff?.text ?? "", title),
    [diff?.text, safety.isLarge, title],
  );
  const contents = useMemo(
    () =>
      safety.isLarge
        ? { oldContent: "", newContent: "" }
        : buildDiffFileContents(diff?.text ?? ""),
    [diff?.text, safety.isLarge],
  );
  const viewData = useMemo(
    () =>
      !safety.isLarge && diff?.text.trim()
        ? {
            oldFile: {
              fileName: presentation.oldFileName,
              content: contents.oldContent,
            },
            newFile: {
              fileName: presentation.newFileName,
              content: contents.newContent,
            },
            hunks: [diff.text],
          }
        : null,
    [
      contents.newContent,
      contents.oldContent,
      diff?.text,
      presentation.newFileName,
      presentation.oldFileName,
      safety.isLarge,
    ],
  );

  useEffect(() => {
    localStorage.setItem(DIFF_SPLIT_STORAGE_KEY, splitPercent.toFixed(2));
  }, [splitPercent]);

  useEffect(() => {
    localStorage.setItem(DIFF_WRAP_STORAGE_KEY, String(wrap));
  }, [wrap]);

  useEffect(() => {
    if (!wrap) return;
    const frame = window.requestAnimationFrame(() => {
      diffContentRef.current
        ?.querySelectorAll<HTMLElement>(
          ".old-diff-table-wrapper, .new-diff-table-wrapper",
        )
        .forEach((element) => {
          element.scrollLeft = 0;
        });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [diff?.text, mode, wrap]);

  useEffect(() => {
    if (!resizingSplit) return;

    document.body.classList.add("diff-resizing");
    const handlePointerMove = (event: PointerEvent) => {
      const drag = splitDragRef.current;
      if (!drag) return;
      const deltaPercent = ((event.clientX - drag.startX) / drag.width) * 100;
      setSplitPercent(
        clampPercent(drag.startPercent + deltaPercent),
      );
    };
    const finishResize = () => {
      splitDragRef.current = null;
      setResizingSplit(false);
    };

    document.addEventListener("pointermove", handlePointerMove);
    document.addEventListener("pointerup", finishResize);
    document.addEventListener("pointercancel", finishResize);
    return () => {
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("pointerup", finishResize);
      document.removeEventListener("pointercancel", finishResize);
      document.body.classList.remove("diff-resizing");
    };
  }, [resizingSplit]);

  function beginSplitResize(event: ReactPointerEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (!target.closest(".diff-split-line") || !diffContentRef.current) return;
    if (event.button !== 0) return;
    event.preventDefault();
    const rect = diffContentRef.current.getBoundingClientRect();
    splitDragRef.current = {
      startX: event.clientX,
      startPercent: splitPercent,
      width: Math.max(rect.width, 1),
    };
    setResizingSplit(true);
  }

  function resetSplit(event: React.MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (!target.closest(".diff-split-line")) return;
    setSplitPercent(DEFAULT_DIFF_SPLIT);
  }

  return (
    <section className="split-diff-view diff-workbench">
      <div className="diff-workbench-toolbar">
        <div className="diff-file-identity">
          <span className="diff-file-icon">
            <FileCode2 size={16} />
          </span>
          <div>
            <strong>{title}</strong>
            <span>{subtitle}</span>
          </div>
        </div>
        <div className="diff-toolbar-actions">
          {diff?.truncated && <span className="diff-limit">内容已截断</span>}
          {safety.isLarge && <span className="diff-limit">大文件安全模式</span>}
          {!loading && !diff?.binary && !safety.isLarge && diff?.text.trim() && (
            <div className="diff-stats" aria-label="差异统计">
              <span className="diff-additions">+{presentation.additions}</span>
              <span className="diff-deletions">-{presentation.deletions}</span>
            </div>
          )}
          {!safety.isLarge && (
            <>
              <div className="diff-segmented" role="group" aria-label="差异显示方式">
                <button
                  type="button"
                  className={mode === DiffModeEnum.SplitGitHub ? "active" : ""}
                  title="左右分栏"
                  aria-pressed={mode === DiffModeEnum.SplitGitHub}
                  onClick={() => setMode(DiffModeEnum.SplitGitHub)}
                >
                  <Columns2 size={14} />
                  分栏
                </button>
                <button
                  type="button"
                  className={mode === DiffModeEnum.Unified ? "active" : ""}
                  title="统一视图"
                  aria-pressed={mode === DiffModeEnum.Unified}
                  onClick={() => setMode(DiffModeEnum.Unified)}
                >
                  <Rows3 size={14} />
                  统一
                </button>
              </div>
              <button
                type="button"
                className={`diff-tool-button ${wrap ? "active" : ""}`}
                title="自动换行"
                aria-label="自动换行"
                aria-pressed={wrap}
                onClick={() => setWrap((value) => !value)}
              >
                <WrapText size={15} />
                <span>换行</span>
              </button>
            </>
          )}
        </div>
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
      ) : safety.isLarge ? (
        <LargeDiffFallback safety={safety} />
      ) : !viewData ? (
        <div className="panel-empty compact">
          <FileWarning size={24} />
          没有可显示的文本差异
        </div>
      ) : (
        <div
          className={`diff-workbench-content ${wrap ? "wrap-enabled" : ""} ${resizingSplit ? "is-resizing" : ""}`}
          ref={diffContentRef}
          style={{ "--diff-split": `${splitPercent}%` } as CSSProperties}
          onPointerDown={beginSplitResize}
          onDoubleClick={resetSplit}
        >
          <DiffView
            data={viewData}
            diffViewMode={mode}
            diffViewTheme="dark"
            diffViewHighlight
            diffViewWrap={false}
            diffViewFontSize={12}
          />
        </div>
      )}
    </section>
  );
}

function LargeDiffFallback({ safety }: { safety: DiffSafetyResult }) {
  return (
    <div className="large-diff-fallback">
      <div className="large-diff-notice">
        <AlertTriangle size={18} />
        <div>
          <strong>已启用大文件安全模式</strong>
          <span>
            {safety.reason}，仅显示前 {safety.previewLines.length.toLocaleString()} 行，避免界面卡死。
          </span>
        </div>
      </div>
      <div className="large-diff-scroll">
        <pre>
          {safety.previewLines.map((line, index) => (
            <span className={largeDiffLineClass(line)} key={`${index}-${line.slice(0, 20)}`}>
              {line || " "}
              {"\n"}
            </span>
          ))}
        </pre>
      </div>
      {(safety.omittedLines > 0 || safety.previewTruncated) && (
        <div className="large-diff-more">
          {safety.previewTruncated && "过长行或预览内容已截断。"}
          {safety.omittedLines > 0 &&
            ` 另有 ${safety.omittedLines.toLocaleString()} 行未显示。`}
        </div>
      )}
    </div>
  );
}

function largeDiffLineClass(line: string): string {
  if (line.startsWith("+++") || line.startsWith("---")) return "diff-file-header";
  if (line.startsWith("@@")) return "diff-hunk";
  if (line.startsWith("+")) return "diff-add";
  if (line.startsWith("-")) return "diff-remove";
  if (line.startsWith("diff --git") || line.startsWith("index ")) return "diff-meta";
  return "";
}

function loadDiffSplit(): number {
  const stored = Number(localStorage.getItem(DIFF_SPLIT_STORAGE_KEY));
  return Number.isFinite(stored) && stored > 0
    ? clampPercent(stored)
    : DEFAULT_DIFF_SPLIT;
}

function loadDiffWrap(): boolean {
  const stored = localStorage.getItem(DIFF_WRAP_STORAGE_KEY);
  return stored === null ? true : stored === "true";
}

function clampPercent(value: number): number {
  return Math.min(Math.max(value, MIN_DIFF_SPLIT), MAX_DIFF_SPLIT);
}

function summarizeDiff(text: string, fallbackName: string) {
  const lines = text.split("\n");
  let oldFileName = fallbackName;
  let newFileName = fallbackName;
  let additions = 0;
  let deletions = 0;
  let inHunk = false;

  for (const line of lines) {
    if (line.startsWith("--- ")) {
      oldFileName = diffPath(line.slice(4), fallbackName);
      inHunk = false;
    } else if (line.startsWith("+++ ")) {
      newFileName = diffPath(line.slice(4), fallbackName);
      inHunk = false;
    } else if (line.startsWith("@@")) {
      inHunk = true;
    } else if (inHunk && line.startsWith("+") && !line.startsWith("+++")) {
      additions += 1;
    } else if (inHunk && line.startsWith("-") && !line.startsWith("---")) {
      deletions += 1;
    }
  }

  return { oldFileName, newFileName, additions, deletions };
}

function diffPath(value: string, fallback: string): string {
  const path = value.trim().replace(/^[ab]\//, "");
  return path && path !== "/dev/null" ? path : fallback;
}
