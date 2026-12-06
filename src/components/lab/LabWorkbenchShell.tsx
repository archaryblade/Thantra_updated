import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Beaker,
  CheckCircle2,
  ChevronRight,
  Circle,
  Compass,
  Flame,
  Gauge,
  HelpCircle,
  Lock,
  PackageCheck,
  RotateCcw,
  Scale,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import type { LabPractical } from '../../lib/labTypes.ts';
import type { ApparatusIconKind } from '../../lib/labWorkbenchData.ts';
import {
  getWorkbenchDef,
  type LabWorkbenchMode,
  type WorkbenchApparatusItem,
  type WorkbenchBenchState,
  type WorkbenchEvalContext,
} from '../../lib/labWorkbenchDefs.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import { LabButton } from './LabControls.tsx';
import { PhysicsSims } from './PhysicsSims.tsx';
import { ChemistrySims } from './ChemistrySims.tsx';

interface LabWorkbenchShellProps {
  practical: LabPractical;
  rows: Array<Record<string, number | string>>;
  onCaptureRow: (row: Record<string, number | string>) => void;
  flashMessage?: string | null;
  onScrollToTable?: () => void;
}

function renderApparatusIcon(kind: ApparatusIconKind) {
  switch (kind) {
    case 'gauge':
      return <Gauge className="h-3.5 w-3.5 text-sky-500" />;
    case 'balance':
      return <Scale className="h-3.5 w-3.5 text-emerald-500" />;
    case 'electric':
      return <Zap className="h-3.5 w-3.5 text-amber-500" />;
    case 'thermal':
    case 'burner':
      return <Flame className="h-3.5 w-3.5 text-orange-500" />;
    case 'optics':
      return <Compass className="h-3.5 w-3.5 text-violet-500" />;
    case 'glassware':
    case 'chemical':
      return <Beaker className="h-3.5 w-3.5 text-cyan-500" />;
    case 'stand':
    default:
      return <Wrench className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />;
  }
}

export const LabWorkbenchShell: React.FC<LabWorkbenchShellProps> = ({
  practical,
  rows,
  onCaptureRow,
  flashMessage,
  onScrollToTable,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';

  const def = useMemo(() => getWorkbenchDef(practical), [practical]);

  const [mode, setMode] = useState<LabWorkbenchMode>('guided');
  const [activeStep, setActiveStep] = useState<number>(0);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [hoveredSlotId, setHoveredSlotId] = useState<string | null>(null);
  const [showWhy, setShowWhy] = useState<boolean>(true);
  const [resetSignal, setResetSignal] = useState<number>(0);

  const [benchState, setBenchState] = useState<WorkbenchBenchState>(() => ({
    placedIds: [],
    interactions: {},
    skippedStepIds: [],
    attemptSeed: Date.now() % 100000,
    readingsCount: 0,
  }));

  // Reset bench cleanly whenever practical changes
  useEffect(() => {
    setActiveStep(0);
    setDraggedId(null);
    setHoveredSlotId(null);
    setBenchState({
      placedIds: [],
      interactions: {},
      skippedStepIds: [],
      attemptSeed: (Date.now() % 90000) + practical.id.length * 137,
      readingsCount: 0,
    });
    setResetSignal((n) => n + 1);
  }, [practical.id]);

  // Keep readingsCount synced with parent rows
  useEffect(() => {
    setBenchState((prev) =>
      prev.readingsCount === rows.length ? prev : { ...prev, readingsCount: rows.length }
    );
  }, [rows.length]);

  const evalCtx: WorkbenchEvalContext = useMemo(
    () => ({
      practical,
      state: benchState,
      rows,
    }),
    [practical, benchState, rows]
  );

  const stepStatuses = useMemo(() => {
    return def.steps.map((step, idx) => {
      const completed = step.done(evalCtx);
      const skipped = benchState.skippedStepIds.includes(step.id);
      return { step, idx, completed, skipped };
    });
  }, [def.steps, evalCtx, benchState.skippedStepIds]);

  // A step i is unlocked in Guided mode if i === 0 or every prior step is completed/skipped
  const unlockedMask = useMemo(() => {
    if (mode === 'sandbox') {
      return stepStatuses.map(() => true);
    }
    const mask: boolean[] = [];
    let open = true;
    for (let i = 0; i < stepStatuses.length; i++) {
      mask.push(open);
      open = open && (stepStatuses[i].completed || stepStatuses[i].skipped);
    }
    return mask;
  }, [mode, stepStatuses]);

  // Auto-advance active step when current step completes in Guided Mode (only forward, gently)
  useEffect(() => {
    if (mode !== 'guided') return;
    const cur = stepStatuses[activeStep];
    if (cur && cur.completed && activeStep + 1 < stepStatuses.length) {
      const nextStep = stepStatuses[activeStep + 1];
      if (!nextStep.completed && !nextStep.skipped) {
        const timer = window.setTimeout(() => {
          setActiveStep((prev) => (prev === activeStep ? activeStep + 1 : prev));
        }, 650);
        return () => window.clearTimeout(timer);
      }
    }
  }, [mode, activeStep, stepStatuses]);

  const activeMistakes = useMemo(
    () => def.mistakeRules.filter((rule) => rule.active(evalCtx)),
    [def.mistakeRules, evalCtx]
  );

  const placedSet = useMemo(() => new Set(benchState.placedIds), [benchState.placedIds]);
  const allApparatusPlaced =
    mode === 'sandbox' ||
    (def.apparatus.length > 0 && def.apparatus.every((a) => placedSet.has(a.id)));

  const handleSetInteraction = useCallback(
    (key: string, value: boolean | number | string) => {
      setBenchState((prev) => {
        if (prev.interactions[key] === value) return prev;
        return {
          ...prev,
          interactions: { ...prev.interactions, [key]: value },
        };
      });
    },
    []
  );

  const handleSetInteractions = useCallback(
    (patch: Record<string, boolean | number | string>) => {
      setBenchState((prev) => {
        let changed = false;
        for (const [k, v] of Object.entries(patch)) {
          if (prev.interactions[k] !== v) {
            changed = true;
            break;
          }
        }
        if (!changed) return prev;
        return {
          ...prev,
          interactions: { ...prev.interactions, ...patch },
        };
      });
    },
    []
  );

  const handleBenchInteraction = useCallback(
    (actionId: string) => {
      handleSetInteraction('interacted', actionId || true);
    },
    [handleSetInteraction]
  );

  const placeItem = useCallback((id: string) => {
    setBenchState((prev) => {
      if (prev.placedIds.includes(id)) return prev;
      return { ...prev, placedIds: [...prev.placedIds, id] };
    });
  }, []);

  const removeItem = useCallback((id: string) => {
    setBenchState((prev) => {
      if (!prev.placedIds.includes(id)) return prev;
      return { ...prev, placedIds: prev.placedIds.filter((x) => x !== id) };
    });
  }, []);

  const placeAll = useCallback(() => {
    setBenchState((prev) => ({
      ...prev,
      placedIds: def.apparatus.map((a) => a.id),
    }));
  }, [def.apparatus]);

  const handleResetBench = useCallback(() => {
    setActiveStep(0);
    setDraggedId(null);
    setHoveredSlotId(null);
    setBenchState({
      placedIds: [],
      interactions: {},
      skippedStepIds: [],
      attemptSeed: (Date.now() % 90000) + 17,
      readingsCount: rows.length,
    });
    setResetSignal((n) => n + 1);
  }, [rows.length]);

  const handleSkipStep = useCallback((stepId: string, idx: number) => {
    setBenchState((prev) => {
      if (prev.skippedStepIds.includes(stepId)) return prev;
      return { ...prev, skippedStepIds: [...prev.skippedStepIds, stepId] };
    });
    if (idx + 1 < def.steps.length) {
      setActiveStep(idx + 1);
    }
  }, [def.steps.length]);

  const completedStepsCount = stepStatuses.filter((s) => s.completed || s.skipped).length;
  const activeStepObj = stepStatuses[Math.min(activeStep, Math.max(0, stepStatuses.length - 1))];

  const handleDropOnSlot = (item: WorkbenchApparatusItem, e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setHoveredSlotId(null);
    const idFromTransfer = e.dataTransfer.getData('text/plain') || draggedId;
    if (idFromTransfer === item.id || !idFromTransfer) {
      placeItem(item.id);
    } else if (def.apparatus.some((a) => a.id === idFromTransfer)) {
      placeItem(idFromTransfer);
    }
    setDraggedId(null);
  };

  return (
    <div className="space-y-4">
      {/* Top Workbench Toolbar: Guided vs Free Sandbox + Progress + Reset */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="glass-subtle inline-flex rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setMode('guided')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'guided'
                  ? 'accent-btn shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <PackageCheck className="h-3.5 w-3.5" />
              {t('lab.guidedMode')}
            </button>
            <button
              type="button"
              onClick={() => setMode('sandbox')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'sandbox'
                  ? 'accent-btn shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {t('lab.sandboxMode')}
            </button>
          </div>

          <span className="font-mono text-[11px] text-slate-600 tabular-nums dark:text-slate-300">
            {t('lab.placedProgress', {
              placed: def.apparatus.filter((a) => placedSet.has(a.id)).length,
              total: def.apparatus.length,
            })}{' '}
            · {completedStepsCount}/{def.steps.length} {t('lab.stepsLabel')}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!allApparatusPlaced && (
            <LabButton size="xs" variant="active" onClick={placeAll}>
              {t('lab.placeAll')}
            </LabButton>
          )}
          <LabButton size="xs" variant="secondary" onClick={handleResetBench}>
            <RotateCcw className="h-3 w-3" />
            {t('lab.resetBench')}
          </LabButton>
        </div>
      </div>

      {/* Mode Banner for Free Sandbox */}
      {mode === 'sandbox' && (
        <div className="flex items-start gap-2.5 rounded-xl border border-sky-500/35 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-900 dark:text-sky-200">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
          <div>
            <span className="font-semibold">{t('lab.sandboxMode')}: </span>
            <span>{t('lab.sandboxActive')}</span>
          </div>
        </div>
      )}

      {/* Active Sandbox / Procedural Mistake Banners (Icon + Consequence + Why) */}
      {activeMistakes.length > 0 && (
        <div className="space-y-2">
          {activeMistakes.map((rule) => {
            const isErr = rule.severity === 'error';
            return (
              <div
                key={rule.id}
                role="alert"
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                  isErr
                    ? 'border-rose-500/45 bg-rose-500/12 text-rose-900 dark:text-rose-100'
                    : 'border-amber-500/45 bg-amber-500/12 text-amber-900 dark:text-amber-100'
                }`}
              >
                {isErr ? (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                )}
                <div className="min-w-0 space-y-0.5">
                  <div className="font-semibold">
                    {isSi ? rule.titleSi : rule.title}
                  </div>
                  <p className="leading-relaxed opacity-95">
                    {isSi ? rule.messageSi : rule.message}
                  </p>
                  <p className="text-[11px] opacity-85">
                    <span className="font-semibold">{t('lab.whyDoWeDoThis')} </span>
                    {isSi ? rule.whySi : rule.why}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Stage 1: Interactive Apparatus Tray & Bench Assembly Slots */}
      <div className="glass-panel rounded-xl p-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              {t('lab.apparatusBox')}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {t('lab.dropZoneHint', {
                placed: def.apparatus.filter((a) => placedSet.has(a.id)).length,
                total: def.apparatus.length,
              })}
            </p>
          </div>
          {allApparatusPlaced && mode === 'guided' && (
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t('lab.placed')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
          {/* Apparatus Tray */}
          <div className="space-y-1.5 lg:col-span-5">
            {def.apparatus.map((item) => {
              const isPlaced = placedSet.has(item.id);
              return (
                <div
                  key={item.id}
                  draggable={!isPlaced}
                  onDragStart={(e) => {
                    setDraggedId(item.id);
                    e.dataTransfer.setData('text/plain', item.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setHoveredSlotId(null);
                  }}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                    isPlaced
                      ? 'border-emerald-500/30 bg-emerald-500/8 text-slate-500 dark:text-slate-400'
                      : 'glass-subtle cursor-grab text-slate-800 hover:border-[var(--accent-primary)] active:cursor-grabbing dark:text-slate-100'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {renderApparatusIcon(item.iconKind)}
                    <div className="min-w-0">
                      <div className="truncate font-medium">
                        {isSi ? item.nameSi : item.name}
                      </div>
                      <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {isSi ? item.specSi : item.spec}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => (isPlaced ? removeItem(item.id) : placeItem(item.id))}
                    className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                      isPlaced
                        ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 hover:bg-rose-500/15 hover:text-rose-600 dark:text-emerald-300'
                        : 'border border-slate-300 bg-white/80 text-slate-800 hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] dark:border-white/15 dark:bg-slate-800/80 dark:text-slate-100'
                    }`}
                  >
                    {isPlaced ? t('lab.placed') : t('lab.placeOnBench')}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Bench Drop Slots */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:col-span-7">
            {def.apparatus.map((item) => {
              const isPlaced = placedSet.has(item.id);
              const isHover = hoveredSlotId === item.slotId;
              return (
                <button
                  key={item.slotId}
                  type="button"
                  onClick={() => (isPlaced ? removeItem(item.id) : placeItem(item.id))}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (hoveredSlotId !== item.slotId) setHoveredSlotId(item.slotId);
                  }}
                  onDragLeave={() => setHoveredSlotId((cur) => (cur === item.slotId ? null : cur))}
                  onDrop={(e) => handleDropOnSlot(item, e)}
                  className={`flex flex-col justify-between rounded-lg border p-2.5 text-left transition-all ${
                    isPlaced
                      ? 'border-emerald-500/45 bg-emerald-500/10 text-slate-900 dark:text-white'
                      : isHover
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] ring-1 ring-[var(--accent-primary)]'
                        : 'border-dashed border-slate-300 bg-slate-500/5 text-slate-600 hover:border-[var(--accent-primary)] dark:border-white/15 dark:text-slate-300'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1.5">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {isSi ? item.slotLabelSi : item.slotLabel}
                    </span>
                    {isPlaced ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    ) : (
                      <Circle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-xs font-semibold">
                    {renderApparatusIcon(item.iconKind)}
                    <span className="truncate">
                      {isPlaced ? (isSi ? item.nameSi : item.name) : t('lab.placeOnBench')}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                    {isSi ? item.roleSi : item.role}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Stage 2: Active Interactive Simulation Bench */}
      <div className="glass-panel rounded-xl p-4">
        <p className="mb-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-white">{t('lab.aim')}: </span>
          {practical.aim}
        </p>

        {!allApparatusPlaced && mode === 'guided' && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
              {isSi
                ? 'මඟපෙන්වන ක්‍රමයේදී උපකරණ මේසය මත තැබීමෙන් පසු පියවර සක්‍රීය වේ — නැතහොත් “සියල්ල තබන්න” ඔබන්න.'
                : 'Assemble the apparatus on the bench slots above (or click Place All) to unlock all guided measurements.'}
            </span>
            <LabButton size="xs" variant="amber" onClick={placeAll}>
              {t('lab.placeAll')}
            </LabButton>
          </div>
        )}

        {practical.subject === 'physics' ? (
          <PhysicsSims
            practical={practical}
            activeStep={activeStep}
            onCaptureRow={onCaptureRow}
            coachMode={mode}
            allApparatusPlaced={allApparatusPlaced}
            benchState={benchState}
            onSetInteraction={handleSetInteraction}
            onSetInteractions={handleSetInteractions}
            resetSignal={resetSignal}
            onBenchInteraction={handleBenchInteraction}
          />
        ) : (
          <ChemistrySims
            practical={practical}
            activeStep={activeStep}
            onCaptureRow={onCaptureRow}
            coachMode={mode}
            allApparatusPlaced={allApparatusPlaced}
            benchState={benchState}
            onSetInteraction={handleSetInteraction}
            onSetInteractions={handleSetInteractions}
            resetSignal={resetSignal}
            onBenchInteraction={handleBenchInteraction}
          />
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5 text-[11px] dark:border-white/10">
          {flashMessage ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              {flashMessage}
            </span>
          ) : (
            <span className="text-slate-500 dark:text-slate-400">
              {isSi
                ? 'මෙවලම ඇදගෙන යන්න හෝ ස්ලයිඩර වෙනස් කර “පාඨාංකය සටහන් කරන්න” ඔබන්න.'
                : 'Manipulate apparatus directly, inspect the Scale Loupe, and record readings into the Table & Graph.'}
            </span>
          )}
          {rows.length > 0 && onScrollToTable && (
            <button
              type="button"
              onClick={onScrollToTable}
              className="shrink-0 font-mono font-semibold text-sky-600 hover:underline dark:text-sky-400"
            >
              {isSi ? `වගුව (${rows.length}) ↓` : `Table (${rows.length}) ↓`}
            </button>
          )}
        </div>
      </div>

      {/* Stage 3: Sequential Guided Steps + "Why Do We Do This?" Drawer */}
      <div className="glass-panel rounded-xl p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {t('lab.guidedProcedure')}
          </h3>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowWhy((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              {t('lab.whyDoWeDoThis')}
            </button>
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {t('lab.stepProgress', { cur: activeStep + 1, total: def.steps.length })}
            </span>
          </div>
        </div>

        <div className="space-y-2">
          {stepStatuses.map(({ step, idx, completed, skipped }) => {
            const isUnlocked = unlockedMask[idx];
            const isActive = idx === activeStep;
            return (
              <div
                key={step.id}
                className={`rounded-lg border transition-colors ${
                  isActive
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-slate-900 dark:text-white'
                    : isUnlocked
                      ? 'glass-subtle text-slate-700 dark:text-slate-300'
                      : 'border-slate-200/50 bg-slate-500/5 text-slate-400 dark:border-white/5 dark:text-slate-500'
                }`}
              >
                <button
                  type="button"
                  disabled={!isUnlocked}
                  onClick={() => setActiveStep(idx)}
                  className="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left disabled:cursor-not-allowed"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold ${
                        completed
                          ? 'bg-emerald-600 text-white'
                          : isActive
                            ? 'bg-[var(--accent-primary)] text-white'
                            : isUnlocked
                              ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                              : 'bg-slate-200/70 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                      }`}
                    >
                      {completed ? '✓' : idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span>{isSi ? step.titleSi : step.title}</span>
                        {completed && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" />
                            {t('lab.taskComplete')}
                          </span>
                        )}
                        {!completed && skipped && (
                          <span className="font-mono text-[10px] text-amber-600 dark:text-amber-400">
                            (Skipped)
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed opacity-90">
                        {isSi ? step.instructionSi : step.instruction}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 pt-0.5">
                    {!isUnlocked ? (
                      <Lock className="h-3.5 w-3.5 text-slate-400" />
                    ) : completed ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    ) : null}
                  </div>
                </button>

                {isActive && showWhy && (
                  <div className="mx-3 mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-2 text-[11px] text-slate-700 dark:text-slate-200">
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold text-sky-700 dark:text-sky-300">
                        {t('lab.whyDoWeDoThis')}{' '}
                      </span>
                      <span>{isSi ? step.whySi : step.why}</span>
                    </div>
                    {mode === 'guided' && !completed && (
                      <LabButton
                        size="xs"
                        variant="secondary"
                        onClick={() => handleSkipStep(step.id, idx)}
                      >
                        <SkipForward className="h-3 w-3" />
                        {t('lab.skipUnlockNext')}
                      </LabButton>
                    )}
                    {completed && idx + 1 < stepStatuses.length && (
                      <LabButton
                        size="xs"
                        variant="emerald"
                        onClick={() => setActiveStep(idx + 1)}
                      >
                        {t('lab.nextStep')}
                        <ChevronRight className="h-3 w-3" />
                      </LabButton>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {activeStepObj && !showWhy && mode === 'guided' && !activeStepObj.completed && (
          <div className="mt-2 flex justify-end">
            <LabButton
              size="xs"
              variant="secondary"
              onClick={() => handleSkipStep(activeStepObj.step.id, activeStepObj.idx)}
            >
              <SkipForward className="h-3 w-3" />
              {t('lab.skipUnlockNext')}
            </LabButton>
          </div>
        )}
      </div>
    </div>
  );
};
