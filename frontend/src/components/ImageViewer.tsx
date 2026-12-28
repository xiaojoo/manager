import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  CloseOutlined,
  DownloadOutlined,
  RotateRightOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
} from '@ant-design/icons';

interface Props {
  open: boolean;
  src: string;
  title: string;
  onClose: () => void;
  onDownload?: () => void;
}

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(value.toFixed(2))));
}

export default function ImageViewer({ open, src, title, onClose, onDownload }: Props) {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragState = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number } | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
    setDragging(false);
    dragState.current = null;
  }, [open, src]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (zoom <= 1.01) {
      setPan((prev) => (prev.x === 0 && prev.y === 0 ? prev : { x: 0, y: 0 }));
    }
  }, [zoom]);

  useEffect(() => {
    if (!open) return undefined;
    const el = rootRef.current;
    if (!el) return undefined;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
      setZoom((prev) => clampZoom(prev * factor));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [open]);

  if (!open) return null;

  const zoomIn = () => setZoom((prev) => clampZoom(prev * 1.25));
  const zoomOut = () => setZoom((prev) => clampZoom(prev / 1.25));
  const reset = () => {
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
  };
  const rotate = () => {
    setRotation((prev) => (prev + 90) % 360);
    setPan({ x: 0, y: 0 });
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLImageElement>) => {
    if (zoom <= 1.01 || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragState.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: pan.x,
      originY: pan.y,
    };
    setDragging(true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLImageElement>) => {
    const state = dragState.current;
    if (!state || state.pointerId !== event.pointerId) return;
    setPan({
      x: state.originX + (event.clientX - state.startX),
      y: state.originY + (event.clientY - state.startY),
    });
  };

  const endDrag = (event: ReactPointerEvent<HTMLImageElement>) => {
    const state = dragState.current;
    if (!state || state.pointerId !== event.pointerId) return;
    dragState.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const rotated = rotation % 180 !== 0;
  const imageStyle = {
    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`,
    maxWidth: rotated ? 'calc(100vh - 150px)' : '100%',
    maxHeight: rotated ? 'calc(100vw - 64px)' : '100%',
  };

  return createPortal(
    <div
      ref={rootRef}
      className="image-viewer"
      role="dialog"
      aria-modal="true"
      aria-label={`${title} 图片预览`}
    >
      <div className="image-viewer-top">
        <span className="image-viewer-title" title={title}>{title}</span>
        <button type="button" className="image-viewer-btn" aria-label="缩小" disabled={zoom <= MIN_ZOOM} onClick={zoomOut}>
          <ZoomOutOutlined />
        </button>
        <span className="image-viewer-zoom">{Math.round(zoom * 100)}%</span>
        <button type="button" className="image-viewer-btn" aria-label="放大" disabled={zoom >= MAX_ZOOM} onClick={zoomIn}>
          <ZoomInOutlined />
        </button>
        <button type="button" className="image-viewer-btn" aria-label="旋转" onClick={rotate}>
          <RotateRightOutlined />
        </button>
        <button type="button" className="image-viewer-text-btn" onClick={reset}>
          适应窗口
        </button>
        {onDownload && (
          <button type="button" className="image-viewer-btn" aria-label="下载图片" onClick={onDownload}>
            <DownloadOutlined />
          </button>
        )}
        <button type="button" className="image-viewer-btn" aria-label="关闭图片预览" onClick={onClose}>
          <CloseOutlined />
        </button>
      </div>
      <div
        className="image-viewer-stage"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <img
          className={`image-viewer-image${dragging ? ' dragging' : ''}`}
          src={src}
          alt={title}
          draggable={false}
          style={imageStyle}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onDoubleClick={() => {
            if (zoom === 1) {
              setZoom(2);
            } else {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }
          }}
        />
      </div>
    </div>,
    document.body,
  );
}