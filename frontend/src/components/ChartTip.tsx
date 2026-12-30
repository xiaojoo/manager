import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface ChartTipRow {
  color?: string;
  label: string;
  value: string;
}

export interface ChartTipData {
  x: number;
  y: number;
  title: string;
  rows?: ChartTipRow[];
  note?: ReactNode;
}

/**
 * 将鼠标位置换算为视口坐标，并把提示框限制在视口左右范围内。
 * 配合 `.chart-tip` 的 fixed 定位使用，可避免被卡片/相邻卡片的层叠上下文遮挡。
 */
export function placeChartTip(
  wrap: HTMLElement | null,
  clientX: number,
  clientY: number,
  half = 92,
): { x: number; y: number } | null {
  if (!wrap) return null;
  const vw = window.innerWidth;
  const bound = Math.max(40, Math.min(half, vw / 2));
  const maxX = Math.max(bound, vw - bound);
  return {
    x: Math.min(Math.max(clientX, bound), maxX),
    y: Math.max(clientY, 0),
  };
}

/** 统一的图表悬停提示框（深色浮层，跟随鼠标，靠近顶部时自动翻转到下方）。 */
export default function ChartTip({ tip }: { tip: ChartTipData | null }) {
  if (!tip) return null;
  return createPortal(
    <div
      className={`chart-tip${tip.y < 96 ? ' below' : ''}`}
      style={{ left: tip.x, top: tip.y }}
      role="tooltip"
    >
      <div className="chart-tip-title">{tip.title}</div>
      {tip.rows?.map((row) => (
        <div className="chart-tip-row" key={row.label}>
          {row.color ? <i className="chart-tip-dot" style={{ background: row.color }} /> : <i className="chart-tip-dot empty" />}
          <span className="chart-tip-label">{row.label}</span>
          <b className="chart-tip-val">{row.value}</b>
        </div>
      ))}
      {tip.note && <div className="chart-tip-note">{tip.note}</div>}
    </div>,
    document.body,
  );
}
