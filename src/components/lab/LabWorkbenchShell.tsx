import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Collapsible, Tabs } from 'radix-ui';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Database,
  HelpCircle,
  Layers,
  Lock,
  MapPin,
  MonitorPlay,
  PackageCheck,
  Plus,
  RotateCcw,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Table2,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { LabPractical } from '../../lib/labTypes.ts';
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
import { ApparatusGraphic } from './ApparatusGraphic.tsx';
import { BenchAssemblyCanvas } from './BenchAssemblyCanvas.tsx';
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
  const [benchZoomPct, setBenchZoomPct] = useState<'auto' | 100 | 115 | 130>('auto');
  const [activeStep, setActiveStep] = useState<number>(0);
  const [showWhy, setShowWhy] = useState<boolean>(false);
  const [boxCollapsed, setBoxCollapsed] = useState<boolean>(false);
  const [rightCollapsed, setRightCollapsed] = useState<boolean>(false);
  const [rightTab, setRightTab] = useState<RightDockTab>('procedure');
  const [inspectedItem, setInspectedItem] = useState<WorkbenchApparatusItem | null>(null);
  const [draggingApparatusId, setDraggingApparatusId] = useState<string | null>(null);
  const [manualStageView, setManualStageView] = useState<'assembly' | 'live' | null>(null);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  });

  const stageHostRef = useRef<HTMLDivElement | null>(null);
  const [stageContainerWidth, setStageContainerWidth] = useState<number>(960);

  const [benchState, setBenchState] = useState<WorkbenchBenchState>(() => ({
    placedIds: [],
    interactions: {},
    skippedStepIds: [],
    attemptSeed: Date.now() % 100000,
    readingsCount: 0,
  }));

  const modeRef = useRef<LabWorkbenchMode>(mode);
  modeRef.current = mode;

  // Responsive viewport + ResizeObserver so workbench scales cleanly to whatever the user's screen can see
  useEffect(() => {
    const updateViewport = () => {
      setViewportSize({ w: window.innerWidth, h: window.innerHeight });
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  useEffect(() => {
    const el = stageHostRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w && w > 0) setStageContainerWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setActiveStep(0);
    setShowWhy(false);
    setInspectedItem(null);
    setRightTab('procedure');
    setDraggingApparatusId(null);
    setManualStageView(null);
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
        }, 550);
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
    setManualStageView(null);
    setBenchState((prev) => ({
      ...prev,
      placedIds: preRiggedIds,
      interactions: { ...prev.interactions, interacted: true },
    }));
  }, [preRiggedIds]);

  const handleClearTray = useCallback(() => {
    setManualStageView(null);
    setBenchState((prev) => ({
      ...prev,
      placedIds: [],
    }));
  }, []);

  const handleModeChange = useCallback(
    (nextMode: LabWorkbenchMode) => {
      setMode(nextMode);
      setManualStageView(null);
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
    setDraggingApparatusId(null);
    setManualStageView(null);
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

  const completedStepsCount = stepStatuses.filter((s) => s.completed || s.skipped).length;
  const activeStepObj = stepStatuses[Math.min(activeStep, Math.max(0, stepStatuses.length - 1))];
  const placedCount = benchState.placedIds.length;
  const totalApparatus = def.apparatus.length;
  const allApparatusPlaced = mode === 'sandbox' || placedCount >= totalApparatus;
  const placedPct = totalApparatus > 0 ? Math.round((placedCount / totalApparatus) * 100) : 100;
  const stepPct = def.steps.length > 0 ? Math.round(((activeStep + 1) / def.steps.length) * 100) : 100;
  const hasErrors = activeMistakes.some((m) => m.severity === 'error');

  // Decide whether we show the interactive Konva Bench Assembly Stage or the Live Simulation Stage
  const effectiveStageView: 'assembly' | 'live' =
    manualStageView ?? (allApparatusPlaced ? 'live' : 'assembly');

  const nextTargetItemId = useMemo(() => {
    const placedSet = new Set(benchState.placedIds);
    return def.apparatus.find((a) => !placedSet.has(a.id))?.id ?? null;
  }, [def.apparatus, benchState.placedIds]);

  const allQuestions = useMemo(
    () => [
      ...locPractical.preLabQuestions.map((q, i) => ({ ...q, kind: t('lab.preLab'), id: `pre-${i}` })),
      ...locPractical.postLabQuestions.map((q, i) => ({ ...q, kind: t('lab.postLab'), id: `post-${i}` })),
    ],
    [locPractical.preLabQuestions, locPractical.postLabQuestions, t]
  );

  // Full-viewport dynamic scaling: fill available height & width cleanly without artificial caps
  const minWorkbenchHeightPx = Math.max(460, viewportSize.h - 148);
  const autoScaleHint =
    benchZoomPct === 'auto'
      ? Math.round(Math.max(95, Math.min(135, (stageContainerWidth / 820) * 100)))
      : benchZoomPct;

  const isAssemblyStep = activeStepObj?.step.id === 'assemble_apparatus';

  return (
    <div
      data-testid="lab-workbench-shell"
      style={{ minHeight: `${minWorkbenchHeightPx}px` }}
      className="relative flex w-full flex-col gap-2.5 lg:flex-row lg:items-stretch"
    >
      {/* LEFT PANEL: Collapsible Apparatus Box (Matches screenshot left equipment box) */}
      <aside
        data-testid="lab-apparatus-box"
        className={`relative shrink-0 rounded-2xl border transition-all duration-200 ${
          !allApparatusPlaced
            ? 'border-amber-500/45 bg-amber-50/95 text-stone-900 shadow-xl ring-1 ring-teal-500/25 backdrop-blur-xl dark:bg-gradient-to-b dark:from-amber-950/90 dark:via-stone-900/95 dark:to-stone-950/95 dark:text-amber-50'
            : 'glass-panel text-slate-900 dark:text-slate-100'
        } ${boxCollapsed ? 'w-full lg:w-14' : 'w-full lg:w-64 xl:w-72'}`}
      >
        {/* Edge Collapse Handle (< / >) matching screenshot */}
        <button
          type="button"
          onClick={() => setBoxCollapsed((c) => !c)}
          title={boxCollapsed ? t('lab.expandBox') : t('lab.collapseBox')}
          aria-label={boxCollapsed ? t('lab.expandBox') : t('lab.collapseBox')}
          className="hidden lg:flex absolute -right-3 top-1/2 z-20 h-14 w-6 -translate-y-1/2 items-center justify-center rounded-r-lg border border-l-0 border-amber-400/50 bg-amber-50 text-amber-900 shadow-lg hover:bg-amber-100 dark:border-amber-500/40 dark:bg-stone-900/95 dark:text-amber-200 dark:hover:bg-stone-800 dark:hover:text-white"
        >
          {boxCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>

        {boxCollapsed ? (
          <div className="flex items-center justify-between gap-2 p-2 lg:flex-col lg:py-3">
            <button
              type="button"
              onClick={() => setBoxCollapsed(false)}
              title={t('lab.expandBox')}
              aria-label={t('lab.expandBox')}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-500/15 hover:bg-slate-500/25"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <div className="font-mono text-[10.5px] font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {placedCount}/{totalApparatus}
            </div>
            <div className="flex flex-row flex-wrap gap-1.5 lg:flex-col">
              {def.apparatus.map((item) => {
                const isPlaced = benchState.placedIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleToggleItem(item.id)}
                    title={`${isSi ? item.nameSi : item.name} — ${isPlaced ? t('lab.placed') : t('lab.placeOnBench')}`}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border p-1 transition-colors ${
                      isPlaced
                        ? 'border-emerald-500/60 bg-emerald-500/15'
                        : 'border-stone-300/70 bg-white/75 hover:border-teal-500 dark:border-white/15 dark:bg-black/25 dark:hover:border-teal-400'
                    }`}
                  >
                    <ApparatusGraphic name={item.name} iconKind={item.iconKind} className="h-7 w-7" />
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex h-full flex-col p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold tracking-tight">
                  {t('lab.apparatusBox')}
                </h3>
                <p className="font-mono text-[11px] opacity-75 tabular-nums">
                  {t('lab.placedProgress', { placed: placedCount, total: totalApparatus })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBoxCollapsed(true)}
                title={t('lab.collapseBox')}
                aria-label={t('lab.collapseBox')}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-slate-500/15 lg:hidden"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>

            {/* Progress Bar */}
            <div className="mb-2.5 h-2 w-full overflow-hidden rounded-full bg-stone-900/15 dark:bg-black/35">
              <div
                className="h-full rounded-full bg-amber-500 dark:bg-amber-400 transition-all duration-300"
                style={{ width: `${placedPct}%` }}
              />
            </div>

            {/* 2-Column Visual Apparatus Grid (matching screenshot) */}
            <div className="grid max-h-[420px] flex-1 content-start auto-rows-max grid-cols-2 gap-2 overflow-y-auto pr-0.5 lg:max-h-[calc(100vh-17rem)]">
              {def.apparatus.map((item) => {
                const isPlaced = benchState.placedIds.includes(item.id);
                const isNextTarget = item.id === nextTargetItemId && !isPlaced;
                return (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={(e) => {
                      setDraggingApparatusId(item.id);
                      e.dataTransfer.setData('text/plain', item.id);
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    onDragEnd={() => setDraggingApparatusId(null)}
                    onClick={() => {
                      handleToggleItem(item.id);
                      if (!isPlaced && placedCount + 1 >= totalApparatus) {
                        setManualStageView(null);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleToggleItem(item.id);
                      }
                    }}
                    title={isPlaced ? t('lab.removeItem') : t('lab.placeOnBench')}
                    className={`group relative flex cursor-grab flex-col items-center justify-between rounded-xl border p-2 text-center transition-all active:cursor-grabbing ${
                      isPlaced
                        ? 'border-emerald-500/55 bg-emerald-500/12 text-slate-900 opacity-85 hover:opacity-100 dark:border-emerald-400/55 dark:bg-emerald-950/35 dark:text-slate-100'
                        : isNextTarget
                          ? 'border-teal-500 bg-teal-50/90 text-slate-900 shadow-md ring-2 ring-teal-400/45 dark:border-teal-400 dark:bg-slate-900/80 dark:text-slate-100'
                          : 'border-stone-300/75 bg-white/80 text-slate-900 hover:border-teal-500 hover:bg-white dark:border-white/15 dark:bg-slate-900/60 dark:text-slate-100 dark:hover:border-teal-400/70 dark:hover:bg-slate-900/85'
                    }`}
                  >
                    {/* Top-left Inspect button & Top-right Placed checkmark (exact screenshot layout) */}
                    <div className="flex w-full items-center justify-between">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspectedItem(item);
                          handleSetInteraction('inspectedApparatus', true);
                        }}
                        title={t('lab.inspect')}
                        aria-label={`${t('lab.inspect')} ${isSi ? item.nameSi : item.name}`}
                        className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900/10 text-slate-700 hover:bg-teal-500/25 hover:text-teal-900 dark:bg-white/10 dark:text-slate-200 dark:hover:bg-teal-500/30 dark:hover:text-white"
                      >
                        <ZoomIn className="h-3 w-3" />
                      </button>

                      {isPlaced ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <span className="rounded bg-teal-500/15 px-1 font-mono text-[9px] font-bold text-teal-800 dark:bg-teal-500/20 dark:text-teal-300">
                          +
                        </span>
                      )}
                    </div>

                    <div className="my-1.5 flex h-14 w-full items-center justify-center rounded-lg bg-slate-900/85 p-1 dark:bg-transparent">
                      <ApparatusGraphic
                        name={item.name}
                        iconKind={item.iconKind}
                        className="h-12 w-12 transition-transform group-hover:scale-105"
                      />
                    </div>

                    <div className="w-full truncate text-[11px] font-semibold leading-tight">
                      {isSi ? item.nameSi : item.name}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Tray Actions */}
            <div className="mt-2.5 flex items-center gap-1.5 border-t border-stone-300/60 pt-2 dark:border-white/10">
              <LabButton
                size="xs"
                variant={placedCount < totalApparatus ? 'emerald' : 'secondary'}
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
          </div>
        )}
      </aside>

      {/* CENTER STAGE: Full-Viewport Responsive Workbench (Konva Assembly Stage -> Live Simulation Stage) */}
      <section
        ref={stageHostRef}
        className="flex min-w-0 flex-1 flex-col gap-2"
      >
        {/* Slim Studio HUD Bar */}
        <div className="glass-panel flex min-h-[42px] flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Tabs.Root value={mode} onValueChange={(v) => handleModeChange(v as LabWorkbenchMode)}>
              <Tabs.List className="glass-subtle inline-flex rounded-lg p-0.5">
                <Tabs.Trigger
                  value="guided"
                  className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:text-slate-900 data-[state=active]:accent-btn data-[state=active]:shadow-sm dark:text-slate-300 dark:hover:text-white"
                >
                  <PackageCheck className="h-3.5 w-3.5" />
                  {t('lab.guidedMode')}
                </Tabs.Trigger>
                <Tabs.Trigger
                  value="sandbox"
                  className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:text-slate-900 data-[state=active]:accent-btn data-[state=active]:shadow-sm dark:text-slate-300 dark:hover:text-white"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {t('lab.sandboxMode')}
                </Tabs.Trigger>
              </Tabs.List>
            </Tabs.Root>

            {/* View Toggle between Konva Bench Layout & Live Interactive Bench */}
            <div className="glass-subtle inline-flex rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setManualStageView('assembly')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                  effectiveStageView === 'assembly'
                    ? 'accent-btn shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Layers className="h-3 w-3" />
                {t('lab.benchLayout')} ({placedCount}/{totalApparatus})
              </button>
              <button
                type="button"
                disabled={!allApparatusPlaced}
                onClick={() => setManualStageView('live')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-40 ${
                  effectiveStageView === 'live'
                    ? 'accent-btn shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <MonitorPlay className="h-3 w-3" />
                {t('lab.liveSim')}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Viewport-Adaptive Auto Fit / Zoom Control */}
            <div
              className="glass-subtle inline-flex h-7 items-center gap-0.5 rounded-md px-1 text-[11px]"
              aria-label={t('lab.benchScale')}
            >
              <button
                type="button"
                onClick={() =>
                  setBenchZoomPct((z) =>
                    z === 130 ? 115 : z === 115 ? 100 : 'auto'
                  )
                }
                disabled={benchZoomPct === 'auto'}
                aria-label={t('lab.zoomOut')}
                title={t('lab.zoomOut')}
                className="flex h-5 w-5 items-center justify-center rounded text-slate-600 hover:bg-slate-500/15 disabled:opacity-35 dark:text-slate-300"
              >
                <ZoomOut className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setBenchZoomPct('auto')}
                title={t('lab.fitBench')}
                className="px-1.5 font-mono text-[10.5px] font-semibold text-slate-700 tabular-nums hover:text-[var(--accent-primary)] dark:text-slate-200"
              >
                {benchZoomPct === 'auto' ? `${t('lab.fitBench')} · ${autoScaleHint}%` : `${benchZoomPct}%`}
              </button>
              <button
                type="button"
                onClick={() =>
                  setBenchZoomPct((z) =>
                    z === 'auto' ? 100 : z === 100 ? 115 : 130
                  )
                }
                disabled={benchZoomPct === 130}
                aria-label={t('lab.zoomIn')}
                title={t('lab.zoomIn')}
                className="flex h-5 w-5 items-center justify-center rounded text-slate-600 hover:bg-slate-500/15 disabled:opacity-35 dark:text-slate-300"
              >
                <ZoomIn className="h-3 w-3" />
              </button>
            </div>

            {activeMistakes.length > 0 && (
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
            )}

            <LabButton size="xs" variant="secondary" onClick={handleResetBench}>
              <RotateCcw className="h-3 w-3" />
              {t('lab.resetBench')}
            </LabButton>

            <button
              type="button"
              onClick={() => setRightCollapsed((c) => !c)}
              title={rightCollapsed ? t('lab.expandPanel') : t('lab.collapsePanel')}
              className="hidden lg:inline-flex h-7 items-center gap-1 rounded-md border border-slate-300/60 bg-slate-500/10 px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-500/20 dark:border-white/15 dark:text-slate-200"
            >
              {rightCollapsed ? <ChevronLeft className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              <span className="hidden xl:inline">{t('lab.procedureTab')}</span>
            </button>
          </div>
        </div>

        {/* Full-Width Interactive Workbench Surface (no max-w cap, no blurry blocking modal) */}
        <motion.div
          layout="position"
          transition={{ duration: 0.18 }}
          className="glass-panel flex flex-1 flex-col justify-between rounded-2xl p-3 sm:p-4"
        >
          {/* Aim Strip + Quick Equipment Inspector Chips */}
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/60 pb-2 dark:border-white/10">
            <p
              title={locPractical.aim}
              className="min-w-0 flex-1 truncate text-xs text-slate-600 dark:text-slate-300"
            >
              <span className="font-semibold text-slate-900 dark:text-white">{t('lab.aim')}: </span>
              {locPractical.aim}
            </p>
            <div className="flex flex-wrap items-center gap-1">
              {def.apparatus.map((item) => {
                const isPlaced = benchState.placedIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setInspectedItem(item);
                      handleSetInteraction('inspectedApparatus', true);
                    }}
                    title={isSi ? `${item.nameSi} · ${item.specSi}` : `${item.name} · ${item.spec}`}
                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium transition-colors ${
                      isPlaced
                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200'
                        : 'border-slate-300/60 bg-slate-500/5 text-slate-500 dark:border-white/10 dark:text-slate-400'
                    } hover:border-[var(--accent-primary)]`}
                  >
                    <span className="max-w-[96px] truncate">{isSi ? item.nameSi : item.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Stage: Either Konva Interactive Bench Assembly OR Full-Scale Live Simulation */}
          <div className="w-full flex-1 overflow-x-auto">
            <div
              style={
                benchZoomPct !== 'auto'
                  ? ({ zoom: benchZoomPct / 100 } as React.CSSProperties)
                  : undefined
              }
              className="w-full"
            >
            {effectiveStageView === 'assembly' ? (
              <BenchAssemblyCanvas
                practicalTitle={isSi ? practical.titleSi : practical.title}
                apparatus={def.apparatus}
                placedIds={benchState.placedIds}
                draggingApparatusId={draggingApparatusId}
                onPlaceItem={handlePlaceItem}
                onInspectItem={(item) => {
                  setInspectedItem(item);
                  handleSetInteraction('inspectedApparatus', true);
                }}
                onPlaceAll={handlePlaceAll}
                onStartLive={() => setManualStageView('live')}
              />
            ) : practical.subject === 'physics' ? (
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
          </div>

          {/* Footer Status Line */}
          <div className="mt-2.5 flex min-h-[26px] items-center justify-between gap-2 border-t border-slate-200/70 pt-2 text-[11px] dark:border-white/10">
            <div className="min-w-0 flex-1 truncate">
              {flashMessage ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{flashMessage}</span>
                </span>
              ) : (
                <span className="truncate text-slate-500 dark:text-slate-400">
                  {effectiveStageView === 'assembly'
                    ? t('lab.dropZoneHint', { placed: placedCount, total: totalApparatus })
                    : isSi
                      ? 'උපකරණ ඇදගෙන යන්න හෝ ස්ලයිඩර වෙනස් කර පාඨාංකය සටහන් කරන්න.'
                      : 'Manipulate apparatus directly, inspect scales, and record readings.'}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setRightCollapsed(false);
                setRightTab('data');
              }}
              className="inline-flex shrink-0 items-center gap-1 font-mono font-semibold text-sky-600 hover:underline dark:text-sky-400"
            >
              <Table2 className="h-3.5 w-3.5" />
              {t('lab.dataGraphTab')} ({rows.length})
            </button>
          </div>
        </motion.div>
      </section>

      {/* RIGHT FLOATING DOCK: Procedure Coach / Data & Graph / Guide & Viva */}
      {!rightCollapsed && (
        <aside
          data-testid="lab-coach-dock"
          className="w-full shrink-0 rounded-2xl border border-teal-500/35 bg-teal-50/95 text-slate-900 shadow-xl backdrop-blur-xl dark:border-teal-500/30 dark:bg-gradient-to-b dark:from-teal-950/92 dark:via-slate-900/95 dark:to-slate-950/95 dark:text-slate-100 lg:w-[340px] xl:w-[380px]"
        >
          <Tabs.Root value={rightTab} onValueChange={(v) => setRightTab(v as RightDockTab)}>
            <Tabs.List className="grid grid-cols-3 gap-1 border-b border-teal-500/20 p-2 dark:border-white/10">
              <Tabs.Trigger
                value="procedure"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:text-slate-950 data-[state=active]:bg-teal-600 data-[state=active]:text-white data-[state=active]:shadow-sm dark:text-slate-300 dark:hover:text-white"
              >
                <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t('lab.procedureTab')}</span>
              </Tabs.Trigger>
              <Tabs.Trigger
                value="data"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:text-slate-950 data-[state=active]:bg-teal-600 data-[state=active]:text-white data-[state=active]:shadow-sm dark:text-slate-300 dark:hover:text-white"
              >
                <Table2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {t('lab.dataGraphTab')} ({rows.length})
                </span>
              </Tabs.Trigger>
              <Tabs.Trigger
                value="guide"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:text-slate-950 data-[state=active]:bg-teal-600 data-[state=active]:text-white data-[state=active]:shadow-sm dark:text-slate-300 dark:hover:text-white"
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{t('lab.guideVivaTab')}</span>
              </Tabs.Trigger>
            </Tabs.List>

            {/* TAB 1: PROCEDURE COACH (matching screenshot floating teal card) */}
            <Tabs.Content value="procedure" className="space-y-3 p-3.5 lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto">
              {activeStepObj && (
                <>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                        {t('lab.stepProgress', { cur: activeStep + 1, total: def.steps.length })}
                      </span>
                      <span className="font-mono text-[11px] text-teal-700 dark:text-teal-200/80 tabular-nums">
                        {completedStepsCount}/{def.steps.length} ✓
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-teal-950/15 dark:bg-black/35">
                      <div
                        className="h-full rounded-full bg-amber-500 dark:bg-amber-400 transition-all duration-300"
                        style={{ width: `${stepPct}%` }}
                      />
                    </div>
                    <h4 className="pt-1 text-base font-bold leading-snug text-slate-900 dark:text-white">
                      {isSi ? activeStepObj.step.titleSi : activeStepObj.step.title}
                    </h4>
                  </div>

                  {/* Highlighted "Do now" card (matching screenshot's green sub-card) */}
                  <div className="rounded-xl border border-teal-500/40 bg-teal-500/12 p-3 dark:border-teal-400/35 dark:bg-teal-900/35">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                        {t('lab.doNow')}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-teal-800 dark:text-teal-200 tabular-nums">
                        {isAssemblyStep
                          ? `${placedCount}/${totalApparatus}`
                          : activeStepObj.completed
                            ? '1/1 ✓'
                            : '0/1'}
                      </span>
                    </div>

                    <div className="mb-2 inline-flex items-center gap-1.5 text-[11px] text-teal-800 dark:text-teal-200/90">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
                      <span>
                        {isAssemblyStep ? t('lab.locationLeftBox') : t('lab.locationBench')}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-100">
                      {isSi ? activeStepObj.step.instructionSi : activeStepObj.step.instruction}
                    </p>
                  </div>

                  {/* Collapsible "Why do we do this?" */}
                  <Collapsible.Root
                    open={showWhy}
                    onOpenChange={setShowWhy}
                    className="rounded-xl border border-teal-500/25 bg-white/65 dark:border-white/10 dark:bg-black/20"
                  >
                    <Collapsible.Trigger asChild>
                      <button
                        type="button"
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium text-teal-800 hover:bg-teal-500/10 dark:text-teal-200 dark:hover:bg-white/5"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <HelpCircle className="h-3.5 w-3.5" />
                          {t('lab.whyDoWeDoThis')}
                        </span>
                        {showWhy ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                      </button>
                    </Collapsible.Trigger>
                    <Collapsible.Content className="border-t border-teal-500/15 px-3 py-2 text-[11.5px] leading-relaxed text-slate-700 dark:border-white/10 dark:text-slate-200">
                      {isSi ? activeStepObj.step.whySi : activeStepObj.step.why}
                    </Collapsible.Content>
                  </Collapsible.Root>

                  {mode === 'guided' &&
                    activeStep + 1 < stepStatuses.length &&
                    !unlockedMask[activeStep + 1] && (
                      <div className="flex items-center gap-2 rounded-xl border border-slate-300/70 bg-white/55 px-3 py-2 text-[11px] text-slate-700 dark:border-white/10 dark:bg-black/25 dark:text-slate-300">
                        <Lock className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-300" />
                        <span>{t('lab.lockedNext')}</span>
                      </div>
                    )}

                  {/* Prev / Skip / Next Controls */}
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

              {/* Compact Step List */}
              <div className="space-y-1.5 border-t border-teal-500/20 pt-3 dark:border-white/10">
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
                          ? 'border-teal-600 bg-teal-600/15 font-semibold text-slate-950 dark:border-teal-400 dark:bg-teal-500/20 dark:text-white'
                          : isUnlocked
                            ? 'border-teal-500/20 bg-white/70 text-slate-800 hover:border-teal-500/60 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-teal-400/50'
                            : 'border-slate-300/50 bg-slate-200/40 text-slate-500 dark:border-white/5 dark:bg-black/20 dark:text-slate-500'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[10px] font-bold ${
                            completed
                              ? 'bg-emerald-600 text-white dark:bg-emerald-500'
                              : isActive
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-slate-300 text-slate-800 dark:bg-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {completed ? '✓' : idx + 1}
                        </span>
                        <span className="truncate">{isSi ? step.titleSi : step.title}</span>
                      </div>
                      <div className="shrink-0">
                        {!isUnlocked ? (
                          <Lock className="h-3 w-3 text-slate-400 dark:text-slate-500" />
                        ) : completed ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : skipped ? (
                          <span className="font-mono text-[10px] text-amber-700 dark:text-amber-300">
                            {t('lab.skipped')}
                          </span>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>

              {activeMistakes.length > 0 && (
                <div className="space-y-2 border-t border-teal-500/20 pt-3 dark:border-white/10">
                  {activeMistakes.map((rule) => {
                    const isErr = rule.severity === 'error';
                    return (
                      <div
                        key={rule.id}
                        role="alert"
                        className={`rounded-lg border p-2.5 text-xs ${
                          isErr
                            ? 'border-rose-500/45 bg-rose-500/15 text-rose-900 dark:text-rose-100'
                            : 'border-amber-500/45 bg-amber-500/15 text-amber-900 dark:text-amber-100'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-semibold">
                          {isErr ? (
                            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                          ) : (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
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
            <Tabs.Content value="data" className="space-y-3 p-3.5 lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto">
              <div>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    {t('lab.readingsTable')}
                    {rows.length > 0 && (
                      <span className="ml-1.5 font-mono font-normal text-teal-700 dark:text-teal-300 tabular-nums">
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
                        className="inline-flex items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/15 px-2 py-1 text-[11px] font-medium text-rose-700 transition-colors hover:bg-rose-500/25 dark:text-rose-300"
                      >
                        <Trash2 className="h-3 w-3" />
                        {t('lab.clearReadings')}
                      </button>
                    )}
                  </div>
                </div>

                {rows.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-slate-300/70 dark:border-white/15">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-200/80 text-[10.5px] font-semibold text-slate-800 dark:bg-slate-800/90 dark:text-slate-200">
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
                      <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                        {rows.map((row, rIdx) => {
                          const isNewRow =
                            flashRowInfo?.practicalId === practical.id && flashRowInfo.rowIdx === rIdx;
                          return (
                            <tr
                              key={rIdx}
                              className={
                                isNewRow
                                  ? 'bg-emerald-500/20 ring-1 ring-inset ring-emerald-500/60 transition-colors'
                                  : 'transition-colors odd:bg-slate-900/[0.03] dark:odd:bg-white/[0.03]'
                              }
                            >
                              {locPractical.tableColumns.map((col) => (
                                <td key={col.key} className="px-1 py-1">
                                  <input
                                    type="text"
                                    value={String(row[col.key] ?? '')}
                                    onChange={(e) => onUpdateCell(rIdx, col.key, e.target.value)}
                                    className="w-full min-w-[48px] rounded border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-xs text-slate-900 tabular-nums focus:border-teal-500 focus:bg-white focus:outline-none dark:text-slate-100 dark:focus:border-teal-400 dark:focus:bg-slate-800"
                                  />
                                </td>
                              ))}
                              <td className="px-1 py-1 text-right">
                                <button
                                  type="button"
                                  onClick={() => onDeleteRow(rIdx)}
                                  aria-label={t('common.delete')}
                                  className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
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
                  <div className="rounded-lg border border-dashed border-slate-300 px-3 py-5 text-center text-xs text-slate-600 dark:border-white/20 dark:text-slate-300">
                    {isSi
                      ? 'සමාකරණයෙන් “පාඨාංකය සටහන් කරන්න” ඔබන්න හෝ නියැදි දත්ත පූරණය කරන්න.'
                      : 'Adjust controls and click "Record Reading", or load sample readings above.'}
                  </div>
                )}
              </div>

              <LabGraphPlotter practical={practical} rows={rows} />
            </Tabs.Content>

            {/* TAB 3: GUIDE, THEORY, PRECAUTIONS & VIVA QUESTIONS */}
            <Tabs.Content value="guide" className="space-y-3 p-3.5 lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto">
              <div className="rounded-xl border border-teal-500/25 bg-white/70 p-3 dark:border-white/10 dark:bg-black/25">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <BookOpen className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  {t('lab.theoryEquations')}
                </div>
                <div className="overflow-x-auto text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                  <MathText text={locPractical.theoryFormula} />
                </div>
              </div>

              <div className="rounded-xl border border-teal-500/25 bg-white/70 p-3 text-xs text-slate-700 dark:border-white/10 dark:bg-black/25 dark:text-slate-200">
                <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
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

              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  {t('lab.prePostQuestions')} ({allQuestions.length})
                </div>
                {allQuestions.map((item) => {
                  const shown = Boolean(revealedAnswers[item.id]);
                  return (
                    <div key={item.id} className="rounded-xl border border-teal-500/25 bg-white/70 p-2.5 text-xs dark:border-white/10 dark:bg-black/25">
                      <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                        {item.kind}
                      </div>
                      <div className="mt-0.5 overflow-x-auto font-medium text-slate-900 dark:text-white">
                        <MathText text={item.q} />
                      </div>
                      {shown && (
                        <div className="mt-1.5 overflow-x-auto rounded bg-emerald-500/15 px-2 py-1 text-emerald-900 dark:text-emerald-200">
                          <MathText text={item.a} />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => onToggleRevealAnswer(item.id)}
                        className="mt-1.5 font-medium text-teal-700 hover:underline dark:text-teal-300"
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
      )}

      {/* Apparatus Zoom / Spec Inspection Dialog */}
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
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-900/80 p-1.5">
                <ApparatusGraphic
                  name={inspectedItem.name}
                  iconKind={inspectedItem.iconKind}
                  className="h-11 w-11"
                />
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
