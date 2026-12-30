import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { DailyPoint } from '../api/types';
import ChartTip, { placeChartTip, type ChartTipData } from './ChartTip';

interface Props {
  data: DailyPoint[];
  height?: number;
  /** 隐藏指定系列（由卡片右上角图例点击控制） */
  hidden?: { created?: boolean; completed?: boolean };
}

function niceMax(value: number): number {
  if (value <= 4) return 4;
  const step = value <= 10 ? 2 : value <= 30 ? 5 : 10;
  return Math.ceil(value / step) * step;
}

/** 轻量 SVG 分组柱状图：按天展示新增 / 完成需求数，自适应容器宽高铺满卡片，支持悬停高亮与提示。 */
export default function ThroughputChart({ data, height = 280, hidden }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState<{ i: number; tip: ChartTipData } | null>(null);
  const showCreated = !hidden?.created;
  const showCompleted = !hidden?.completed;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width);
      const h = Math.round(r.height);
      setBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = box.w || 760;
  const H = box.h || height;
  const PAD = { top: 14, right: 16, bottom: 30, left: 36 };
  const plotW = Math.max(10, W - PAD.left - PAD.right);
  const plotH = Math.max(10, H - PAD.top - PAD.bottom);
  const maxVal = Math.max(
    1,
    ...data.map((d) => Math.max(showCreated ? d.created : 0, showCompleted ? d.completed : 0)),
  );
  const yMax = niceMax(maxVal);
  const groupW = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.round(Math.min(18, Math.max(4, groupW * 0.24)));
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const handleMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (data.length === 0) return;
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = event.clientX - rect.left;
    const idx = Math.min(data.length - 1, Math.max(0, Math.floor((x - PAD.left) / groupW)));
    const point = data[idx];
    const pos = placeChartTip(wrapRef.current, event.clientX, event.clientY);
    if (!pos) return;
    const rows = [
      ...(showCreated ? [{ color: '#2f6fed', label: '新增', value: `${point.created} 条` }] : []),
      ...(showCompleted ? [{ color: '#22c07a', label: '完成', value: `${point.completed} 条` }] : []),
    ];
    setHover({
      i: idx,
      tip: {
        ...pos,
        title: point.date,
        rows,
      },
    });
  };

  return (
    <div className="chart-wrap" ref={wrapRef}>
      {box.w > 0 && (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          role="img"
          aria-label="需求吞吐趋势图"
          onPointerMove={handleMove}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((t) => {
            const y = PAD.top + plotH - t * plotH;
            const value = Math.round(yMax * t);
            const lineY = Math.round(y) + 0.5;
            return (
              <g key={t}>
                <line className="chart-grid-line" x1={PAD.left} x2={W - PAD.right} y1={lineY} y2={lineY} strokeWidth={1} />
                <text className="chart-axis-text" x={PAD.left - 8} y={Math.round(y) + 4} textAnchor="end" fontSize={11}>
                  {value}
                </text>
              </g>
            );
          })}
          {hover && (
            <rect
              className="chart-hover-band"
              x={Math.round(PAD.left + groupW * hover.i + Math.min(2, groupW * 0.1))}
              y={PAD.top}
              width={Math.max(2, Math.round(groupW - Math.min(4, groupW * 0.2)))}
              height={plotH}
              rx={6}
            />
          )}
          {data.map((d, i) => {
            const cx = PAD.left + groupW * (i + 0.5);
            const createdH = (d.created / yMax) * plotH;
            const completedH = (d.completed / yMax) * plotH;
            const showLabel = data.length <= 14 || i % 3 === 0 || i === data.length - 1;
            const dim = hover !== null && hover.i !== i;
            const active = hover !== null && hover.i === i;
            const createdBarH = d.created > 0 ? Math.max(1, Math.round(createdH)) : 0;
            const completedBarH = d.completed > 0 ? Math.max(1, Math.round(completedH)) : 0;
            const baseY = PAD.top + plotH;
            const leftX = Math.round(cx - barW - 1);
            const rightX = Math.round(cx + 1);
            return (
              <g key={d.date}>
                {showCreated && (
                  <rect
                    className="chart-bar"
                    x={leftX}
                    y={baseY - createdBarH}
                    width={barW}
                    height={createdBarH}
                    rx={3}
                    fill="#2f6fed"
                    opacity={dim ? 0.3 : active ? 1 : 0.9}
                  />
                )}
                {showCompleted && (
                  <rect
                    className="chart-bar"
                    x={rightX}
                    y={baseY - completedBarH}
                    width={barW}
                    height={completedBarH}
                    rx={3}
                    fill="#22c07a"
                    opacity={dim ? 0.3 : active ? 1 : 0.9}
                  />
                )}
                {showLabel && (
                  <text
                    className={`chart-axis-text${active ? ' active' : ''}`}
                    x={Math.round(cx)}
                    y={H - 9}
                    textAnchor="middle"
                    fontSize={11}
                  >
                    {d.date.slice(5)}
                  </text>
                )}
              </g>
            );
          })}
          <line className="chart-axis-line" x1={PAD.left} x2={W - PAD.right} y1={PAD.top + plotH + 0.5} y2={PAD.top + plotH + 0.5} />
        </svg>
      )}
      <ChartTip tip={hover?.tip ?? null} />
    </div>
  );
}
