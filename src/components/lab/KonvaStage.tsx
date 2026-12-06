import React, { useEffect, useRef } from 'react';
import Konva from 'konva';

export interface KonvaCanvasProps {
  logicalWidth: number;
  logicalHeight: number;
  className?: string;
  onBuildStage: (stage: Konva.Stage, layer: Konva.Layer) => (() => void) | void;
  deps?: unknown[];
}

/**
 * Responsive HiDPI Konva Stage wrapper.
 * Automatically scales logical coordinates (e.g. 540x240) cleanly to container width
 * so interactive draggable Konva nodes work smoothly across desktop & mobile viewports.
 */
export const KonvaCanvas: React.FC<KonvaCanvasProps> = ({
  logicalWidth,
  logicalHeight,
  className = '',
  onBuildStage,
  deps = [],
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const buildRef = useRef(onBuildStage);
  buildRef.current = onBuildStage;

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const measureWidth = () => Math.max(280, container.clientWidth || logicalWidth);
    const initialW = measureWidth();
    const scale0 = initialW / logicalWidth;

    const stage = new Konva.Stage({
      container,
      width: initialW,
      height: Math.round(logicalHeight * scale0),
      scaleX: scale0,
      scaleY: scale0,
    });

    const layer = new Konva.Layer();
    stage.add(layer);

    const cleanupInner = buildRef.current(stage, layer);
    layer.draw();

    const ro = new ResizeObserver((entries) => {
      const nextW = Math.max(280, entries[0]?.contentRect.width || measureWidth());
      const nextScale = nextW / logicalWidth;
      stage.width(nextW);
      stage.height(Math.round(logicalHeight * nextScale));
      stage.scale({ x: nextScale, y: nextScale });
      stage.batchDraw();
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      if (typeof cleanupInner === 'function') cleanupInner();
      stage.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logicalWidth, logicalHeight, ...deps]);

  return (
    <div
      ref={hostRef}
      className={`w-full overflow-hidden rounded-lg select-none touch-none ${className}`}
    />
  );
};
