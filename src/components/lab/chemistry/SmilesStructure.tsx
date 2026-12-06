import React, { useEffect, useRef, useState } from 'react';
import SmilesDrawer from 'smiles-drawer';

interface SmilesStructureProps {
  smiles: string;
  label?: string;
  width?: number;
  height?: number;
}

export const SmilesStructure: React.FC<SmilesStructureProps> = ({
  smiles,
  label,
  width = 160,
  height = 96,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || !smiles) {
      setFailed(true);
      return;
    }
    setFailed(false);
    while (svgEl.firstChild) {
      svgEl.removeChild(svgEl.firstChild);
    }
    let cancelled = false;
    try {
      const drawer = new SmilesDrawer.SvgDrawer({
        width,
        height,
        bondThickness: 1.6,
        bondLength: 14,
        shortBondLength: 0.85,
        bondSpacing: 3.4,
        atomVisualization: 'default',
        isomeric: true,
        debug: false,
        terminalCarbons: true,
        explicitHydrogens: false,
        fontSizeLarge: 8,
        fontSizeSmall: 5,
        padding: 10,
      });
      SmilesDrawer.parse(
        smiles,
        (tree) => {
          if (cancelled || !svgRef.current) return;
          drawer.draw(tree, svgRef.current, 'dark');
        },
        () => {
          if (!cancelled) setFailed(true);
        },
      );
    } catch {
      setFailed(true);
    }
    return () => {
      cancelled = true;
    };
  }, [smiles, width, height]);

  if (failed) {
    return (
      <div className="flex h-24 items-center justify-center rounded-lg border border-slate-700/60 bg-slate-900/70 px-3 font-mono text-xs text-sky-300">
        {label || smiles}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-slate-700/60 bg-slate-900/80 p-2">
      <svg
        ref={svgRef}
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="max-w-full overflow-visible"
        aria-label={label || smiles}
      />
      {label && (
        <span className="mt-1 font-mono text-[10px] text-slate-300">
          {label}
        </span>
      )}
    </div>
  );
};
