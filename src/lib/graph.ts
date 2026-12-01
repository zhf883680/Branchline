export type GraphCommit = {
  hash: string;
  parents: string[];
  authorName: string;
  authorEmail: string;
  authoredAt: string;
  refs: string[];
  subject: string;
};

export type GraphLayout = {
  rows: GraphRow[];
  laneCount: number;
};

export type GraphRow = {
  hash: string;
  lane: number;
  parents: Array<{ hash: string; lane: number }>;
};

export type GraphMetrics = {
  width: number;
  laneSpacing: number;
  leftPadding: number;
};

export function layoutCommitGraph(commits: GraphCommit[]): GraphLayout {
  const lanes: Array<string | null> = [];
  const laneByHash = new Map<string, number>();
  const rows: GraphRow[] = [];

  for (const commit of commits) {
    let lane = lanes.indexOf(commit.hash);
    if (lane === -1) {
      lane = firstFreeLane(lanes);
      lanes[lane] = commit.hash;
    }
    laneByHash.set(commit.hash, lane);
    rows.push({ hash: commit.hash, lane, parents: [] });
    lanes[lane] = null;

    commit.parents.forEach((parent, index) => {
      if (!laneByHash.has(parent) && !lanes.includes(parent)) {
        const preferredLane = index === 0 && lanes[lane] === null ? lane : -1;
        const parentLane =
          preferredLane >= 0 ? preferredLane : firstFreeLane(lanes);
        lanes[parentLane] = parent;
        laneByHash.set(parent, parentLane);
      }
    });
  }

  const rowByHash = new Map(rows.map((row) => [row.hash, row]));
  for (const commit of commits) {
    const row = rowByHash.get(commit.hash);
    if (!row) continue;
    row.parents = commit.parents.map((hash) => ({
      hash,
      lane: laneByHash.get(hash) ?? row.lane,
    }));
  }

  const laneCount = Math.max(
    1,
    ...rows.map((row) => row.lane + 1),
    ...rows.flatMap((row) => row.parents.map((parent) => parent.lane + 1)),
  );
  return { rows, laneCount };
}

export function getGraphMetrics(laneCount: number): GraphMetrics {
  const leftPadding = 12;
  const maxWidth = 180;
  const preferredSpacing = 15;
  const lanes = Math.max(1, laneCount);
  const usableWidth = maxWidth - leftPadding * 2;
  const laneSpacing = Math.min(
    preferredSpacing,
    usableWidth / Math.max(1, lanes - 1),
  );
  const width = Math.min(
    maxWidth,
    Math.max(38, leftPadding * 2 + Math.max(1, lanes - 1) * laneSpacing),
  );
  return { width, laneSpacing, leftPadding };
}

function firstFreeLane(lanes: Array<string | null>): number {
  const index = lanes.findIndex((lane) => lane === null);
  return index === -1 ? lanes.length : index;
}
