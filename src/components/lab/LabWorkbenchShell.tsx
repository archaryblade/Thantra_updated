import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Collapsible, Tabs } from 'radix-ui';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  Flame,
  FlaskConical,
  Gauge,
  HelpCircle,
  Lock,
  PackageCheck,
  RotateCcw,
  Scale,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Thermometer,
  Timer,
  Wrench,
  Zap,
} from 'lucide-react';
import type { LabPractical } from '../../lib/labTypes.ts';
import type { ApparatusIconKind } from '../../lib/labWorkbenchData.ts';
import {
  getWorkbenchDef,
  type LabWorkbenchMode,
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
      return <Gauge className="h-3.5 w-3.5 shrink-0 text-sky-500" />;
    case 'balance':
      return <Scale className="h-3.5 w-3.5 shrink-0 text-emerald-500" />;
    case 'electric':
      return <Zap className="h-3.5 w-3.5 shrink-0 text-amber-500" />;
    case 'burner':
      return <Flame className="h-3.5 w-3.5 shrink-0 text-orange-500" />;
    case 'thermal':
      return <Thermometer className="h-3.5 w-3.5 shrink-0 text-rose-500" />;
    case 'optics':
      return <Compass className="h-3.5 w-3.5 shrink-0 text-violet-500" />;
    case 'chemical':
    case 'glassware':
      return <FlaskConical className="h-3.5 w-3.5 shrink-0 text-cyan-500" />;
    case 'specimen':
      return <Box className="h-3.5 w-3.5 shrink-0 text-indigo-400" />;
    case 'timer':
      return <Timer className="h-3.5 w-3.5 shrink-0 text-teal-500" />;
    case 'stand':
    default:
      return <Wrench className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />;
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
  const preRiggedIds = useMemo(() => def.apparatus.map((a) => a.id), [def.apparatus]);

  const [mode, setMode] = useState<LabWorkbenchMode>('guided');
  const [activeStep, setActiveStep] = useState<number>(0);
  const [showWhy, setShowWhy] = useState<boolean>(true);
  const [specsOpen, setSpecsOpen] = useState<boolean>(false);
  const [selectedApparatusId, setSelectedApparatusId] = useState<string | null>(null);
  const [resetSignal, setResetSignal] = useState<number>(0);

  const [benchState, setBenchState] = useState<WorkbenchBenchState>(() => ({
    placedIds: preRiggedIds,
    interactions: {},
    skippedStepIds: [],
    attemptSeed: Date.now() % 100000,
    readingsCount: 0,
  }));

  useEffect(() => {
    setActiveStep(0);
    setSelectedApparatusId(def.apparatus[0]?.id ?? null);
    setBenchState({
      placedIds: def.apparatus.map((a) => a.id),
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

  const handleResetBench = useCallback(() => {
    setActiveStep(0);
    setBenchState({
      placedIds: preRiggedIds,
      interactions: {},
      skippedStepIds: [],
      attemptSeed: (Date.now() % 90000) + 17,
      readingsCount: rows.length,
    });
    setResetSignal((n) => n + 1);
  }, [preRiggedIds, rows.length]);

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
  const selectedApparatus =
    def.apparatus.find((a) => a.id === selectedApparatusId) ?? def.apparatus[0] ?? null;

  return (
    <div className="space-y-4">
      {/* Top Workbench Toolbar: Guided vs Free Sandbox + Step Progress + Reset */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <Tabs.Root value={mode} onValueChange={(v) => setMode(v as LabWorkbenchMode)}>
            <Tabs.List className="glass-subtle inline-flex rounded-lg p-0.5">
              <Tabs.Trigger
                value="guided"
                className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:text-slate-900 data-[state=active]:accent-btn data-[state=active]:shadow-sm dark:text-slate-300 dark:hover:text-white"
              >
                <PackageCheck className="h-3.5 w-3.5" />
                {t('lab.guidedMode')}
              </Tabs.Trigger>
              <Tabs.Trigger
                value="sandbox"
                className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:text-slate-900 data-[state=active]:accent-btn data-[state=active]:shadow-sm dark:text-slate-300 dark:hover:text-white"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {t('lab.sandboxMode')}
              </Tabs.Trigger>
            </Tabs.List>
          </Tabs.Root>

          <span className="font-mono text-[11px] font-medium text-slate-600 tabular-nums dark:text-slate-300">
            {completedStepsCount}/{def.steps.length} {t('lab.stepsLabel')}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 sm:inline-flex">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {t('lab.benchReady')}
          </span>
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

      {/* Active Sandbox / Procedural Mistake Banners */}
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

      {/* Stage 1 (Above-the-Fold): Active Interactive Simulation Bench */}
      <div className="glass-panel rounded-xl p-4">
        <p className="mb-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <span className="font-semibold text-slate-900 dark:text-white">{t('lab.aim')}: </span>
          {practical.aim}
        </p>

        {practical.subject === 'physics' ? (
          <PhysicsSims
            practical={practical}
            activeStep={activeStep}
            onCaptureRow={onCaptureRow}
            coachMode={mode}
            allApparatusPlaced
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
            allApparatusPlaced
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
                : 'Manipulate apparatus directly, inspect calibration scales, and record readings into the Table & Graph.'}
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

      {/* Stage 2: Compact Bench Equipment & Calibration Specs Drawer */}
      <Collapsible.Root
        open={specsOpen}
        onOpenChange={(open) => {
          setSpecsOpen(open);
          if (open) handleSetInteraction('inspectedApparatus', true);
        }}
        className="glass-panel rounded-xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="mr-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              {t('lab.equipmentStrip', { count: def.apparatus.length })}
            </span>
            {def.apparatus.map((item) => {
              const active = specsOpen && selectedApparatus?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelectedApparatusId(item.id);
                    setSpecsOpen(true);
                    handleSetInteraction('inspectedApparatus', true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] transition-colors ${
                    active
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] font-semibold text-slate-900 dark:text-white'
                      : 'border-slate-200/80 bg-slate-500/5 text-slate-700 hover:border-slate-300 hover:text-slate-950 dark:border-white/10 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {renderApparatusIcon(item.iconKind)}
                  <span className="max-w-[165px] truncate">{isSi ? item.nameSi : item.name}</span>
                </button>
              );
            })}
          </div>

          <Collapsible.Trigger asChild>
            <button
              type="button"
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-sky-600 hover:bg-sky-500/10 dark:text-sky-400"
            >
              {specsOpen ? t('lab.hideSpecs') : t('lab.inspectSpecs')}
              {specsOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          </Collapsible.Trigger>
        </div>

        <Collapsible.Content className="border-t border-slate-200/70 px-4 py-3 dark:border-white/10">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {def.apparatus.map((item) => {
              const isSelected = selectedApparatus?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedApparatusId(item.id)}
                  className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors ${
                    isSelected
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'glass-subtle hover:border-slate-300 dark:hover:border-white/20'
                  }`}
                >
                  <div className="mt-0.5">{renderApparatusIcon(item.iconKind)}</div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {isSi ? item.nameSi : item.name}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-sky-700 dark:text-sky-300">
                      {isSi ? item.specSi : item.spec}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                      {isSi ? item.roleSi : item.role}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </Collapsible.Content>
      </Collapsible.Root>

      {/* Stage 3: Sequential Guided Procedure + "Why Do We Do This?" Drawer */}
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
