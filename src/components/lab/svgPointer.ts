import type React from 'react';

export function getSvgCoords(
  svg: SVGSVGElement | null,
  clientX: number,
  clientY: number,
  viewBoxWidth: number,
  viewBoxHeight: number
): { x: number; y: number } {
  if (!svg) return { x: 0, y: 0 };
  const rect = svg.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
  return {
    x: ((clientX - rect.left) / rect.width) * viewBoxWidth,
    y: ((clientY - rect.top) / rect.height) * viewBoxHeight,
  };
}

export function startSvgDrag(
  e: React.PointerEvent<Element>,
  onMove: (clientX: number, clientY: number) => void
): void {
  e.preventDefault();
  e.stopPropagation();
  const target = e.currentTarget;
  try {
    target.setPointerCapture(e.pointerId);
  } catch {
    // Ignore if synthetic event
  }
  onMove(e.clientX, e.clientY);
}
