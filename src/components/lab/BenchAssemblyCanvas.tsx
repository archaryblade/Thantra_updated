import React, { useMemo, useRef } from 'react';
import Konva from 'konva';
import type { WorkbenchApparatusItem } from '../../lib/labWorkbenchDefs.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import { KonvaCanvas } from './KonvaStage.tsx';

export interface BenchSlotRect {
  item: WorkbenchApparatusItem;
  x: number;
  y: number;
  w: number;
  h: number;
}

const LOGICAL_W = 960;
const LOGICAL_H = 460;

/**
 * Computes clean, non-overlapping spatial drop zones on the 960x460 wooden workbench
 * based on each instrument's physical role (balances left, main rig center, heat/reagents right).
 */
export function computeBenchSlotRects(apparatus: WorkbenchApparatusItem[]): BenchSlotRect[] {
  const n = apparatus.length;
  if (n === 0) return [];

  // Role-weighted horizontal ordering so balances/gauges sit left, core vessels center, burners/reagents right
  const roleRank = (item: WorkbenchApparatusItem): number => {
    const s = item.name.toLowerCase();
    if (item.iconKind === 'balance' || s.includes('balance')) return 1;
    if (item.iconKind === 'gauge' && !s.includes('thermometer')) return 2;
    if (s.includes('jacket') || s.includes('stand') || item.iconKind === 'stand') return 3;
    if (s.includes('calorimeter') || item.iconKind === 'optics' || item.iconKind === 'electric') return 4;
    if (s.includes('thermometer') || s.includes('burette') || s.includes('pipette')) return 5;
    if (item.iconKind === 'glassware' || item.iconKind === 'specimen') return 6;
    if (item.iconKind === 'timer') return 7;
    if (item.iconKind === 'chemical' || s.includes('ice')) return 8;
    if (item.iconKind === 'burner') return 9;
    return 6;
  };

  const ordered = [...apparatus].sort((a, b) => roleRank(a) - roleRank(b));

  // Distribute nicely across [70 .. 890] in 1 row if <= 6, or 2 staggered depth rows if > 6
  const topRowCount = n > 6 ? Math.floor(n / 2) : 0;
  const frontRowCount = n - topRowCount;

  const rects: BenchSlotRect[] = [];
  const marginX = 56;
  const usableW = LOGICAL_W - marginX * 2;

  ordered.forEach((item, idx) => {
    const s = item.name.toLowerCase();
    const isTall =
      s.includes('thermometer') ||
      s.includes('burette') ||
      s.includes('pipette') ||
      s.includes('stand') ||
      s.includes('pendulum');

    if (idx < topRowCount) {
      // Back bench row (wall-side shelf / upper bench)
      const colW = usableW / Math.max(1, topRowCount);
      const w = Math.min(138, Math.max(106, colW - 22));
      const h = isTall ? 156 : 112;
      const cx = marginX + colW * (idx + 0.5);
      rects.push({
        item,
        x: Math.round(cx - w / 2),
        y: isTall ? 128 : 172,
        w: Math.round(w),
        h,
      });
    } else {
      // Front main wooden bench row
      const frontIdx = idx - topRowCount;
      const colW = usableW / Math.max(1, frontRowCount);
      const w = Math.min(168, Math.max(114, colW - 20));
      const h = isTall ? 175 : 128;
      const cx = marginX + colW * (frontIdx + 0.5);
      const baseY = topRowCount > 0 ? 276 : isTall ? 210 : 254;
      rects.push({
        item,
        x: Math.round(cx - w / 2),
        y: baseY,
        w: Math.round(w),
        h,
      });
    }
  });

  // Preserve original apparatus index order for consistent matching
  const byId = new Map(rects.map((r) => [r.item.id, r]));
  return apparatus.map((item) => byId.get(item.id)!);
}

function drawKonvaApparatusArt(
  group: Konva.Group,
  item: WorkbenchApparatusItem,
  w: number,
  h: number
): void {
  const s = item.name.toLowerCase();
  const cx = w / 2;
  const cy = h / 2;

  // 0a. Wooden block / Drawing board
  if (s.includes('wooden block') || s.includes('drawing board')) {
    group.add(
      new Konva.Line({
        points: [cx - 42, cy - 4, cx + 12, cy - 22, cx + 44, cy - 8, cx - 10, cy + 10],
        closed: true,
        fill: '#d97706',
        stroke: '#fde68a',
        strokeWidth: 1.5,
      }),
      new Konva.Line({
        points: [cx - 42, cy - 4, cx - 10, cy + 10, cx - 10, h - 22, cx - 42, h - 36],
        closed: true,
        fill: '#92400e',
        stroke: '#f59e0b',
        strokeWidth: 1.5,
      }),
      new Konva.Line({
        points: [cx - 10, cy + 10, cx + 44, cy - 8, cx + 44, h - 40, cx - 10, h - 22],
        closed: true,
        fill: '#b45309',
        stroke: '#f59e0b',
        strokeWidth: 1.5,
      }),
      new Konva.Line({
        points: [cx - 4, cy + 20, cx + 38, cy + 6],
        stroke: '#78350f',
        strokeWidth: 1.4,
      })
    );
    return;
  }

  // 0b. PVC tube / Hollow cylinder / Resonance tube
  if (s.includes('pvc') || s.includes('hollow cylinder') || s.includes('resonance tube')) {
    group.add(
      new Konva.Rect({
        x: cx - 26,
        y: cy - 28,
        width: 52,
        height: h - cy + 8,
        cornerRadius: [0, 0, 14, 14],
        fill: '#64748b',
        stroke: '#cbd5e1',
        strokeWidth: 2,
      }),
      new Konva.Ellipse({
        x: cx,
        y: cy - 28,
        radiusX: 26,
        radiusY: 10,
        fill: '#94a3b8',
        stroke: '#e2e8f0',
        strokeWidth: 1.8,
      }),
      new Konva.Ellipse({
        x: cx,
        y: cy - 28,
        radiusX: 16,
        radiusY: 6,
        fill: '#0f172a',
        stroke: '#475569',
        strokeWidth: 1.4,
      })
    );
    return;
  }

  // 0c. Metal sphere / Steel ball / Bob
  if (s.includes('metal sphere') || s.includes('steel ball') || s.includes('bob')) {
    if (s.includes('bob')) {
      group.add(
        new Konva.Line({
          points: [cx, 18, cx, cy - 18],
          stroke: '#fbbf24',
          strokeWidth: 2,
        })
      );
    }
    group.add(
      new Konva.Circle({
        x: cx,
        y: cy + 6,
        radius: 28,
        fillRadialGradientStartPoint: { x: -10, y: -10 },
        fillRadialGradientStartRadius: 2,
        fillRadialGradientEndPoint: { x: 0, y: 0 },
        fillRadialGradientEndRadius: 30,
        fillRadialGradientColorStops: [0, '#f8fafc', 0.45, '#94a3b8', 1, '#334155'],
        stroke: '#cbd5e1',
        strokeWidth: 1.8,
      }),
      new Konva.Ellipse({
        x: cx - 9,
        y: cy - 5,
        radiusX: 8,
        radiusY: 4.5,
        fill: '#ffffff',
        opacity: 0.55,
      })
    );
    return;
  }

  // 0d. Tuning fork / Rubber hammer
  if (s.includes('tuning fork')) {
    group.add(
      new Konva.Line({
        points: [cx - 14, 22, cx - 14, cy + 4, cx, cy + 16, cx + 14, cy + 4, cx + 14, 22],
        stroke: '#e2e8f0',
        strokeWidth: 5,
        lineCap: 'round',
        lineJoin: 'round',
      }),
      new Konva.Line({
        points: [cx, cy + 16, cx, h - 20],
        stroke: '#cbd5e1',
        strokeWidth: 5.5,
        lineCap: 'round',
      })
    );
    return;
  }

  if (s.includes('hammer') || s.includes('rubber pad')) {
    group.add(
      new Konva.Line({
        points: [cx - 28, h - 22, cx + 8, cy - 10],
        stroke: '#d97706',
        strokeWidth: 6,
        lineCap: 'round',
      }),
      new Konva.Rect({
        x: cx - 2,
        y: cy - 26,
        width: 34,
        height: 18,
        cornerRadius: 4,
        rotation: 38,
        fill: '#1e293b',
        stroke: '#94a3b8',
        strokeWidth: 1.8,
      })
    );
    return;
  }

  // 0e. U-Tube / Hare's apparatus / Manometer / Capillary
  if (s.includes('u-tube') || s.includes("hare's") || s.includes('manometer') || s.includes('capillary') || s.includes('quill')) {
    group.add(
      new Konva.Line({
        points: [cx - 22, 20, cx - 22, h - 38, cx, h - 22, cx + 22, h - 38, cx + 22, 20],
        stroke: '#bae6fd',
        strokeWidth: 9,
        lineCap: 'round',
        lineJoin: 'round',
      }),
      new Konva.Line({
        points: [cx - 22, cy - 4, cx - 22, h - 38, cx, h - 22, cx + 22, h - 38, cx + 22, cy - 14],
        stroke: '#0284c7',
        strokeWidth: 5,
        lineCap: 'round',
        lineJoin: 'round',
      })
    );
    return;
  }

  // 0f. Paper sheets / Microscope slide / White tile / Spotting tile
  if (s.includes('paper') || s.includes('slide') || s.includes('white tile') || s.includes('spotting tile')) {
    group.add(
      new Konva.Rect({
        x: cx - 34,
        y: cy - 14,
        width: 68,
        height: 44,
        cornerRadius: 4,
        fill: '#94a3b8',
        stroke: '#64748b',
        strokeWidth: 1.4,
      }),
      new Konva.Rect({
        x: cx - 38,
        y: cy - 20,
        width: 68,
        height: 44,
        cornerRadius: 4,
        fill: '#f8fafc',
        stroke: '#38bdf8',
        strokeWidth: 1.8,
      })
    );
    return;
  }

  // 0g. Copper wire / Spring / Ribbon
  if (s.includes('wire') || s.includes('spring') || s.includes('ribbon') || s.includes('thread') || s.includes('coil')) {
    const col = s.includes('copper') || s.includes('coil') ? '#f97316' : '#cbd5e1';
    group.add(
      new Konva.Circle({
        x: cx,
        y: cy,
        radius: 26,
        stroke: col,
        strokeWidth: 4.5,
      }),
      new Konva.Circle({
        x: cx,
        y: cy,
        radius: 17,
        stroke: col,
        strokeWidth: 2.5,
        opacity: 0.7,
      })
    );
    return;
  }

  // 1. Balance / Triple-beam / Top-pan
  if (item.iconKind === 'balance' || s.includes('balance')) {
    group.add(
      new Konva.Rect({
        x: cx - 52,
        y: h - 38,
        width: 104,
        height: 24,
        cornerRadius: 6,
        fill: '#1e293b',
        stroke: '#64748b',
        strokeWidth: 2,
      }),
      new Konva.Rect({
        x: cx - 26,
        y: h - 32,
        width: 52,
        height: 12,
        cornerRadius: 3,
        fill: '#090d16',
      }),
      new Konva.Text({
        x: cx - 26,
        y: h - 31,
        width: 52,
        align: 'center',
        text: '0.0 g',
        fontSize: 10,
        fontFamily: 'JetBrains Mono, monospace',
        fill: '#34d399',
        fontStyle: 'bold',
      }),
      new Konva.Rect({
        x: cx - 8,
        y: h - 50,
        width: 16,
        height: 12,
        fill: '#94a3b8',
      }),
      new Konva.Rect({
        x: cx - 44,
        y: h - 56,
        width: 88,
        height: 7,
        cornerRadius: 3,
        fill: '#e2e8f0',
        stroke: '#94a3b8',
        strokeWidth: 1.5,
      })
    );
    return;
  }

  // 2. Calorimeter + Stirrer
  if (s.includes('calorimeter') || s.includes('polystyrene')) {
    group.add(
      new Konva.Rect({
        x: cx - 34,
        y: cy - 22,
        width: 68,
        height: 68,
        cornerRadius: 6,
        fill: '#b45309',
        stroke: '#fbbf24',
        strokeWidth: 2.2,
      }),
      new Konva.Rect({
        x: cx - 28,
        y: cy - 2,
        width: 56,
        height: 44,
        cornerRadius: 4,
        fill: '#0284c7',
        opacity: 0.65,
      }),
      new Konva.Rect({
        x: cx - 38,
        y: cy - 26,
        width: 76,
        height: 7,
        cornerRadius: 3,
        fill: '#d97706',
        stroke: '#fde68a',
        strokeWidth: 1.2,
      }),
      new Konva.Line({
        points: [cx - 14, cy - 44, cx - 14, cy + 28],
        stroke: '#e2e8f0',
        strokeWidth: 2.5,
        lineCap: 'round',
      }),
      new Konva.Ellipse({
        x: cx - 14,
        y: cy + 28,
        radiusX: 12,
        radiusY: 4,
        stroke: '#e2e8f0',
        strokeWidth: 2,
      })
    );
    return;
  }

  // 3. Wooden Jacket / Lid
  if (s.includes('jacket') || s.includes('lagging')) {
    group.add(
      new Konva.Rect({
        x: cx - 42,
        y: cy - 26,
        width: 84,
        height: 74,
        cornerRadius: 8,
        fill: '#78350f',
        stroke: '#f59e0b',
        strokeWidth: 2,
      }),
      new Konva.Rect({
        x: cx - 32,
        y: cy - 16,
        width: 64,
        height: 54,
        cornerRadius: 5,
        fill: '#451a03',
      }),
      new Konva.Rect({
        x: cx - 46,
        y: cy - 34,
        width: 92,
        height: 10,
        cornerRadius: 4,
        fill: '#92400e',
        stroke: '#fbbf24',
        strokeWidth: 1.5,
      })
    );
    return;
  }

  // 4. Thermometer
  if (s.includes('thermometer')) {
    group.add(
      new Konva.Rect({
        x: cx - 7,
        y: 14,
        width: 14,
        height: h - 42,
        cornerRadius: 7,
        fill: '#f1f5f9',
        stroke: '#64748b',
        strokeWidth: 1.8,
      }),
      new Konva.Rect({
        x: cx - 2.5,
        y: 36,
        width: 5,
        height: h - 66,
        fill: '#ef4444',
      }),
      new Konva.Circle({
        x: cx,
        y: h - 24,
        radius: 9,
        fill: '#ef4444',
        stroke: '#991b1b',
        strokeWidth: 1.6,
      })
    );
    for (let ty = 24; ty < h - 40; ty += 11) {
      group.add(
        new Konva.Line({
          points: [cx - 7, ty, cx - 1, ty],
          stroke: '#334155',
          strokeWidth: 1.4,
        })
      );
    }
    return;
  }

  // 5. Ice / Filter paper
  if (s.includes('ice') || s.includes('filter paper')) {
    group.add(
      new Konva.Ellipse({
        x: cx,
        y: h - 24,
        radiusX: 44,
        radiusY: 11,
        fill: '#f8fafc',
        stroke: '#94a3b8',
        strokeWidth: 1.5,
      }),
      new Konva.Rect({
        x: cx - 26,
        y: cy - 2,
        width: 22,
        height: 20,
        cornerRadius: 4,
        rotation: -12,
        fill: '#bae6fd',
        stroke: '#38bdf8',
        strokeWidth: 1.8,
      }),
      new Konva.Rect({
        x: cx + 2,
        y: cy - 10,
        width: 24,
        height: 22,
        cornerRadius: 4,
        rotation: 10,
        fill: '#e0f2fe',
        stroke: '#0ea5e9',
        strokeWidth: 1.8,
      }),
      new Konva.Rect({
        x: cx - 12,
        y: cy - 24,
        width: 20,
        height: 18,
        cornerRadius: 4,
        rotation: 5,
        fill: '#7dd3fc',
        stroke: '#0284c7',
        strokeWidth: 1.8,
      })
    );
    return;
  }

  // 6. Burner / Heater / Kettle
  if (item.iconKind === 'burner' || s.includes('burner') || s.includes('heater') || s.includes('steam')) {
    group.add(
      new Konva.Line({
        points: [cx - 28, h - 18, cx - 18, cy + 4, cx + 18, cy + 4, cx + 28, h - 18],
        stroke: '#475569',
        strokeWidth: 3,
        lineJoin: 'round',
      }),
      new Konva.Rect({
        x: cx - 22,
        y: h - 28,
        width: 44,
        height: 10,
        cornerRadius: 4,
        fill: '#334155',
        stroke: '#94a3b8',
        strokeWidth: 1.5,
      }),
      new Konva.Rect({
        x: cx - 6,
        y: cy + 8,
        width: 12,
        height: h - cy - 36,
        fill: '#94a3b8',
      }),
      new Konva.Circle({
        x: cx,
        y: cy - 4,
        radius: 11,
        fill: '#38bdf8',
        opacity: 0.85,
      }),
      new Konva.Circle({
        x: cx,
        y: cy - 1,
        radius: 5.5,
        fill: '#fbbf24',
      })
    );
    return;
  }

  // 7. Burette / Pipette
  if (s.includes('burette') || s.includes('pipette')) {
    group.add(
      new Konva.Rect({
        x: cx - 26,
        y: h - 20,
        width: 52,
        height: 8,
        cornerRadius: 3,
        fill: '#475569',
      }),
      new Konva.Rect({
        x: cx - 18,
        y: 16,
        width: 5,
        height: h - 36,
        fill: '#cbd5e1',
      }),
      new Konva.Rect({
        x: cx - 14,
        y: 34,
        width: 24,
        height: 5,
        fill: '#64748b',
      }),
      new Konva.Rect({
        x: cx + 2,
        y: 12,
        width: 10,
        height: h - 48,
        cornerRadius: 2,
        fill: '#bae6fd',
        opacity: 0.35,
        stroke: '#38bdf8',
        strokeWidth: 1.6,
      }),
      new Konva.Rect({
        x: cx + 4,
        y: 30,
        width: 6,
        height: h - 68,
        fill: '#38bdf8',
        opacity: 0.7,
      }),
      new Konva.Rect({
        x: cx - 2,
        y: h - 42,
        width: 18,
        height: 6,
        cornerRadius: 2,
        fill: '#f43f5e',
      })
    );
    return;
  }

  // 8. Optics / Prism / Lens
  if (item.iconKind === 'optics' || s.includes('prism') || s.includes('lens') || s.includes('mirror')) {
    group.add(
      new Konva.Line({
        points: [cx, cy - 32, cx + 38, h - 22, cx - 38, h - 22],
        closed: true,
        fill: '#38bdf8',
        opacity: 0.32,
        stroke: '#7dd3fc',
        strokeWidth: 2.5,
      }),
      new Konva.Line({
        points: [cx - 48, cy + 2, cx - 14, cy - 4, cx + 16, cy - 2, cx + 48, cy + 12],
        stroke: '#fbbf24',
        strokeWidth: 2.2,
      })
    );
    return;
  }

  // 9. Gauge (Vernier / Micrometer / Spherometer / Microscope / Metre Rule / Protractor / Bourdon)
  if (s.includes('micrometer')) {
    group.add(
      new Konva.Arc({
        x: cx - 18,
        y: cy + 2,
        innerRadius: 18,
        outerRadius: 24,
        angle: 195,
        rotation: 82,
        fill: '#94a3b8',
        stroke: '#cbd5e1',
        strokeWidth: 1.4,
      }),
      new Konva.Rect({
        x: cx - 2,
        y: cy - 8,
        width: 28,
        height: 15,
        cornerRadius: 2,
        fill: '#cbd5e1',
        stroke: '#64748b',
        strokeWidth: 1.5,
      }),
      new Konva.Rect({
        x: cx + 25,
        y: cy - 11,
        width: 18,
        height: 21,
        cornerRadius: 3,
        fill: '#475569',
        stroke: '#cbd5e1',
        strokeWidth: 1.4,
      })
    );
    return;
  }

  if (s.includes('spherometer')) {
    group.add(
      new Konva.Ellipse({
        x: cx,
        y: cy - 12,
        radiusX: 34,
        radiusY: 11,
        fill: '#fbbf24',
        stroke: '#fde68a',
        strokeWidth: 1.8,
      }),
      new Konva.Rect({
        x: cx - 3,
        y: cy - 34,
        width: 6,
        height: 54,
        fill: '#e2e8f0',
      }),
      new Konva.Line({
        points: [cx - 26, cy - 8, cx - 30, h - 22],
        stroke: '#94a3b8',
        strokeWidth: 4,
        lineCap: 'round',
      }),
      new Konva.Line({
        points: [cx + 26, cy - 8, cx + 30, h - 22],
        stroke: '#94a3b8',
        strokeWidth: 4,
        lineCap: 'round',
      })
    );
    return;
  }

  if (s.includes('microscope')) {
    group.add(
      new Konva.Rect({
        x: cx - 36,
        y: h - 24,
        width: 72,
        height: 12,
        cornerRadius: 3,
        fill: '#334155',
        stroke: '#94a3b8',
        strokeWidth: 1.6,
      }),
      new Konva.Rect({
        x: cx - 18,
        y: 22,
        width: 10,
        height: h - 46,
        fill: '#cbd5e1',
      }),
      new Konva.Rect({
        x: cx + 4,
        y: 20,
        width: 14,
        height: 44,
        cornerRadius: 3,
        rotation: -14,
        fill: '#1e293b',
        stroke: '#38bdf8',
        strokeWidth: 2,
      })
    );
    return;
  }

  if (s.includes('rule') || s.includes('optical bench') || s.includes('brass')) {
    group.add(
      new Konva.Rect({
        x: cx - 48,
        y: cy - 11,
        width: 96,
        height: 22,
        cornerRadius: 3,
        fill: '#fbbf24',
        stroke: '#b45309',
        strokeWidth: 1.8,
      })
    );
    for (let tx = cx - 40; tx <= cx + 40; tx += 12) {
      group.add(
        new Konva.Line({
          points: [tx, cy - 11, tx, cy + 1],
          stroke: '#451a03',
          strokeWidth: 1.5,
        })
      );
    }
    return;
  }

  if (s.includes('protractor')) {
    group.add(
      new Konva.Arc({
        x: cx,
        y: cy + 14,
        innerRadius: 16,
        outerRadius: 38,
        angle: 180,
        rotation: 180,
        fill: '#38bdf8',
        opacity: 0.35,
        stroke: '#7dd3fc',
        strokeWidth: 2,
      })
    );
    return;
  }

  if (s.includes('bourdon') || s.includes('pressure gauge')) {
    group.add(
      new Konva.Circle({
        x: cx,
        y: cy - 4,
        radius: 26,
        fill: '#0f172a',
        stroke: '#fbbf24',
        strokeWidth: 2.5,
      }),
      new Konva.Circle({
        x: cx,
        y: cy - 4,
        radius: 19,
        fill: '#f8fafc',
      }),
      new Konva.Line({
        points: [cx, cy - 4, cx + 12, cy - 15],
        stroke: '#ef4444',
        strokeWidth: 2.5,
        lineCap: 'round',
      })
    );
    return;
  }

  if (item.iconKind === 'gauge' || s.includes('vernier')) {
    group.add(
      new Konva.Rect({
        x: cx - 48,
        y: cy - 10,
        width: 96,
        height: 18,
        cornerRadius: 3,
        fill: '#cbd5e1',
        stroke: '#64748b',
        strokeWidth: 1.8,
      }),
      new Konva.Rect({
        x: cx - 18,
        y: cy - 16,
        width: 30,
        height: 30,
        cornerRadius: 3,
        fill: '#0284c7',
        opacity: 0.45,
        stroke: '#38bdf8',
        strokeWidth: 1.6,
      }),
      new Konva.Line({
        points: [cx - 46, cy + 8, cx - 40, cy + 32, cx - 46, cy + 32],
        closed: true,
        fill: '#94a3b8',
      }),
      new Konva.Line({
        points: [cx - 18, cy + 8, cx - 13, cy + 32, cx - 18, cy + 32],
        closed: true,
        fill: '#64748b',
      })
    );
    return;
  }

  // 10. Electrical Meter / Circuit Rig
  if (item.iconKind === 'electric') {
    group.add(
      new Konva.Rect({
        x: cx - 38,
        y: cy - 28,
        width: 76,
        height: 62,
        cornerRadius: 8,
        fill: '#1e293b',
        stroke: '#f59e0b',
        strokeWidth: 2.2,
      }),
      new Konva.Circle({
        x: cx,
        y: cy - 4,
        radius: 19,
        fill: '#0f172a',
        stroke: '#38bdf8',
        strokeWidth: 1.8,
      }),
      new Konva.Line({
        points: [cx, cy - 4, cx + 11, cy - 17],
        stroke: '#f43f5e',
        strokeWidth: 2.5,
        lineCap: 'round',
      }),
      new Konva.Circle({ x: cx - 22, y: cy + 23, radius: 4, fill: '#ef4444' }),
      new Konva.Circle({ x: cx + 22, y: cy + 23, radius: 4, fill: '#38bdf8' })
    );
    return;
  }

  // 11. Chemical / Bottle
  if (item.iconKind === 'chemical') {
    group.add(
      new Konva.Rect({
        x: cx - 11,
        y: cy - 34,
        width: 22,
        height: 12,
        cornerRadius: 3,
        fill: '#0284c7',
      }),
      new Konva.Rect({
        x: cx - 24,
        y: cy - 22,
        width: 48,
        height: 58,
        cornerRadius: 8,
        fill: '#0f172a',
        opacity: 0.72,
        stroke: '#38bdf8',
        strokeWidth: 2,
      }),
      new Konva.Rect({
        x: cx - 20,
        y: cy + 4,
        width: 40,
        height: 28,
        cornerRadius: 4,
        fill: '#22d3ee',
        opacity: 0.55,
      })
    );
    return;
  }

  // 12. Stand / Timer / Default Glassware (Beaker / Conical Flask)
  if (item.iconKind === 'stand') {
    group.add(
      new Konva.Rect({
        x: cx - 32,
        y: h - 22,
        width: 64,
        height: 9,
        cornerRadius: 3,
        fill: '#475569',
      }),
      new Konva.Rect({
        x: cx - 20,
        y: 22,
        width: 6,
        height: h - 44,
        fill: '#cbd5e1',
      }),
      new Konva.Rect({
        x: cx - 20,
        y: 34,
        width: 40,
        height: 5,
        cornerRadius: 2,
        fill: '#64748b',
      }),
      new Konva.Line({
        points: [cx + 16, 39, cx + 16, h - 38],
        stroke: '#fbbf24',
        strokeWidth: 2,
      }),
      new Konva.Circle({
        x: cx + 16,
        y: h - 34,
        radius: 8,
        fill: '#f59e0b',
        stroke: '#fde68a',
        strokeWidth: 1.5,
      })
    );
    return;
  }

  if (item.iconKind === 'timer') {
    group.add(
      new Konva.Circle({
        x: cx,
        y: cy + 4,
        radius: 28,
        fill: '#0f172a',
        stroke: '#2dd4bf',
        strokeWidth: 2.5,
      }),
      new Konva.Line({
        points: [cx, cy + 4, cx, cy - 14],
        stroke: '#34d399',
        strokeWidth: 2.5,
        lineCap: 'round',
      }),
      new Konva.Line({
        points: [cx, cy + 4, cx + 13, cy + 4],
        stroke: '#fbbf24',
        strokeWidth: 2,
        lineCap: 'round',
      })
    );
    return;
  }

  // 13. Generic specimen (metallic block) vs Default Beaker / Flask
  if (item.iconKind === 'specimen') {
    group.add(
      new Konva.Line({
        points: [cx - 32, cy - 6, cx + 6, cy - 20, cx + 34, cy - 8, cx - 4, cy + 6],
        closed: true,
        fill: '#94a3b8',
        stroke: '#e2e8f0',
        strokeWidth: 1.5,
      }),
      new Konva.Line({
        points: [cx - 32, cy - 6, cx - 4, cy + 6, cx - 4, h - 22, cx - 32, h - 34],
        closed: true,
        fill: '#475569',
        stroke: '#cbd5e1',
        strokeWidth: 1.5,
      }),
      new Konva.Line({
        points: [cx - 4, cy + 6, cx + 34, cy - 8, cx + 34, h - 36, cx - 4, h - 22],
        closed: true,
        fill: '#64748b',
        stroke: '#cbd5e1',
        strokeWidth: 1.5,
      })
    );
    return;
  }

  // Default Beaker / Flask
  group.add(
    new Konva.Rect({
      x: cx - 28,
      y: cy - 26,
      width: 56,
      height: 62,
      cornerRadius: [2, 2, 10, 10],
      fill: '#0ea5e9',
      opacity: 0.22,
      stroke: '#7dd3fc',
      strokeWidth: 2.2,
    }),
    new Konva.Rect({
      x: cx - 24,
      y: cy + 6,
      width: 48,
      height: 26,
      cornerRadius: [0, 0, 8, 8],
      fill: '#38bdf8',
      opacity: 0.55,
    })
  );
}

interface BenchAssemblyCanvasProps {
  practicalTitle: string;
  apparatus: WorkbenchApparatusItem[];
  placedIds: string[];
  draggingApparatusId: string | null;
  onPlaceItem: (id: string) => void;
  onInspectItem: (item: WorkbenchApparatusItem) => void;
  onPlaceAll: () => void;
  onStartLive?: () => void;
}

export const BenchAssemblyCanvas: React.FC<BenchAssemblyCanvasProps> = ({
  practicalTitle,
  apparatus,
  placedIds,
  draggingApparatusId,
  onPlaceItem,
  onInspectItem,
  onPlaceAll,
  onStartLive,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';
  const stageRef = useRef<Konva.Stage | null>(null);
  const [dragHover, setDragHover] = React.useState(false);

  const slots = useMemo(() => computeBenchSlotRects(apparatus), [apparatus]);
  const placedSet = useMemo(() => new Set(placedIds), [placedIds]);

  const activeTargetId = useMemo(() => {
    if (draggingApparatusId && !placedSet.has(draggingApparatusId)) {
      return draggingApparatusId;
    }
    const firstUnplaced = apparatus.find((a) => !placedSet.has(a.id));
    return firstUnplaced?.id ?? null;
  }, [apparatus, placedSet, draggingApparatusId]);

  const handleDropOnCanvas = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragHover(false);
    const droppedId = e.dataTransfer.getData('text/plain') || draggingApparatusId;
    if (!droppedId) return;
    if (!apparatus.some((a) => a.id === droppedId)) return;

    // Use Konva pointer mapping when available, and snap the dragged item into its designated bench slot
    const stage = stageRef.current;
    if (stage) {
      stage.setPointersPositions(e.nativeEvent);
    }
    onPlaceItem(droppedId);
  };

  return (
    <div
      data-testid="lab-assembly-canvas"
      onDragOver={(e) => {
        e.preventDefault();
        if (!dragHover) setDragHover(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setDragHover(false);
        }
      }}
      onDrop={handleDropOnCanvas}
      className={`relative w-full overflow-hidden rounded-xl transition-all ${
        dragHover ? 'ring-2 ring-emerald-400/80' : ''
      }`}
    >
      <KonvaCanvas
        logicalWidth={LOGICAL_W}
        logicalHeight={LOGICAL_H}
        deps={[apparatus, placedIds, activeTargetId, dragHover, isSi, practicalTitle]}
        onBuildStage={(stage, layer) => {
          stageRef.current = stage;

          // 1. Lab Wall Backdrop (Warm plaster upper studio wall)
          const wall = new Konva.Rect({
            x: 0,
            y: 0,
            width: LOGICAL_W,
            height: 218,
            fillLinearGradientStartPoint: { x: 0, y: 0 },
            fillLinearGradientEndPoint: { x: 0, y: 218 },
            fillLinearGradientColorStops: [0, '#162032', 0.65, '#1e293b', 1, '#0f172a'],
          });
          layer.add(wall);

          // Subtle wall rail & practical plaque on wall
          layer.add(
            new Konva.Rect({
              x: 0,
              y: 206,
              width: LOGICAL_W,
              height: 12,
              fill: '#334155',
            }),
            new Konva.Rect({
              x: LOGICAL_W / 2 - 190,
              y: 28,
              width: 380,
              height: 44,
              cornerRadius: 8,
              fill: '#0f172a',
              opacity: 0.72,
              stroke: '#475569',
              strokeWidth: 1.5,
            }),
            new Konva.Text({
              x: LOGICAL_W / 2 - 180,
              y: 42,
              width: 360,
              align: 'center',
              text: practicalTitle,
              fontSize: 13,
              fontFamily: 'Outfit, Noto Sans Sinhala, sans-serif',
              fontStyle: 'bold',
              fill: '#e2e8f0',
              ellipsis: true,
              wrap: 'none',
            })
          );

          // 2. Wooden Lab Bench Tabletop (Perspective wood bench from y=218..438 + front lip y=438..460)
          const tabletop = new Konva.Rect({
            x: 0,
            y: 218,
            width: LOGICAL_W,
            height: 220,
            fillLinearGradientStartPoint: { x: 0, y: 218 },
            fillLinearGradientEndPoint: { x: 0, y: 438 },
            fillLinearGradientColorStops: [0, '#b57c4a', 0.45, '#c98e58', 1, '#9c6334'],
          });
          layer.add(tabletop);

          // Subtle wood grain seams for grounded perspective
          for (let gy = 250; gy < 430; gy += 36) {
            layer.add(
              new Konva.Line({
                points: [0, gy, LOGICAL_W, gy],
                stroke: '#5c3312',
                strokeWidth: 1,
                opacity: 0.25,
              })
            );
          }

          // Bench Front Edge Bevel
          layer.add(
            new Konva.Rect({
              x: 0,
              y: 438,
              width: LOGICAL_W,
              height: 22,
              fillLinearGradientStartPoint: { x: 0, y: 438 },
              fillLinearGradientEndPoint: { x: 0, y: 460 },
              fillLinearGradientColorStops: [0, '#7c4a21', 1, '#4a2a10'],
            })
          );

          // 3. Draw every apparatus spatial slot & placed items directly on the wooden table
          for (const slot of slots) {
            const isPlaced = placedSet.has(slot.item.id);
            const isTarget = slot.item.id === activeTargetId;
            const displayName = isSi ? slot.item.nameSi : slot.item.name;

            const slotGroup = new Konva.Group({
              x: slot.x,
              y: slot.y,
            });

            if (isPlaced) {
              // Subtle contact shadow on wood table
              slotGroup.add(
                new Konva.Ellipse({
                  x: slot.w / 2,
                  y: slot.h - 10,
                  radiusX: slot.w * 0.36,
                  radiusY: 9,
                  fill: '#2a1506',
                  opacity: 0.42,
                })
              );

              // Placed apparatus illustration
              drawKonvaApparatusArt(slotGroup, slot.item, slot.w, slot.h);

              // Crisp nameplate badge underneath on the tabletop
              slotGroup.add(
                new Konva.Rect({
                  x: 2,
                  y: slot.h + 2,
                  width: slot.w - 4,
                  height: 22,
                  cornerRadius: 6,
                  fill: '#0f172a',
                  opacity: 0.86,
                  stroke: '#10b981',
                  strokeWidth: 1.2,
                }),
                new Konva.Text({
                  x: 6,
                  y: slot.h + 7,
                  width: slot.w - 12,
                  align: 'center',
                  text: displayName,
                  fontSize: 10.5,
                  fontFamily: 'Outfit, Noto Sans Sinhala, sans-serif',
                  fontStyle: 'bold',
                  fill: '#ecfdf5',
                  ellipsis: true,
                  wrap: 'none',
                })
              );

              slotGroup.on('mouseenter', () => {
                stage.container().style.cursor = 'pointer';
              });
              slotGroup.on('mouseleave', () => {
                stage.container().style.cursor = 'default';
              });
              slotGroup.on('click tap', () => {
                onInspectItem(slot.item);
              });
            } else {
              // Dashed Blueprint Drop Zone directly on the tabletop
              slotGroup.add(
                new Konva.Rect({
                  x: 0,
                  y: 0,
                  width: slot.w,
                  height: slot.h,
                  cornerRadius: 10,
                  fill: isTarget ? 'rgba(20, 184, 166, 0.16)' : 'rgba(15, 23, 42, 0.22)',
                  stroke: isTarget ? '#2dd4bf' : 'rgba(241, 245, 249, 0.52)',
                  strokeWidth: isTarget ? 2.5 : 1.6,
                  dash: [8, 5],
                }),
                new Konva.Text({
                  x: 8,
                  y: slot.h / 2 - 14,
                  width: slot.w - 16,
                  align: 'center',
                  text: `+ ${displayName}`,
                  fontSize: 11,
                  fontFamily: 'Outfit, Noto Sans Sinhala, sans-serif',
                  fontStyle: isTarget ? 'bold' : 'normal',
                  fill: isTarget ? '#99f6e4' : '#e2e8f0',
                })
              );

              slotGroup.on('mouseenter', () => {
                stage.container().style.cursor = 'pointer';
              });
              slotGroup.on('mouseleave', () => {
                stage.container().style.cursor = 'default';
              });
              slotGroup.on('click tap', () => {
                onPlaceItem(slot.item.id);
              });
            }

            layer.add(slotGroup);

            // 4. Floating green/teal Callout Speech Bubble pointing directly to the active target slot (just like screenshot)
            if (!isPlaced && isTarget) {
              const calloutText = t('lab.dragHereFromBox', { item: displayName });
              const bw = Math.min(360, Math.max(210, calloutText.length * 7.2 + 28));
              const bh = 32;
              const bx = Math.max(
                14,
                Math.min(LOGICAL_W - bw - 14, slot.x + slot.w / 2 - bw / 2)
              );
              const by = Math.max(78, slot.y - bh - 14);
              const tipX = Math.max(bx + 18, Math.min(bx + bw - 18, slot.x + slot.w / 2));

              const calloutGroup = new Konva.Group();
              calloutGroup.add(
                new Konva.Rect({
                  x: bx,
                  y: by,
                  width: bw,
                  height: bh,
                  cornerRadius: 8,
                  fill: '#0f3f3c',
                  stroke: '#2dd4bf',
                  strokeWidth: 1.8,
                  shadowColor: '#000000',
                  shadowBlur: 12,
                  shadowOpacity: 0.45,
                }),
                new Konva.Line({
                  points: [tipX - 7, by + bh, tipX + 7, by + bh, tipX, by + bh + 9],
                  closed: true,
                  fill: '#0f3f3c',
                  stroke: '#2dd4bf',
                  strokeWidth: 1.5,
                }),
                new Konva.Text({
                  x: bx + 10,
                  y: by + 9,
                  width: bw - 20,
                  align: 'center',
                  text: calloutText,
                  fontSize: 11.5,
                  fontFamily: 'Outfit, Noto Sans Sinhala, sans-serif',
                  fontStyle: 'bold',
                  fill: '#ecfdf5',
                  ellipsis: true,
                  wrap: 'none',
                })
              );
              layer.add(calloutGroup);
            }
          }

          return () => {
            stageRef.current = null;
          };
        }}
      />

      {/* Quick corner action bar on the wooden bench edge */}
      <div className="pointer-events-none absolute bottom-2.5 right-3 flex items-center gap-2">
        {placedIds.length < apparatus.length ? (
          <button
            type="button"
            onClick={onPlaceAll}
            className="pointer-events-auto rounded-lg border border-emerald-400/50 bg-emerald-950/90 px-3 py-1.5 text-xs font-semibold text-emerald-100 shadow-lg backdrop-blur hover:bg-emerald-900"
          >
            {t('lab.placeAll')} ({placedIds.length}/{apparatus.length})
          </button>
        ) : onStartLive ? (
          <button
            type="button"
            onClick={onStartLive}
            className="pointer-events-auto rounded-lg border border-teal-400/60 bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg hover:bg-teal-500"
          >
            {t('lab.liveSim')} →
          </button>
        ) : null}
      </div>
    </div>
  );
};
