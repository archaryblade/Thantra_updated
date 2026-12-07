import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Collapsible, Tabs } from 'radix-ui';
import {
  AlertTriangle,
  BookOpen,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  ClipboardCheck,
  Compass,
  Database,
  Flame,
  FlaskConical,
  Gauge,
  HelpCircle,
  Icon,
  Lock,
  PackageCheck,
  Plus,
  RotateCcw,
  Scale,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Table2,
  Thermometer,
  Timer,
  Trash2,
  Wrench,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { flaskConicalTitration } from '@lucide/lab';
import type { LabPractical } from '../../lib/labTypes.ts';
import type { ApparatusIconKind } from '../../lib/labWorkbenchData.ts';
import { getLocalizedPractical } from '../../lib/labCatalogSi.ts';
import {
  getWorkbenchDef,
  type LabWorkbenchMode,
  type WorkbenchApparatusItem,
  type WorkbenchBenchState,
  type WorkbenchEvalContext,
} from '../../lib/labWorkbenchDefs.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import { MathText } from '../MathText.tsx';
import { AppDialog, AppPopover } from '../ui.tsx';
import { LabButton } from './LabControls.tsx';
import { LabGraphPlotter } from './LabGraphPlotter.tsx';
import { PhysicsSims } from './PhysicsSims.tsx';
import { ChemistrySims } from './ChemistrySims.tsx';

export type RightDockTab = 'procedure' | 'data' | 'guide';

interface LabWorkbenchShellProps {
  practical: LabPractical;
  rows: Array<Record<string, number | string>>;
  onCaptureRow: (row: Record<string, number | string>) => void;
  onLoadSamples: () => void;
  onAddManualRow: () => void;
  onUpdateCell: (rowIdx: number, colKey: string, val: string) => void;
  onDeleteRow: (rowIdx: number) => void;
  onClearRows: () => void;
  flashMessage?: string | null;
  flashRowInfo?: { practicalId: string; rowIdx: number } | null;
  revealedAnswers: Record<string, boolean>;
  onToggleRevealAnswer: (id: string) => void;
}

function renderApparatusIcon(kind: ApparatusIconKind, sizeClass = 'h-4 w-4') {
  switch (kind) {
    case 'gauge':
      return <Gauge className={`${sizeClass} shrink-0 text-sky-500`} />;
    case 'balance':
      return <Scale className={`${sizeClass} shrink-0 text-emerald-500`} />;
    case 'electric':
      return <Zap className={`${sizeClass} shrink-0 text-amber-500`} />;
    case 'burner':
      return <Flame className={`${sizeClass} shrink-0 text-orange-500`} />;
    case 'thermal':
      return <Thermometer className={`${sizeClass} shrink-0 text-rose-500`} />;
    case 'optics':
      return <Compass className={`${sizeClass} shrink-0 text-violet-500`} />;
    case 'chemical':
      return <FlaskConical className={`${sizeClass} shrink-0 text-cyan-500`} />;
    case 'glassware':
      return <Icon iconNode={flaskConicalTitration} className={`${sizeClass} shrink-0 text-sky-400`} />;
    case 'specimen':
      return <Box className={`${sizeClass} shrink-0 text-indigo-400`} />;
    case 'timer':
      return <Timer className={`${sizeClass} shrink-0 text-teal-500`} />;
    case 'stand':
    default:
      return <Wrench className={`${sizeClass} shrink-0 text-slate-500 dark:text-slate-400`} />;
  }
}

export const LabWorkbenchShell: React.FC<LabWorkbenchShellProps> = ({
  practical,
  rows,
  onCaptureRow,
  onLoadSamples,
  onAddManualRow,
  onUpdateCell,
  onDeleteRow,
  onClearRows,
  flashMessage,
  flashRowInfo,
  revealedAnswers,
  onToggleRevealAnswer,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';

  const locPractical = useMemo(() => getLocalizedPractical(practical, lang), [practical, lang]);
  const def = useMemo(() => getWorkbenchDef(practical), [practical]);
  const preRiggedIds = useMemo(() => def.apparatus.map((a) => a.id), [def.apparatus]);

  const [mode, setMode] = useState<LabWorkbenchMode>('guided');
  const [benchScale, setBenchScale] = useState<75 | 85 | 100 | 115>(85);
  const [benchDragActive, setBenchDragActive] = useState<boolean>(false);
  const [activeStep, setActiveStep] = useState<number>(0);
  const [showWhy, setShowWhy] = useState<boolean>(false);
  const [boxCollapsed, setBoxCollapsed] = useState<boolean>(false);
  const [rightTab, setRightTab] = useState<RightDockTab>('procedure');
  const [inspectedItem, setInspectedItem] = useState<WorkbenchApparatusItem | null>(null);
  const [resetSignal, setResetSignal] = useState<number>(0);

  const [benchState, setBenchState] = useState<WorkbenchBenchState>(() => ({
    placedIds: [],
    interactions: {},
    skippedStepIds: [],
    attemptSeed: Date.now() % 100000,
    readingsCount: 0,
  }));

  const modeRef = useRef<LabWorkbenchMode>(mode);
  modeRef.current = mode;

  useEffect(() => {
    setActiveStep(0);
    setShowWhy(false);
    setInspectedItem(null);
    setRightTab('procedure');
    setBenchDragActive(false);
    setBenchState({
      placedIds: modeRef.current === 'sandbox' ? def.apparatus.map((a) => a.id) : [],
      interactions: {},
      skippedStepIds: [],
      attemptSeed: (Date.now() % 90000) + practical.id.length * 137,
      readingsCount: 0,
    });
    setResetSignal((n) => n + 1);
  }, [practical.id, def.apparatus]);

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

  const handlePlaceItem = useCallback((id: string) => {
    setBenchState((prev) => {
      if (prev.placedIds.includes(id)) return prev;
      return {
        ...prev,
        placedIds: [...prev.placedIds, id],
        interactions: { ...prev.interactions, interacted: true },
      };
    });
  }, []);

  const handleRemoveItem = useCallback((id: string) => {
    setBenchState((prev) => {
      if (!prev.placedIds.includes(id)) return prev;
      return {
        ...prev,
        placedIds: prev.placedIds.filter((pid) => pid !== id),
      };
    });
  }, []);

  const handleToggleItem = useCallback((id: string) => {
    setBenchState((prev) => {
      if (prev.placedIds.includes(id)) {
        return {
          ...prev,
          placedIds: prev.placedIds.filter((pid) => pid !== id),
        };
      }
      return {
        ...prev,
        placedIds: [...prev.placedIds, id],
        interactions: { ...prev.interactions, interacted: true },
      };
    });
  }, []);

  const handlePlaceAll = useCallback(() => {
    setBenchState((prev) => ({
      ...prev,
      placedIds: preRiggedIds,
      interactions: { ...prev.interactions, interacted: true },
    }));
  }, [preRiggedIds]);

  const handleClearTray = useCallback(() => {
    setBenchState((prev) => ({
      ...prev,
      placedIds: [],
    }));
  }, []);

  const handleModeChange = useCallback(
    (nextMode: LabWorkbenchMode) => {
      setMode(nextMode);
      if (nextMode === 'sandbox') {
        setBenchState((prev) => ({
          ...prev,
          placedIds: preRiggedIds,
        }));
      }
    },
    [preRiggedIds]
  );

  const handleResetBench = useCallback(() => {
    setActiveStep(0);
    setShowWhy(false);
    setBenchDragActive(false);
    setBenchState({
      placedIds: mode === 'sandbox' ? preRiggedIds : [],
      interactions: {},
      skippedStepIds: [],
      attemptSeed: (Date.now() % 90000) + 17,
      readingsCount: rows.length,
    });
    setResetSignal((n) => n + 1);
  }, [mode, preRiggedIds, rows.length]);

  const handleSkipStep = useCallback(
    (stepId: string, idx: number) => {
      setBenchState((prev) => {
        if (prev.skippedStepIds.includes(stepId)) return prev;
        return { ...prev, skippedStepIds: [...prev.skippedStepIds, stepId] };
      });
      if (idx + 1 < def.steps.length) {
        setActiveStep(idx + 1);
      }
    },
    [def.steps.length]
  );

  const handleBenchDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!benchDragActive) setBenchDragActive(true);
  };

  const handleBenchDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setBenchDragActive(false);
    }
  };

  const handleBenchDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setBenchDragActive(false);
    const droppedId = e.dataTransfer.getData('text/plain');
    if (droppedId && preRiggedIds.includes(droppedId)) {
      handlePlaceItem(droppedId);
    }
  };

  const completedStepsCount = stepStatuses.filter((s) => s.completed || s.skipped).length;
  const activeStepObj = stepStatuses[Math.min(activeStep, Math.max(0, stepStatuses.length - 1))];
  const placedCount = benchState.placedIds.length;
  const totalApparatus = def.apparatus.length;
  const allApparatusPlaced = mode === 'sandbox' || placedCount >= totalApparatus;
  const placedPct = totalApparatus > 0 ? Math.round((placedCount / totalApparatus) * 100) : 100;
  const stepPct = def.steps.length > 0 ? Math.round(((activeStep + 1) / def.steps.length) * 100) : 100;
  const hasErrors = activeMistakes.some((m) => m.severity === 'error');

  const allQuestions = useMemo(
    () => [
      ...locPractical.preLabQuestions.map((q, i) => ({ ...q, kind: t('lab.preLab'), id: `pre-${i}` })),
      ...locPractical.postLabQuestions.map((q, i) => ({ ...q, kind: t('lab.postLab'), id: `post-${i}` })),
    ],
    [locPractical.preLabQuestions, locPractical.postLabQuestions, t]
  );

  const benchWidthClass =
    benchScale === 75
      ? 'max-w-[440px] mx-auto [&>div]:space-y-2'
      : benchScale === 85
        ? 'max-w-[540px] mx-auto [&>div]:space-y-2.5'
        : benchScale === 100
          ? 'max-w-[680px] mx-auto'
          : 'w-full';

  return (
    <div
      data-testid="lab-workbench-shell"
      className="flex flex-col gap-3 md:flex-row md:items-start"
    >
      {/* LEFT PANE: Always-visible Collapsible Apparatus Box */}
      <aside
        data-testid="lab-apparatus-box"
        className={`glass-panel shrink-0 rounded-xl transition-all duration-200 ${
          !allApparatusPlaced
            ? 'border border-[var(--accent-primary)]/60 ring-1 ring-[var(--accent-primary)]/25'
            : ''
        } ${boxCollapsed ? 'w-full md:w-12' : 'w-full md:w-48 lg:w-52 xl:w-56'}`}
      >
        {boxCollapsed ? (
          <div className="flex items-center justify-between gap-2 p-2 md:flex-col md:py-2.5">
            <button
              type="button"
              onClick={() => setBoxCollapsed(false)}
              title={t('lab.expandBox')}
              aria-label={t('lab.expandBox')}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-500/10 text-slate-700 hover:bg-slate-500/20 dark:text-slate-200"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <div className="font-mono text-[10px] font-bold text-sky-600 tabular-nums dark:text-sky-400">
              {placedCount}/{totalApparatus}
            </div>
            <div className="flex flex-row flex-wrap gap-1.5 md:flex-col">
              {def.apparatus.map((item) => {
                const isPlaced = benchState.placedIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleToggleItem(item.id)}
                    title={`${isSi ? item.nameSi : item.name} — ${isPlaced ? t('lab.placed') : t('lab.placeOnBench')}`}
                    className={`flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
                      isPlaced
                        ? 'border-emerald-500/50 bg-emerald-500/15'
                        : 'border-slate-200/70 bg-slate-500/5 hover:border-[var(--accent-primary)] dark:border-white/10'
                    }`}
                  >
                    {renderApparatusIcon(item.iconKind, 'h-3.5 w-3.5')}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="p-2.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-xs font-bold text-slate-900 dark:text-white">
                  {t('lab.apparatusBox')}
                </h3>
                <p className="font-mono text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                  {t('lab.placedProgress', { placed: placedCount, total: totalApparatus })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBoxCollapsed(true)}
                title={t('lab.collapseBox')}
                aria-label={t('lab.collapseBox')}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-500/15 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>

            {/* Placement progress bar */}
            <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-300"
                style={{ width: `${placedPct}%` }}
              />
            </div>

            {/* Tray quick actions */}
            <div className="mb-2 flex items-center gap-1.5">
              <LabButton
                size="xs"
                variant={placedCount < totalApparatus ? 'primary' : 'secondary'}
                disabled={placedCount >= totalApparatus}
                onClick={handlePlaceAll}
                className="flex-1"
              >
                {t('lab.placeAll')}
              </LabButton>
              <LabButton
                size="xs"
                variant="secondary"
                disabled={placedCount === 0}
                onClick={handleClearTray}
                className="px-2"
              >
                {t('lab.resetTray')}
              </LabButton>
            </div>

            {!allApparatusPlaced && (
              <p className="mb-2 rounded-md bg-[var(--accent-soft)] px-2 py-1 text-[10px] font-medium leading-tight text-slate-700 dark:text-slate-200">
                {t('lab.clickOrDragPlace')}
              </p>
            )}

            {/* Apparatus Grid */}
            <div className="grid max-h-[380px] grid-cols-2 gap-1.5 overflow-y-auto pr-0.5 md:grid-cols-1">
              {def.apparatus.map((item) => {
                const isPlaced = benchState.placedIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', item.id);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    onClick={() => handleToggleItem(item.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggleItem(item.id);
                      }
                    }}
                    title={isPlaced ? t('lab.removeItem') : t('lab.placeOnBench')}
                    className={`group relative flex cursor-pointer items-center gap-2 rounded-lg border p-1.5 text-left transition-colors ${
                      isPlaced
                        ? 'border-emerald-500/45 bg-emerald-500/10 dark:bg-emerald-500/12'
                        : 'glass-subtle hover:border-[var(--accent-primary)]'
                    }`}
                  >
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-500/10">
                      {renderApparatusIcon(item.iconKind, 'h-4 w-4')}
                    </div>

                    <div className="min-w-0 flex-1 pr-10">
                      <div className="truncate text-[11px] font-semibold text-slate-900 dark:text-white">
                        {isSi ? item.nameSi : item.name}
                      </div>
                      <div className="truncate font-mono text-[9.5px] text-slate-500 dark:text-slate-400">
                        {isSi ? item.specSi : item.spec}
                      </div>
                    </div>

                    <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspectedItem(item);
                          handleSetInteraction('inspectedApparatus', true);
                        }}
                        title={t('lab.inspect')}
                        aria-label={`${t('lab.inspect')} ${isSi ? item.nameSi : item.name}`}
                        className="rounded p-0.5 text-slate-400 hover:bg-slate-500/15 hover:text-sky-500"
                      >
                        <ZoomIn className="h-3.5 w-3.5" />
                      </button>
                      {isPlaced ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <span className="rounded bg-[var(--accent-soft)] px-1 py-0.5 font-mono text-[9px] font-bold text-[var(--accent-primary)]">
                          +
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </aside>

      {/* CENTER PANE: Scaled Anti-Jump Simulation Bench */}
      <section
        onDragOver={handleBenchDragOver}
        onDragLeave={handleBenchDragLeave}
        onDrop={handleBenchDrop}
        className="min-w-0 flex-1 space-y-2.5"
      >
        {/* Fixed-Height HUD Toolbar (Mode + Bench Scale + Alerts + Reset) */}
        <div className="glass-panel flex min-h-[42px] flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-1.5">
          <div className="flex items-center gap-2">
            <Tabs.Root value={mode} onValueChange={(v) => handleModeChange(v as LabWorkbenchMode)}>
              <Tabs.List className="glass-subtle inline-flex rounded-lg p-0.5">
                <Tabs.Trigger
                  value="guided"
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:text-slate-900 data-[state=active]:accent-btn data-[state=active]:shadow-sm dark:text-slate-300 dark:hover:text-white"
                >
                  <PackageCheck className="h-3.5 w-3.5" />
                  {t('lab.guidedMode')}
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="sandbox"
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:text-slate-900 data-[state=active]:accent-btn data-[state=active]:shadow-sm dark:text-slate-300 dark:hover:text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {t('lab.sandboxMode')}
                </Tabs.Trigger>
              </Tabs.List>
            </Tabs.Root>

            <span className="hidden font-mono text-[11px] font-medium text-slate-600 tabular-nums dark:text-slate-300 lg:inline">
              {completedStepsCount}/{def.steps.length} {t('lab.stepsLabel')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Bench Scale / Fit Control */}
            <div
              className="glass-subtle inline-flex h-7 items-center gap-0.5 rounded-md px-1 text-[11px]"
              aria-label={t('lab.benchScale')}
            >
              <button
                type="button"
                onClick={() =>
                  setBenchScale((s) => (s === 115 ? 100 : s === 100 ? 85 : 75))
                }
                disabled={benchScale === 75}
                aria-label={t('lab.zoomOut')}
                title={t('lab.zoomOut')}
                className="flex h-5 w-5 items-center justify-center rounded text-slate-600 hover:bg-slate-500/15 disabled:opacity-35 dark:text-slate-300"
              >
                <ZoomOut className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setBenchScale(85)}
                title={t('lab.fitBench')}
                className="px-1.5 font-mono text-[10.5px] font-semibold text-slate-700 tabular-nums hover:text-[var(--accent-primary)] dark:text-slate-200"
              >
                {benchScale}%
              </button>
              <button
                type="button"
                onClick={() =>
                  setBenchScale((s) => (s === 75 ? 85 : s === 85 ? 100 : 115))
                }
                disabled={benchScale === 115}
                aria-label={t('lab.zoomIn')}
                title={t('lab.zoomIn')}
                className="flex h-5 w-5 items-center justify-center rounded text-slate-600 hover:bg-slate-500/15 disabled:opacity-35 dark:text-slate-300"
              >
                <ZoomIn className="h-3 w-3" />
              </button>
            </div>
            {/* Fixed-slot Alert Popover Pill (zero height shift!) */}
            {activeMistakes.length > 0 ? (
              <AppPopover
                align="end"
                widthClass="w-96"
                trigger={
                  <button
                    type="button"
                    className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[11px] font-semibold transition-colors ${
                      hasErrors
                        ? 'border-rose-500/45 bg-rose-500/15 text-rose-700 hover:bg-rose-500/25 dark:text-rose-200'
                        : 'border-amber-500/45 bg-amber-500/15 text-amber-800 hover:bg-amber-500/25 dark:text-amber-200'
                    }`}
                  >
                    {hasErrors ? (
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                    )}
                    <span className="max-w-[160px] truncate">
                      {t('lab.alertsLabel', { count: activeMistakes.length })}
                    </span>
                  </button>
                }
              >
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {t('lab.alertsLabel', { count: activeMistakes.length })}
                  </div>
                  {activeMistakes.map((rule) => {
                    const isErr = rule.severity === 'error';
                    return (
                      <div
                        key={rule.id}
                        className={`rounded-lg border p-2.5 text-xs ${
                          isErr
                            ? 'border-rose-500/35 bg-rose-500/10 text-rose-900 dark:text-rose-100'
                            : 'border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-100'
                        }`}
                      >
                        <div className="font-semibold">
                          {isSi ? rule.titleSi : rule.title}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed opacity-90">
                          {isSi ? rule.messageSi : rule.message}
                        </p>
                        <p className="mt-1 text-[10.5px] opacity-80">
                          <span className="font-semibold">{t('lab.whyDoWeDoThis')} </span>
                          {isSi ? rule.whySi : rule.why}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </AppPopover>
            ) : (
              <span className="hidden h-7 items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 xl:inline-flex">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {mode === 'sandbox' ? t('lab.sandboxMode') : t('lab.benchReady')}
              </span>
            )}

            <LabButton size="xs" variant="secondary" onClick={handleResetBench}>
              <RotateCcw className="h-3 w-3" />
              {t('lab.resetBench')}
            </LabButton>
          </div>
        </div>

        {/* Active Simulation Bench Card */}
        <div
          className={`glass-panel rounded-xl p-3 transition-colors ${
            benchDragActive ? 'ring-2 ring-[var(--accent-primary)]' : ''
          }`}
        >
          {/* Compact 1-line Aim Header + On-Bench Kit Chips */}
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/60 pb-2 dark:border-white/10">
            <p
              title={locPractical.aim}
              className="min-w-0 flex-1 truncate text-[11.5px] text-slate-600 dark:text-slate-300"
            >
              <span className="font-semibold text-slate-900 dark:text-white">{t('lab.aim')}: </span>
              {locPractical.aim}
            </p>
            {allApparatusPlaced && (
              <div className="flex flex-wrap items-center gap-1">
                {def.apparatus.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setInspectedItem(item);
                      handleSetInteraction('inspectedApparatus', true);
                    }}
                    title={isSi ? `${item.nameSi} · ${item.specSi}` : `${item.name} · ${item.spec}`}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-500/25 bg-emerald-500/8 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 hover:border-[var(--accent-primary)] dark:text-slate-200"
                  >
                    {renderApparatusIcon(item.iconKind, 'h-3 w-3')}
                    <span className="max-w-[82px] truncate">{isSi ? item.nameSi : item.name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Scaled Simulation Area + Interactive Bench Assembly Overlay */}
          <div className="relative">
            <div
              style={
                practical.simEngine !== 'mechanics_osc'
                  ? ({ zoom: benchScale / 100 } as React.CSSProperties)
                  : undefined
              }
              className={`${
                practical.simEngine === 'mechanics_osc' ? benchWidthClass : 'w-full'
              } transition-opacity duration-200 ${
                !allApparatusPlaced ? 'pointer-events-none select-none opacity-20 blur-[0.5px]' : ''
              }`}
            >
              {practical.subject === 'physics' ? (
                <PhysicsSims
                  practical={locPractical}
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
                  practical={locPractical}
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
            </div>

            {/* Interactive Drop-Zone Bench Staging Overlay when apparatus is being set up */}
            {!allApparatusPlaced && (
              <div
                data-testid="lab-assembly-overlay"
                className="absolute inset-0 z-10 flex items-center justify-center rounded-xl border border-dashed border-[var(--accent-primary)]/55 bg-slate-950/75 p-3 backdrop-blur-sm"
              >
                <div className="w-full max-w-xl space-y-3 rounded-xl border border-white/15 bg-slate-900/95 p-4 text-slate-100 shadow-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-bold text-white">
                        <PackageCheck className="h-4 w-4 text-sky-400" />
                        <span>{t('lab.assembleTitle')}</span>
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[10px] text-sky-300 tabular-nums">
                          {placedCount}/{totalApparatus}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-300">{t('lab.assembleHint')}</p>
                    </div>
                    <LabButton size="xs" variant="primary" onClick={handlePlaceAll}>
                      {t('lab.placeAll')}
                    </LabButton>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {def.apparatus.map((item) => {
                      const isPlaced = benchState.placedIds.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleToggleItem(item.id)}
                          className={`flex items-center gap-2 rounded-lg border p-2 text-left transition-all ${
                            isPlaced
                              ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-100'
                              : 'border-dashed border-slate-600 bg-slate-800/70 text-slate-300 hover:border-sky-400 hover:bg-slate-800'
                          }`}
                        >
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-950/60">
                            {renderApparatusIcon(item.iconKind, 'h-4 w-4')}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[10.5px] font-semibold">
                              {isSi ? item.nameSi : item.name}
                            </div>
                            <div className="truncate font-mono text-[9px] text-slate-400">
                              {isSi ? item.slotLabelSi : item.slotLabel}
                            </div>
                          </div>
                          {isPlaced ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          ) : (
                            <Plus className="h-3.5 w-3.5 shrink-0 text-sky-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Fixed-height Bench Footer Bar (never shifts vertically) */}
          <div className="mt-2.5 flex min-h-[26px] items-center justify-between gap-2 border-t border-slate-200/70 pt-2 text-[11px] dark:border-white/10">
            <div className="min-w-0 flex-1 truncate">
              {flashMessage ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{flashMessage}</span>
                </span>
              ) : (
                <span className="truncate text-slate-500 dark:text-slate-400">
                  {isSi
                    ? 'උපකරණ ඇදගෙන යන්න හෝ ස්ලයිඩර වෙනස් කර පාඨාංකය සටහන් කරන්න.'
                    : 'Manipulate apparatus directly, inspect scales, and record readings.'}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setRightTab('data')}
              className="inline-flex shrink-0 items-center gap-1 font-mono font-semibold text-sky-600 hover:underline dark:text-sky-400"
            >
              <Table2 className="h-3.5 w-3.5" />
              {t('lab.dataGraphTab')} ({rows.length})
            </button>
          </div>
        </div>
      </section>

      {/* RIGHT SIDE DOCK: Tabbed Procedure / Data & Graph / Guide & Viva */}
      <aside className="glass-panel w-full shrink-0 rounded-xl md:sticky md:top-3 md:w-[290px] lg:w-[340px] xl:w-[390px]">
        <Tabs.Root value={rightTab} onValueChange={(v) => setRightTab(v as RightDockTab)}>
          <Tabs.List className="grid grid-cols-3 gap-1 border-b border-slate-200/70 p-2 dark:border-white/10">
            <Tabs.Trigger
              value="procedure"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:text-slate-900 data-[state=active]:accent-btn data-[state=active]:shadow-sm dark:text-slate-300 dark:hover:text-white"
            >
              <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t('lab.procedureTab')}</span>
            </Tabs.Trigger>
            <Tabs.Trigger
              value="data"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:text-slate-900 data-[state=active]:accent-btn data-[state=active]:shadow-sm dark:text-slate-300 dark:hover:text-white"
            >
              <Table2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {t('lab.dataGraphTab')} ({rows.length})
              </span>
            </Tabs.Trigger>
            <Tabs.Trigger
              value="guide"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:text-slate-900 data-[state=active]:accent-btn data-[state=active]:shadow-sm dark:text-slate-300 dark:hover:text-white"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t('lab.guideVivaTab')}</span>
            </Tabs.Trigger>
          </Tabs.List>

          {/* TAB 1: PROCEDURE (lab.ap.lk-inspired Do Now + Why + Locked Next + Stepper) */}
          <Tabs.Content value="procedure" className="space-y-3 p-3.5 md:max-h-[calc(100vh-10rem)] md:overflow-y-auto">
            {activeStepObj && (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-[11px] font-semibold text-sky-600 tabular-nums dark:text-sky-400">
                      {t('lab.stepProgress', { cur: activeStep + 1, total: def.steps.length })}
                    </span>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {completedStepsCount}/{def.steps.length} ✓
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${stepPct}%` }}
                    />
                  </div>
                  <h4 className="pt-0.5 text-sm font-bold leading-snug text-slate-900 dark:text-white">
                    {isSi ? activeStepObj.step.titleSi : activeStepObj.step.title}
                  </h4>
                </div>

                {/* Highlighted "Do now" card */}
                <div className="rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--accent-soft)] p-3">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--accent-hover)] dark:text-sky-300">
                      {t('lab.doNow')}
                    </span>
                    {activeStepObj.completed ? (
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {t('lab.taskComplete')}
                      </span>
                    ) : activeStepObj.skipped ? (
                      <span className="font-mono text-[10.5px] font-semibold text-amber-600 dark:text-amber-400">
                        {t('lab.skipped')}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-100">
                    {isSi ? activeStepObj.step.instructionSi : activeStepObj.step.instruction}
                  </p>
                </div>

                {/* Collapsible "Why do we do this?" */}
                <Collapsible.Root
                  open={showWhy}
                  onOpenChange={setShowWhy}
                  className="glass-subtle rounded-lg"
                >
                  <Collapsible.Trigger asChild>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-sky-700 hover:bg-slate-500/5 dark:text-sky-300"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <HelpCircle className="h-3.5 w-3.5" />
                        {t('lab.whyDoWeDoThis')}
                      </span>
                      {showWhy ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                    </button>
                  </Collapsible.Trigger>
                  <Collapsible.Content className="border-t border-slate-200/60 px-3 py-2 text-[11.5px] leading-relaxed text-slate-700 dark:border-white/10 dark:text-slate-300">
                    {isSi ? activeStepObj.step.whySi : activeStepObj.step.why}
                  </Collapsible.Content>
                </Collapsible.Root>

                {/* Locked next step preview (when guided step is locked) */}
                {mode === 'guided' &&
                  activeStep + 1 < stepStatuses.length &&
                  !unlockedMask[activeStep + 1] && (
                    <div className="flex items-center gap-2 rounded-lg border border-slate-200/70 bg-slate-500/5 px-3 py-2 text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      <span>{t('lab.lockedNext')}</span>
                    </div>
                  )}

                {/* Prev / Skip / Next Navigation Bar */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <LabButton
                    size="xs"
                    variant="secondary"
                    disabled={activeStep === 0}
                    onClick={() => setActiveStep((s) => Math.max(0, s - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    {t('lab.prevStep')}
                  </LabButton>

                  <div className="flex items-center gap-1.5">
                    {mode === 'guided' && !activeStepObj.completed && (
                      <LabButton
                        size="xs"
                        variant="secondary"
                        onClick={() => handleSkipStep(activeStepObj.step.id, activeStepObj.idx)}
                      >
                        <SkipForward className="h-3 w-3" />
                        {t('lab.skipUnlockNext')}
                      </LabButton>
                    )}
                    <LabButton
                      size="xs"
                      variant={activeStepObj.completed ? 'emerald' : 'primary'}
                      disabled={
                        activeStep + 1 >= def.steps.length ||
                        !unlockedMask[activeStep + 1]
                      }
                      onClick={() =>
                        setActiveStep((s) => Math.min(def.steps.length - 1, s + 1))
                      }
                    >
                      {t('lab.nextStep')}
                      <ChevronRight className="h-3.5 w-3.5" />
                    </LabButton>
                  </div>
                </div>
              </>
            )}

            {/* Compact Step Index List */}
            <div className="space-y-1.5 border-t border-slate-200/60 pt-3 dark:border-white/10">
              {stepStatuses.map(({ step, idx, completed, skipped }) => {
                const isUnlocked = unlockedMask[idx];
                const isActive = idx === activeStep;
                return (
                  <button
                    key={step.id}
                    type="button"
                    disabled={!isUnlocked}
                    onClick={() => setActiveStep(idx)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors disabled:cursor-not-allowed ${
                      isActive
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] font-semibold text-slate-900 dark:text-white'
                        : isUnlocked
                          ? 'glass-subtle text-slate-700 hover:border-slate-300 dark:text-slate-300'
                          : 'border-slate-200/40 bg-slate-500/5 text-slate-400 dark:border-white/5 dark:text-slate-500'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[10px] font-bold ${
                          completed
                            ? 'bg-emerald-600 text-white'
                            : isActive
                              ? 'bg-[var(--accent-primary)] text-white'
                              : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {completed ? '✓' : idx + 1}
                      </span>
                      <span className="truncate">{isSi ? step.titleSi : step.title}</span>
                    </div>
                    <div className="shrink-0">
                      {!isUnlocked ? (
                        <Lock className="h-3 w-3 text-slate-400" />
                      ) : completed ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      ) : skipped ? (
                        <span className="font-mono text-[10px] text-amber-600 dark:text-amber-400">
                          {t('lab.skipped')}
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Mistake Details Inside Scrollable Panel */}
            {activeMistakes.length > 0 && (
              <div className="space-y-2 border-t border-slate-200/60 pt-3 dark:border-white/10">
                {activeMistakes.map((rule) => {
                  const isErr = rule.severity === 'error';
                  return (
                    <div
                      key={rule.id}
                      role="alert"
                      className={`rounded-lg border p-2.5 text-xs ${
                        isErr
                          ? 'border-rose-500/40 bg-rose-500/10 text-rose-900 dark:text-rose-100'
                          : 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-100'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-semibold">
                        {isErr ? (
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                        )}
                        {isSi ? rule.titleSi : rule.title}
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed opacity-90">
                        {isSi ? rule.messageSi : rule.message}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </Tabs.Content>

          {/* TAB 2: READINGS TABLE + LIVE GRAPH PLOTTER */}
          <Tabs.Content value="data" className="space-y-3 p-3.5 md:max-h-[calc(100vh-10rem)] md:overflow-y-auto">
            <div>
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                  {t('lab.readingsTable')}
                  {rows.length > 0 && (
                    <span className="ml-1.5 font-mono font-normal text-sky-600 tabular-nums dark:text-sky-400">
                      ({rows.length})
                    </span>
                  )}
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  <LabButton size="xs" variant="active" onClick={onLoadSamples}>
                    <Database className="h-3 w-3" />
                    {t('lab.loadSampleData')}
                  </LabButton>
                  <LabButton size="xs" variant="secondary" onClick={onAddManualRow}>
                    <Plus className="h-3 w-3" />
                    {t('lab.addManualRow')}
                  </LabButton>
                  {rows.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearRows}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-600 transition-colors hover:bg-rose-500/20 dark:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                      {t('lab.clearReadings')}
                    </button>
                  )}
                </div>
              </div>

              {rows.length > 0 ? (
                <div className="overflow-x-auto rounded-lg border border-slate-200/70 dark:border-white/10">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100/80 text-[10.5px] font-semibold text-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
                      <tr>
                        {locPractical.tableColumns.map((col) => (
                          <th key={col.key} className="whitespace-nowrap px-2 py-1.5">
                            {col.label}
                            {col.unit ? ` (${col.unit})` : ''}
                          </th>
                        ))}
                        <th className="w-7 px-1 py-1.5" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                      {rows.map((row, rIdx) => {
                        const isNewRow =
                          flashRowInfo?.practicalId === practical.id && flashRowInfo.rowIdx === rIdx;
                        return (
                          <tr
                            key={rIdx}
                            className={
                              isNewRow
                                ? 'bg-emerald-500/15 ring-1 ring-inset ring-emerald-500/50 transition-colors'
                                : 'transition-colors odd:bg-slate-500/[0.03]'
                            }
                          >
                            {locPractical.tableColumns.map((col) => (
                              <td key={col.key} className="px-1 py-1">
                                <input
                                  type="text"
                                  value={String(row[col.key] ?? '')}
                                  onChange={(e) => onUpdateCell(rIdx, col.key, e.target.value)}
                                  className="w-full min-w-[48px] rounded border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-xs text-slate-900 tabular-nums focus:border-[var(--accent-primary)] focus:bg-slate-500/10 focus:outline-none dark:text-slate-100"
                                />
                              </td>
                            ))}
                            <td className="px-1 py-1 text-right">
                              <button
                                type="button"
                                onClick={() => onDeleteRow(rIdx)}
                                aria-label={t('common.delete')}
                                className="rounded p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-300 px-3 py-5 text-center text-xs text-slate-500 dark:border-white/15 dark:text-slate-400">
                  {isSi
                    ? 'සමාකරණයෙන් “පාඨාංකය සටහන් කරන්න” ඔබන්න හෝ නියැදි දත්ත පූරණය කරන්න.'
                    : 'Adjust controls and click "Record Reading", or load sample readings above.'}
                </div>
              )}
            </div>

            <LabGraphPlotter practical={practical} rows={rows} />
          </Tabs.Content>

          {/* TAB 3: GUIDE, THEORY, PRECAUTIONS & VIVA QUESTIONS */}
          <Tabs.Content value="guide" className="space-y-3 p-3.5 md:max-h-[calc(100vh-10rem)] md:overflow-y-auto">
            {/* Theory */}
            <div className="glass-subtle rounded-lg p-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <BookOpen className="h-3.5 w-3.5 text-sky-500" />
                {t('lab.theoryEquations')}
              </div>
              <div className="overflow-x-auto text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                <MathText text={locPractical.theoryFormula} />
              </div>
            </div>

            {/* Apparatus & Precautions */}
            <div className="glass-subtle rounded-lg p-3 text-xs text-slate-700 dark:text-slate-300">
              <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                {t('lab.precautions')}
              </div>
              <p className="mb-2 text-[11px] leading-relaxed">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {t('lab.apparatus')}:{' '}
                </span>
                {locPractical.apparatus.join(' · ')}
              </p>
              <ul className="list-disc space-y-1 pl-4 text-[11.5px]">
                {locPractical.precautions.map((p, idx) => (
                  <li key={idx}>{p}</li>
                ))}
              </ul>
            </div>

            {/* Pre-Lab & Post-Lab Viva Questions */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <ClipboardCheck className="h-3.5 w-3.5 text-emerald-500" />
                {t('lab.prePostQuestions')} ({allQuestions.length})
              </div>
              {allQuestions.map((item) => {
                const shown = Boolean(revealedAnswers[item.id]);
                return (
                  <div key={item.id} className="glass-subtle rounded-lg p-2.5 text-xs">
                    <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                      {item.kind}
                    </div>
                    <div className="mt-0.5 overflow-x-auto font-medium text-slate-900 dark:text-white">
                      <MathText text={item.q} />
                    </div>
                    {shown && (
                      <div className="mt-1.5 overflow-x-auto rounded bg-emerald-500/10 px-2 py-1 text-emerald-800 dark:text-emerald-200">
                        <MathText text={item.a} />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleRevealAnswer(item.id)}
                      className="mt-1.5 font-medium text-sky-600 hover:underline dark:text-sky-400"
                    >
                      {shown ? t('lab.hideAnswer') : t('lab.showAnswer')}
                    </button>
                  </div>
                );
              })}
            </div>
          </Tabs.Content>
        </Tabs.Root>
      </aside>

      {/* Apparatus Zoom / Spec Inspection Dialog (Zero bench layout shift) */}
      <AppDialog
        open={Boolean(inspectedItem)}
        onOpenChange={(open) => {
          if (!open) setInspectedItem(null);
        }}
        title={inspectedItem ? (isSi ? inspectedItem.nameSi : inspectedItem.name) : ''}
        description={t('lab.apparatusBox')}
        maxWidthClass="max-w-md"
      >
        {inspectedItem && (
          <div className="mt-4 space-y-3 text-xs">
            <div className="flex items-center gap-3 rounded-xl border border-slate-200/70 bg-slate-500/5 p-3 dark:border-white/10">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-500/10">
                {renderApparatusIcon(inspectedItem.iconKind, 'h-6 w-6')}
              </div>
              <div className="min-w-0">
                <div className="font-mono text-xs font-semibold text-sky-600 dark:text-sky-300">
                  {isSi ? inspectedItem.specSi : inspectedItem.spec}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {isSi ? inspectedItem.slotLabelSi : inspectedItem.slotLabel}
                </div>
              </div>
            </div>
            <p className="leading-relaxed text-slate-700 dark:text-slate-200">
              {isSi ? inspectedItem.roleSi : inspectedItem.role}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              {!benchState.placedIds.includes(inspectedItem.id) && (
                <LabButton
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    handlePlaceItem(inspectedItem.id);
                    setInspectedItem(null);
                  }}
                >
                  {t('lab.placeOnBench')}
                </LabButton>
              )}
              <LabButton size="sm" variant="secondary" onClick={() => setInspectedItem(null)}>
                {t('common.close')}
              </LabButton>
            </div>
          </div>
        )}
      </AppDialog>
    </div>
  );
};
