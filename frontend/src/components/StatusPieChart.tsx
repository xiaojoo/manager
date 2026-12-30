import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import ChartTip, { placeChartTip, type ChartTipData } from './ChartTip';

export interface PieSlice {
  key: string;
  label: string;
  color: string;
  count: number;
}

interface Props {
  slices: PieSlice[];
  total: number;
  centerLabel?: string;
  /** compact：小尺寸环形图 + 可换行紧凑图例，用于卡片内并排的第二张饼图 */
  variant?: 'default' | 'compact';
}

/** 轻量 SVG 环形饼图：按状态展示需求占比与图例（不引入图表库），支持扇区与图例联动悬停提示。 */
export default function StatusPieChart({ slices, total, centerLabel = '需求总数', variant = 'default' }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const visualRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const [tip, setTip] = useState<ChartTipData | null>(null);
  const [size, setSize] = useState(104);
  // 图例点击可隐藏 / 显示对应扇区
  const [hiddenKeys, setHiddenKeys] = useState<string[]>([]);

  useEffect(() => {
    const el = visualRef.current;
    if (!el) return undefined;
    const measure = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setSize((prev) => (prev === w ? prev : w));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const allData = slices.filter((s) => s.count > 0);
  const data = allData.filter((s) => !hiddenKeys.includes(s.key));
  const visibleTotal = data.reduce((sum, s) => sum + s.count, 0);
  const overallTotal = Math.max(1, allData.reduce((sum, s) => sum + s.count, 0));
  const safeTotal = Math.max(1, visibleTotal);
  const hasHidden = data.length !== allData.length;
  // 按容器真实像素尺寸绘制，避免 viewBox 缩放导致环形与文字发虚
  const S = size;
  const center = S / 2;
  const R = S * 0.39;
  const C = 2 * Math.PI * R;
  const strokeW = S * 0.15;
  const activeStrokeW = S * 0.18;
  const gap = data.length > 1 ? S * 0.015 : 0;
  const activeSlice = active ? data.find((s) => s.key === active) ?? null : null;

  const showTip = (slice: PieSlice, event: ReactPointerEvent) => {
    const pos = placeChartTip(wrapRef.current, event.clientX, event.clientY);
    if (!pos) return;
    setActive(slice.key);
    setTip({
      ...pos,
      title: slice.label,
      rows: [
        { color: slice.color, label: '需求数', value: `${slice.count} 条` },
        { label: '占比', value: `${Math.round((slice.count / safeTotal) * 100)}%` },
      ],
    });
  };

  const clear = () => {
    setActive(null);
    setTip(null);
  };

  const toggleSlice = (key: string) => {
    setHiddenKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
    setActive(null);
    setTip(null);
  };

  const centerValue = activeSlice ? activeSlice.count : hasHidden ? visibleTotal : total;
  const centerText = activeSlice ? activeSlice.label : hasHidden ? '显示合计' : centerLabel;

  let offset = 0;

  return (
    <div
      className={`pie-chart${variant === 'compact' ? ' compact' : ''}`}
      ref={wrapRef}
      onPointerLeave={clear}
    >
      <div className="pie-chart-visual" ref={visualRef}>
        <svg
          viewBox={`0 0 ${S} ${S}`}
          width={S}
          height={S}
          role="img"
          aria-label="需求分布饼图"
          shapeRendering="geometricPrecision"
        >
          <circle
            className="pie-track"
            cx={center}
            cy={center}
            r={R}
            fill="none"
            strokeWidth={strokeW}
          />
          {data.length > 0 && data.map((slice) => {
            const len = (slice.count / safeTotal) * C;
            const dash = Math.max(0.5, len - gap);
            const isActive = active === slice.key;
            const dim = active !== null && !isActive;
            const el = (
              <circle
                key={slice.key}
                className={`pie-slice${isActive ? ' active' : ''}`}
                cx={center}
                cy={center}
                r={R}
                fill="none"
                stroke={slice.color}
                strokeWidth={isActive ? activeStrokeW : strokeW}
                strokeDasharray={`${dash} ${C - dash}`}
                strokeDashoffset={-offset}
                opacity={dim ? 0.3 : 1}
                transform={`rotate(-90 ${center} ${center})`}
                onPointerEnter={(event) => showTip(slice, event)}
                onPointerMove={(event) => showTip(slice, event)}
                onClick={() => setActive(slice.key)}
              />
            );
            offset += len;
            return el;
          })}
        </svg>
        <div className="pie-center">
          <strong>{centerValue}</strong>
          <span>{data.length === 0 ? '已全部隐藏' : centerText}</span>
        </div>
      </div>
      <div className="pie-legend">
        {allData.length === 0 ? (
          <span className="muted">暂无需求</span>
        ) : (
          allData.map((slice) => {
            const isHidden = hiddenKeys.includes(slice.key);
            const isActive = !isHidden && active === slice.key;
            // 占比始终按全部数据计算，隐藏其余项时数值保持稳定
            const slicePct = Math.round((slice.count / overallTotal) * 100);
            return (
              <div
                className={`pie-legend-row${isActive ? ' active' : ''}${
                  isHidden ? ' off' : active !== null && !isActive ? ' dim' : ''
                }`}
                key={slice.key}
                role="button"
                tabIndex={0}
                aria-pressed={!isHidden}
                aria-label={`${slice.label}，点击${isHidden ? '显示' : '隐藏'}该数据`}
                onClick={() => toggleSlice(slice.key)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    toggleSlice(slice.key);
                  }
                }}
                onPointerEnter={() => {
                  if (isHidden) return;
                  setActive(slice.key);
                  setTip(null);
                }}
                onPointerLeave={() => {
                  if (!isHidden) setActive(null);
                }}
              >
                <i
                  className="pie-legend-dot"
                  style={{ background: isHidden ? 'var(--ink3)' : slice.color }}
                />
                <span className="pie-legend-name">{slice.label}</span>
                <span className="pie-legend-count">{slice.count}</span>
                <span className="pie-legend-pct">{slicePct}%</span>
              </div>
            );
          })
        )}
      </div>
      <ChartTip tip={tip} />
    </div>
  );
}
