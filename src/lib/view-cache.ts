export type DateFilter = "all" | "week" | "month" | "year";

export type RepositoryViewCache = {
  query: string;
  author: string;
  dateFilter: DateFilter;
  selectedHash: string | null;
  selectedFile: string | null;
  historyFile: string | null;
  historyReference: string | null;
};

export type StorageLike = Pick<Storage, "getItem" | "setItem">;

export function loadViewCache(
  root: string,
  storage: StorageLike = localStorage,
): Partial<RepositoryViewCache> {
  try {
    const raw = storage.getItem(cacheKey(root));
    if (!raw) return {};
    const value = JSON.parse(raw) as Record<string, unknown>;
    const result: Partial<RepositoryViewCache> = {};
    if (typeof value.query === "string") result.query = value.query;
    if (typeof value.author === "string") result.author = value.author;
    if (isDateFilter(value.dateFilter)) result.dateFilter = value.dateFilter;
    if (typeof value.selectedHash === "string" || value.selectedHash === null) {
      result.selectedHash = value.selectedHash;
    }
    if (typeof value.selectedFile === "string" || value.selectedFile === null) {
      result.selectedFile = value.selectedFile;
    }
    if (typeof value.historyFile === "string" || value.historyFile === null) {
      result.historyFile = value.historyFile;
    }
    if (
      typeof value.historyReference === "string" ||
      value.historyReference === null
    ) {
      result.historyReference = value.historyReference;
    }
    return result;
  } catch {
    return {};
  }
}

export function saveViewCache(
  root: string,
  cache: RepositoryViewCache,
  storage: StorageLike = localStorage,
): void {
  storage.setItem(cacheKey(root), JSON.stringify(cache));
}

function cacheKey(root: string): string {
  return `rebased-rust:view:${encodeURIComponent(root)}`;
}

function isDateFilter(value: unknown): value is DateFilter {
  return value === "all" || value === "week" || value === "month" || value === "year";
}
