import React, { useEffect, useRef, useState } from 'react';
import { Flag, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { useI18n } from '../../hooks/useI18n.ts';
import { LabButton } from './LabControls.tsx';

interface BenchStopwatchProps {
  /** Period in seconds of one physical cycle (optional, helps count cycles) */
  cyclePeriodSec?: number;
  /** Target oscillation count (e.g. 20 swings) */
  targetCycles?: number;
  /** Called whenever user stops or captures an elapsed measurement */
  onCaptureTime?: (elapsedSec: number, cycles: number) => void;
  className?: string;
}

/**
 * Tactile Digital Lab Stopwatch for timing 20 oscillations or cooling intervals directly on the bench.
 */
export const BenchStopwatch: React.FC<BenchStopwatchProps> = ({
  cyclePeriodSec,
  targetCycles = 20,
  onCaptureTime,
  className = '',
}) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';

  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);
  const lastFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (!running) {
      lastFrameRef.current = null;
      return;
    }
    let rafId = 0;
    const tick = (now: number) => {
      if (lastFrameRef.current !== null) {
        const dt = Math.min(100, now - lastFrameRef.current);
        setElapsedMs((ms) => ms + dt);
      }
      lastFrameRef.current = now;
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [running]);

  const elapsedSec = elapsedMs / 1000;
  const countedCycles =
    cyclePeriodSec && cyclePeriodSec > 0 ? Math.floor(elapsedSec / cyclePeriodSec) : laps.length;

  const handleReset = () => {
    setRunning(false);
    setElapsedMs(0);
    setLaps([]);
  };

  return (
    <div className={`glass-subtle flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 ${className}`}>
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-teal-400">
          <Timer className="h-4 w-4" />
        </div>
        <div>
          <div className="font-mono text-sm font-bold text-slate-900 tabular-nums dark:text-white">
            {elapsedSec.toFixed(2)} s
          </div>
          <div className="font-mono text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
            {cyclePeriodSec
              ? `${isSi ? 'දෝලන' : 'Oscillations'}: ${countedCycles}/${targetCycles}`
              : `${isSi ? 'වාර' : 'Laps'}: ${laps.length}`}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <LabButton
          size="xs"
          variant={running ? 'amber' : 'emerald'}
          onClick={() => setRunning((r) => !r)}
        >
          {running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          {running ? (isSi ? 'නවත්වන්න' : 'Stop') : (isSi ? 'අරඹන්න' : 'Start')}
        </LabButton>

        {!cyclePeriodSec && (
          <LabButton
            size="xs"
            variant="secondary"
            disabled={!running}
            onClick={() => setLaps((l) => [...l, Number(elapsedSec.toFixed(2))])}
          >
            <Flag className="h-3 w-3" />
            {isSi ? 'ලකුණ' : 'Lap'}
          </LabButton>
        )}

        <LabButton size="xs" variant="secondary" onClick={handleReset}>
          <RotateCcw className="h-3 w-3" />
        </LabButton>

        {onCaptureTime && elapsedSec >= 0.5 && (
          <LabButton
            size="xs"
            variant="active"
            onClick={() => onCaptureTime(Number(elapsedSec.toFixed(2)), Math.max(1, countedCycles))}
          >
            {isSi ? 'කාලය යොදන්න' : 'Use Time'}
          </LabButton>
        )}
      </div>
    </div>
  );
};
