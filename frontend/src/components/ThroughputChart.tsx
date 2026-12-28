import type { DailyPoint } from '../api/types';

interface Props {
  data: DailyPoint[];
  height?: number;
}

function niceMax(value: number): number {
  if (value <= 4) return 4;
  const step = value <= 10 ? 2 : value <= 30 ? 5 : 10;
  return Math.ceil(value / step) * step;
}

/** 轻量 SVG 分组柱状图：按天展示新增 / 完成需求数（带原生 hover 提示，不引入图表库）。 */
export default function ThroughputChart({ data, height = 280 }: Props) {
  const W = 760;
  const H = height;
  const PAD = { top: 14, right: 14, bottom: 30, left: 36 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const maxVal = Math.max(1, ...data.map((d) => Math.max(d.created, d.completed)));
  const yMax = niceMax(maxVal);
  const groupW = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.min(14, Math.max(4, groupW * 0.26));
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label="需求吞吐趋势图">
        {ticks.map((t) => {
          const y = PAD.top + plotH - t * plotH;
          const value = Math.round(yMax * t);
          return (
            <g key={t}>
              <line className="chart-grid-line" x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} strokeWidth={1} />
              <text className="chart-axis-text" x={PAD.left - 8} y={y + 3} textAnchor="end" fontSize={10}>
                {value}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const cx = PAD.left + groupW * (i + 0.5);
          const createdH = (d.created / yMax) * plotH;
          const completedH = (d.completed / yMax) * plotH;
          const showLabel = data.length <= 14 || i % 3 === 0 || i === data.length - 1;
          return (
            <g key={d.date}>
              <title>{`${d.date}：新增 ${d.created} 条，完成 ${d.completed} 条`}</title>
              <rect
                x={cx - barW - 1}
                y={PAD.top + plotH - createdH}
                width={barW}
                height={Math.max(createdH, d.created > 0 ? 1.5 : 0)}
                rx={3}
                fill="#2f6fed"
                opacity={0.9}
              />
              <rect
                x={cx + 1}
                y={PAD.top + plotH - completedH}
                width={barW}
                height={Math.max(completedH, d.completed > 0 ? 1.5 : 0)}
                rx={3}
                fill="#22c07a"
                opacity={0.9}
              />
              {showLabel && (
                <text className="chart-axis-text" x={cx} y={H - 8} textAnchor="middle" fontSize={10}>
                  {d.date.slice(5)}
                </text>
              )}
            </g>
          );
        })}
        <line className="chart-axis-line" x1={PAD.left} x2={W - PAD.right} y1={PAD.top + plotH} y2={PAD.top + plotH} />
      </svg>
    </div>
  );
}