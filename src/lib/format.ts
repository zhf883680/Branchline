export function formatRelativeTime(value: string, now = new Date()): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const seconds = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000));
  if (seconds < 45) return "刚刚";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${Math.max(1, minutes)} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function formatCommitDateTime(value: string, now = new Date()): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const datePart = `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const yearPart =
    date.getFullYear() === now.getFullYear() ? "" : `${date.getFullYear()}-`;
  return `${yearPart}${datePart} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatFileStatus(status: string): string {
  const labels: Record<string, string> = {
    A: "新增",
    C: "复制",
    D: "删除",
    M: "修改",
    R: "重命名",
    T: "类型变更",
    U: "冲突",
    "?": "未跟踪",
  };
  return labels[status.toUpperCase()] ?? status;
}

export function shortHash(hash: string): string {
  return hash.slice(0, 7);
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}
