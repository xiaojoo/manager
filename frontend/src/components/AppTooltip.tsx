import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';

type Placement = 'top' | 'bottom' | 'right';

interface TooltipState {
  text: string;
  anchor: HTMLElement;
}

interface TooltipCoords {
  left: number;
  top: number;
  placement: Placement;
  arrowX: number;
}

const SHOW_DELAY = 90;
const GAP = 8;
const MARGIN = 8;
const MAX_WIDTH = 280;

function findCandidate(
  target: EventTarget | null,
): { el: HTMLElement; text: string; native: boolean } | null {
  if (!(target instanceof Element)) return null;
  if (target.closest('.app-tooltip')) return null;
  // 下拉选择框输入区域不显示任何悬停气泡，同时清理选项/当前值自带的 title 防止原生气泡
  const selectEl = target.closest<HTMLElement>('.ant-select');
  if (selectEl) {
    selectEl.querySelectorAll<HTMLElement>('[title]').forEach((el) => el.removeAttribute('title'));
    return null;
  }
  // 表单标题（含必填星号）不显示任何悬停气泡，同时清理 AntD 动态生成的 title
  const formLabel = target.closest<HTMLElement>('.ant-form-item-label');
  if (formLabel) {
    formLabel.querySelectorAll<HTMLElement>('[title]').forEach((el) => el.removeAttribute('title'));
    formLabel.removeAttribute('title');
    return null;
  }
  // 表头列标题不显示任何悬停气泡，仅保留单元格内容的气泡
  const tableHead = target.closest<HTMLElement>('.ant-table-thead th');
  if (tableHead) {
    tableHead.querySelectorAll<HTMLElement>('[title]').forEach((el) => el.removeAttribute('title'));
    tableHead.removeAttribute('title');
    return null;
  }
  // 分页器不显示任何悬停气泡（同时清理分页按钮自带的 title 防止原生提示）
  const pagination = target.closest<HTMLElement>('.ant-pagination');
  if (pagination) {
    pagination.querySelectorAll<HTMLElement>('[title]').forEach((el) => el.removeAttribute('title'));
    pagination.removeAttribute('title');
    return null;
  }
  // 需求收件箱顶部视角切换标签（Segmented）不显示任何悬停气泡
  const segmented = target.closest<HTMLElement>('.ant-segmented, .req-scope-row');
  if (segmented) {
    segmented.querySelectorAll<HTMLElement>('[title]').forEach((el) => el.removeAttribute('title'));
    segmented.removeAttribute('title');
    return null;
  }
  // 下拉框选项自带的 title 仅用于文本溢出提示，不显示任何气泡（同时移除 title 防止浏览器原生提示）
  if (target.closest('.ant-select-dropdown')) {
    target.closest<HTMLElement>('[title]')?.removeAttribute('title');
    return null;
  }
  // 下拉框展开期间不显示页面气泡，避免鼠标移入选项时误触发标签或控件提示
  if (document.querySelector('.ant-select-dropdown:not(.ant-select-dropdown-hidden)')) return null;
  const tipEl = target.closest<HTMLElement>('[data-tip]');
  const titled = target.closest<HTMLElement>('[title]');
  const tipText = tipEl ? (tipEl.getAttribute('data-tip') ?? '').trim() : '';
  const titleText = titled ? (titled.getAttribute('title') ?? '').trim() : '';
  // 兜底接管组件库/运行时动态生成的 title：若它比外层 data-tip 更贴近指针，优先使用它
  if (tipEl && tipText && titled && titleText && tipEl !== titled && tipEl.contains(titled)) {
    return { el: titled, text: titleText, native: true };
  }
  if (tipEl && tipText) return { el: tipEl, text: tipText, native: false };
  if (titled && titleText) return { el: titled, text: titleText, native: true };
  return null;
}

/** 全站统一自绘气泡：悬停或键盘聚焦到 [data-tip] / 动态 title 时显示，Portal 到 body 避免被容器裁切。 */
export default function AppTooltip() {
  const [tip, setTip] = useState<TooltipState | null>(null);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);
  const bubbleRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let timer: number | null = null;
    let activeEl: HTMLElement | null = null;
    let nativeRec: { el: HTMLElement; title: string } | null = null;

    const clearTimer = () => {
      if (timer != null) {
        window.clearTimeout(timer);
        timer = null;
      }
    };

    const restoreNative = () => {
      if (!nativeRec) return;
      const { el, title } = nativeRec;
      nativeRec = null;
      if (!el.isConnected) return;
      if (el.getAttribute('data-tip-auto') === '1') {
        el.removeAttribute('data-tip-auto');
        el.removeAttribute('data-tip');
      }
      if (!el.hasAttribute('title')) el.setAttribute('title', title);
    };

    const dismiss = () => {
      clearTimer();
      restoreNative();
      activeEl = null;
      setTip(null);
      setCoords(null);
    };

    const captureNative = (el: HTMLElement, text: string) => {
      nativeRec = { el, title: text };
      el.removeAttribute('title');
      el.setAttribute('data-tip-auto', '1');
      el.setAttribute('data-tip', text);
    };

    const show = (el: HTMLElement, text: string, native: boolean) => {
      clearTimer();
      restoreNative();
      activeEl = el;
      if (native) captureNative(el, text);
      setTip(null);
      setCoords(null);
      timer = window.setTimeout(() => {
        timer = null;
        if (!el.isConnected) return;
        setTip({ text, anchor: el });
      }, SHOW_DELAY);
    };

    const onPointerOver = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const found = findCandidate(event.target);
      if (!found) {
        if (activeEl && !(event.target instanceof Node && activeEl.contains(event.target))) {
          dismiss();
        }
        return;
      }
      if (found.el === activeEl) return;
      show(found.el, found.text, found.native);
    };

    const onPointerOut = (event: PointerEvent) => {
      if (!activeEl) return;
      if (event.target instanceof Node && event.target !== activeEl && !activeEl.contains(event.target)) return;
      const related = event.relatedTarget;
      if (related instanceof Node && activeEl.contains(related)) return;
      dismiss();
    };

    const onFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (target.closest('.ant-select, .ant-select-dropdown, .ant-form-item-label')) return;
      if (!target.matches(':focus-visible')) return;
      const tipEl = target.closest<HTMLElement>('[data-tip]');
      if (!tipEl) return;
      const text = (tipEl.getAttribute('data-tip') ?? '').trim();
      if (!text) return;
      clearTimer();
      restoreNative();
      activeEl = tipEl;
      setCoords(null);
      setTip({ text, anchor: tipEl });
    };

    const onFocusOut = (event: FocusEvent) => {
      if (!activeEl) return;
      if (!(event.target instanceof Node) || (event.target !== activeEl && !activeEl.contains(event.target))) return;
      const related = event.relatedTarget;
      if (related instanceof Node && activeEl.contains(related)) return;
      dismiss();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };

    const onDismiss = () => dismiss();

    document.addEventListener('pointerover', onPointerOver, true);
    document.addEventListener('pointerout', onPointerOut, true);
    document.addEventListener('pointerdown', onDismiss, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onDismiss, true);
    window.addEventListener('wheel', onDismiss, { capture: true, passive: true });
    window.addEventListener('resize', onDismiss);
    return () => {
      document.removeEventListener('pointerover', onPointerOver, true);
      document.removeEventListener('pointerout', onPointerOut, true);
      document.removeEventListener('pointerdown', onDismiss, true);
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onDismiss, true);
      window.removeEventListener('wheel', onDismiss, true);
      window.removeEventListener('resize', onDismiss);
      clearTimer();
      restoreNative();
    };
  }, []);

  useLayoutEffect(() => {
    if (!tip || !bubbleRef.current) return;
    const bubble = bubbleRef.current;
    const rect = tip.anchor.getBoundingClientRect();
    // AntD 表格省略单元格的 title 挂在 td 上，其高度包含行内上下留白；纵向定位改用文字实际范围，避免气泡离行文字过远
    let anchorTop = rect.top;
    let anchorBottom = rect.bottom;
    if (tip.anchor.matches('td.ant-table-cell-ellipsis, th.ant-table-cell-ellipsis')) {
      const range = document.createRange();
      range.selectNodeContents(tip.anchor);
      const textRect = range.getBoundingClientRect();
      if (textRect.height > 0) {
        anchorTop = textRect.top;
        anchorBottom = textRect.bottom;
      }
    }
    const bw = bubble.offsetWidth;
    const bh = bubble.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (tip.anchor.getAttribute('data-tip-placement') === 'right') {
      const rightLeft = rect.right + GAP;
      if (rightLeft + bw <= vw - MARGIN) {
        setCoords({
          left: Math.round(rightLeft),
          top: Math.round(Math.max(MARGIN, Math.min(rect.top + rect.height / 2 - bh / 2, vh - bh - MARGIN))),
          placement: 'right',
          arrowX: 0,
        });
        return;
      }
    }
    let placement: Placement = 'top';
    let top = anchorTop - bh - GAP;
    if (top < MARGIN) {
      placement = 'bottom';
      top = anchorBottom + GAP;
      if (top + bh > vh - MARGIN) {
        const topSpace = anchorTop - MARGIN;
        const bottomSpace = vh - anchorBottom - MARGIN;
        if (topSpace >= bottomSpace) {
          placement = 'top';
          top = Math.max(MARGIN, anchorTop - bh - GAP);
        } else {
          placement = 'bottom';
          top = Math.min(vh - bh - MARGIN, anchorBottom + GAP);
        }
      }
    }
    const left = Math.max(MARGIN, Math.min(rect.left + rect.width / 2 - bw / 2, vw - bw - MARGIN));
    const arrowX = Math.max(12, Math.min(bw - 12, rect.left + rect.width / 2 - left));
    setCoords({ left: Math.round(left), top: Math.round(top), placement, arrowX: Math.round(arrowX) });
  }, [tip]);

  if (!tip) return null;
  const style = {
    left: coords?.left ?? 0,
    top: coords?.top ?? 0,
    maxWidth: MAX_WIDTH,
    visibility: coords ? 'visible' : 'hidden',
    '--arrow-x': `${coords?.arrowX ?? 0}px`,
  } as CSSProperties;

  return createPortal(
    <div
      ref={bubbleRef}
      className="app-tooltip"
      role="tooltip"
      data-placement={coords?.placement ?? 'top'}
      style={style}
    >
      {tip.text}
    </div>,
    document.body,
  );
}