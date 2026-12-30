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
  const step = value <= 10 ? 2 : value <= 30 ? 5 : value <= 100 ? 10 : 20;
  return Math.ceil(value / step) * step;
}

/** 轻量 SVG 折线图：按天展示累计新增 / 累计完成需求走势，自适应容器宽高铺满卡片，支持悬停辅助线与提示。 */
export default function RequirementLineChart({ data, height = 240, hidden }: Props) {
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

  const W = box.w || 640;
  const H = box.h || height;
  const PAD = { top: 16, right: 16, bottom: 30, left: 38 };
  const plotW = Math.max(10, W - PAD.left - PAD.right);
  const plotH = Math.max(10, H - PAD.top - PAD.bottom);

  // 在原始每日数据上累加，得到累计新增 / 累计完成
  let accCreated = 0;
  let accCompleted = 0;
  const rows = data.map((d) => {
    accCreated += d.created;
    accCompleted += d.completed;
    return { date: d.date, created: accCreated, completed: accCompleted };
  });

  const maxVal = Math.max(
    1,
    ...rows.map((d) => Math.max(showCreated ? d.created : 0, showCompleted ? d.completed : 0)),
  );
  const yMax = niceMax(maxVal);
  const stepX = rows.length > 1 ? plotW / (rows.length - 1) : 0;
  const xOf = (i: number) => (rows.length > 1 ? PAD.left + stepX * i : PAD.left + plotW / 2);
  const yOf = (v: number) => PAD.top + plotH - (v / yMax) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const pointsOf = (key: 'created' | 'completed') =>
    rows.map((d, i) => `${xOf(i).toFixed(2)},${yOf(d[key]).toFixed(2)}`).join(' ');

  const areaOf = (key: 'created' | 'completed') => {
    if (rows.length === 0) return '';
    const line = rows.map((d, i) => `${xOf(i).toFixed(2)},${yOf(d[key]).toFixed(2)}`).join(' L ');
    const base = PAD.top + plotH;
    return `M ${xOf(0).toFixed(2)},${base} L ${line} L ${xOf(rows.length - 1).toFixed(2)},${base} Z`;
  };

  const handleMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (rows.length === 0) return;
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || stepX <= 0) return;
    const x = event.clientX - rect.left;
    const idx = Math.min(rows.length - 1, Math.max(0, Math.round((x - PAD.left) / stepX)));
    const point = rows[idx];
    const pos = placeChartTip(wrapRef.current, event.clientX, event.clientY);
    if (!pos) return;
    const tipRows = [
      ...(showCreated ? [{ color: '#2f6fed', label: '累计新增', value: `${point.created} 条` }] : []),
      ...(showCompleted ? [{ color: '#22c07a', label: '累计完成', value: `${point.completed} 条` }] : []),
    ];
    setHover({
      i: idx,
      tip: {
        ...pos,
        title: point.date,
        rows: tipRows,
      },
    });
  };

  const activePoint = hover ? rows[hover.i] : null;

  return (
    <div className="chart-wrap" ref={wrapRef}>
      {box.w > 0 && (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          width={W}
          height={H}
          role="img"
          aria-label="需求累计吞吐折线图"
          onPointerMove={handleMove}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            <linearGradient id="lineAreaCreated" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2f6fed" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#2f6fed" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="lineAreaCompleted" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22c07a" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#22c07a" stopOpacity="0" />
            </linearGradient>
          </defs>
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
          {rows.length > 1 && (
            <>
              {showCreated && (
                <>
                  <path d={areaOf('created')} fill="url(#lineAreaCreated)" />
                  <polyline
                    points={pointsOf('created')}
                    fill="none"
                    stroke="#2f6fed"
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                </>
              )}
              {showCompleted && (
                <>
                  <path d={areaOf('completed')} fill="url(#lineAreaCompleted)" />
                  <polyline
                    points={pointsOf('completed')}
                    fill="none"
                    stroke="#22c07a"
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                </>
              )}
            </>
          )}
          {hover && activePoint && (
            <line
              className="chart-guide-line"
              x1={Math.round(xOf(hover.i)) + 0.5}
              x2={Math.round(xOf(hover.i)) + 0.5}
              y1={PAD.top}
              y2={PAD.top + plotH}
            />
          )}
          {rows.map((d, i) => {
            const showLabel = rows.length <= 10 || i % 2 === 0 || i === rows.length - 1;
            const active = hover !== null && hover.i === i;
            const px = Math.round(xOf(i));
            const pyCreated = Math.round(yOf(d.created));
            const pyCompleted = Math.round(yOf(d.completed));
            return (
              <g key={d.date}>
                {showLabel && (
                  <text
                    className={`chart-axis-text${active ? ' active' : ''}`}
                    x={px}
                    y={H - 9}
                    textAnchor="middle"
                    fontSize={11}
                  >
                    {d.date.slice(5)}
                  </text>
                )}
                {showCreated && (
                  <circle
                    className="chart-dot"
                    cx={px}
                    cy={pyCreated}
                    r={active ? 4.5 : 3}
                    fill="#2f6fed"
                    stroke="var(--surface)"
                    strokeWidth={active ? 2 : 1.5}
                  />
                )}
                {showCompleted && (
                  <circle
                    className="chart-dot"
                    cx={px}
                    cy={pyCompleted}
                    r={active ? 4.5 : 3}
                    fill="#22c07a"
                    stroke="var(--surface)"
                    strokeWidth={active ? 2 : 1.5}
                  />
                )}
              </g>
            );
          })}
          {hover && activePoint && (
            <g pointerEvents="none">
              {showCreated && (
                <>
                  <circle
                    cx={Math.round(xOf(hover.i))}
                    cy={Math.round(yOf(activePoint.created))}
                    r={8}
                    fill="#2f6fed"
                    opacity={0.18}
                  />
                  <circle
                    cx={Math.round(xOf(hover.i))}
                    cy={Math.round(yOf(activePoint.created))}
                    r={5}
                    fill="#2f6fed"
                    stroke="var(--surface)"
                    strokeWidth={2}
                  />
                </>
              )}
              {showCompleted && (
                <>
                  <circle
                    cx={Math.round(xOf(hover.i))}
                    cy={Math.round(yOf(activePoint.completed))}
                    r={8}
                    fill="#22c07a"
                    opacity={0.18}
                  />
                  <circle
                    cx={Math.round(xOf(hover.i))}
                    cy={Math.round(yOf(activePoint.completed))}
                    r={5}
                    fill="#22c07a"
                    stroke="var(--surface)"
                    strokeWidth={2}
                  />
                </>
              )}
            </g>
          )}
          <line className="chart-axis-line" x1={PAD.left} x2={W - PAD.right} y1={PAD.top + plotH + 0.5} y2={PAD.top + plotH + 0.5} />
        </svg>
      )}
      <ChartTip tip={hover?.tip ?? null} />
    </div>
  );
}
