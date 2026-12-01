import { FileSearch, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

type Props = {
  files: string[];
  selectedFile: string | null;
  onSelect: (path: string | null) => void;
};

export function FilePicker({ files, selectedFile, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return files
      .filter((path) => !normalized || path.toLocaleLowerCase().includes(normalized))
      .slice(0, 250);
  }, [files, query]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div className="file-picker" ref={rootRef}>
      <button
        type="button"
        className={`filter-control file-filter ${selectedFile ? "active" : ""}`}
        title={selectedFile ?? "选择文件查看历史"}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          setOpen((current) => !current);
        }}
        onClick={(event) => {
          if (event.detail === 0) setOpen(true);
        }}
      >
        <FileSearch size={14} />
        <span>{selectedFile ? basename(selectedFile) : "全部文件"}</span>
        {selectedFile && (
          <span
            role="button"
            tabIndex={0}
            className="file-filter-clear"
            aria-label="清除文件筛选"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              onSelect(null);
              setOpen(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.stopPropagation();
                onSelect(null);
                setOpen(false);
              }
            }}
          >
            <X size={11} />
          </span>
        )}
      </button>
      {open && (
        <div className="file-picker-popover">
          <label className="file-picker-search">
            <Search size={14} />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索文件路径"
            />
          </label>
          <button
            type="button"
            className={`file-option ${selectedFile === null ? "selected" : ""}`}
            onClick={() => {
              onSelect(null);
              setOpen(false);
            }}
          >
            全部文件
          </button>
          <div className="file-picker-list">
            {filtered.map((path) => (
              <button
                type="button"
                key={path}
                className={`file-option ${selectedFile === path ? "selected" : ""}`}
                title={path}
                onClick={() => {
                  onSelect(path);
                  setOpen(false);
                  setQuery("");
                }}
              >
                {path}
              </button>
            ))}
            {filtered.length === 0 && (
              <div className="file-picker-empty">没有匹配的文件</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function basename(path: string): string {
  return path.split(/[\\/]/).at(-1) ?? path;
}
