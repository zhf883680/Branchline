import type { GraphLayout } from "../lib/graph";
import { getGraphMetrics } from "../lib/graph";

const ROW_HEIGHT = 38;
const COLORS = ["#ffb84d", "#66d9c8", "#7aa7ff", "#d691ff", "#ff7f96", "#9be564"];

type Props = {
  layout: GraphLayout;
  visibleHashes: Set<string>;
};

export function CommitGraph({ layout, visibleHashes }: Props) {
  const visibleRows = layout.rows.filter((row) => visibleHashes.has(row.hash));
  const rowPosition = new Map(visibleRows.map((row, index) => [row.hash, index]));
  const { width, laneSpacing, leftPadding } = getGraphMetrics(layout.laneCount);
  const height = Math.max(ROW_HEIGHT, visibleRows.length * ROW_HEIGHT);

  return (
    <svg
      className="commit-graph"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      {visibleRows.flatMap((row) => {
        const rowIndex = rowPosition.get(row.hash);
        if (rowIndex === undefined) return [];
        return row.parents.flatMap((parent) => {
          const parentIndex = rowPosition.get(parent.hash);
          if (parentIndex === undefined) return [];
          const x1 = leftPadding + row.lane * laneSpacing;
          const y1 = rowIndex * ROW_HEIGHT + ROW_HEIGHT / 2;
          const x2 = leftPadding + parent.lane * laneSpacing;
          const y2 = parentIndex * ROW_HEIGHT + ROW_HEIGHT / 2;
          const middle = Math.max(12, (y2 - y1) / 2);
          return [
            <path
              key={`${row.hash}-${parent.hash}`}
              d={`M ${x1} ${y1} C ${x1} ${y1 + middle}, ${x2} ${y2 - middle}, ${x2} ${y2}`}
              fill="none"
              stroke={COLORS[parent.lane % COLORS.length]}
              strokeWidth="2"
              opacity="0.92"
            />,
          ];
        });
      })}
      {visibleRows.map((row) => {
        const rowIndex = rowPosition.get(row.hash) ?? 0;
        const x = leftPadding + row.lane * laneSpacing;
        const y = rowIndex * ROW_HEIGHT + ROW_HEIGHT / 2;
        return (
          <g key={row.hash}>
            <circle cx={x} cy={y} r="7" fill="#24262b" stroke={COLORS[row.lane % COLORS.length]} strokeWidth="2.5" />
            <circle cx={x} cy={y} r="2.5" fill={COLORS[row.lane % COLORS.length]} />
          </g>
        );
      })}
    </svg>
  );
}
