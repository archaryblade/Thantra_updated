import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Collapsible, Tabs } from 'radix-ui';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Circle,
  ClipboardList,
  Database,
  HelpCircle,
  Info,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RotateCcw,
  ShieldAlert,
  Table2,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { LabPractical } from '../../lib/labTypes.ts';
import { getLocalizedPractical } from '../../lib/labCatalogSi.ts';
import {
  getWorkbenchDef,
  type WorkbenchApparatusItem,
  type WorkbenchBenchState,
  type WorkbenchEvalContext,
} from '../../lib/labWorkbenchDefs.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import { MathText } from '../MathText.tsx';
import { AppDialog } from '../ui.tsx';
import { ApparatusGraphic } from './ApparatusGraphic.tsx';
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
  const allApparatusIds = useMemo(() => def.apparatus.map((a) => a.id), [def.apparatus]);

  const [activeStep, setActiveStep] = useState<number>(0);
  const [expandedWhyId, setExpandedWhyId] = useState<string | null>(null);
  const [showApparatusBar, setShowApparatusBar] = useState<boolean>(false);
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(true);
  const [rightTab, setRightTab] = useState<RightDockTab>('procedure');
  const [inspectedItem, setInspectedItem] = useState<WorkbenchApparatusItem | null>(null);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [showRuleWhy, setShowRuleWhy] = useState<boolean>(false);

  const [benchState, setBenchState] = useState<WorkbenchBenchState>(() => ({
    placedIds: def.apparatus.map((a) => a.id),
    interactions: {},
    skippedStepIds: [],
    attemptSeed: Date.now() % 100000,
    readingsCount: 0,
  }));

  useEffect(() => {
    setActiveStep(0);
    setExpandedWhyId(null);
    setInspectedItem(null);
    setShowRuleWhy(false);
    setRightTab('procedure');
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

  const stepStatuses = useMemo(
    () =>
      def.steps.map((step, idx) => ({
        step,
        idx,
        completed: step.done(evalCtx),
      })),
    [def.steps, evalCtx]
  );

  const completedStepsCount = useMemo(
    () => stepStatuses.filter((s) => s.completed).length,
    [stepStatuses]
  );

  const activeMistake = useMemo(
    () => def.mistakeRules.find((r) => r.active(evalCtx)) || null,
    [def.mistakeRules, evalCtx]
  );

  const handleSetInteraction = useCallback((key: string, value: boolean | number | string) => {
    setBenchState((prev) => {
      if (prev.interactions[key] === value) return prev;
      return {
        ...prev,
        interactions: { ...prev.interactions, [key]: value },
      };
    });
  }, []);

  const handleSetInteractions = useCallback((patch: Record<string, boolean | number | string>) => {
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
  }, []);

  const handleResetBench = () => {
    setBenchState({
      placedIds: allApparatusIds,
      interactions: {},
      skippedStepIds: [],
      attemptSeed: (Date.now() % 90000) + practical.id.length * 137,
      readingsCount: rows.length,
    });
    setActiveStep(0);
    setShowRuleWhy(false);
    setResetSignal((n) => n + 1);
  };

  const simProps = {
    practical,
    activeStep,
    onCaptureRow,
    coachMode: 'sandbox' as const,
    allApparatusPlaced: true,
    benchState,
    onSetInteraction: handleSetInteraction,
    onSetInteractions: handleSetInteractions,
    resetSignal,
  };

  return (
    <div className="flex w-full flex-col gap-3 lg:flex-row lg:items-start">
      {/* Primary Simulation Bench */}
      <section className="flex min-w-0 flex-1 flex-col rounded-xl border border-slate-200/90 bg-white dark:border-white/10 dark:bg-slate-950/60">
        {/* Clean Bench Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-3.5 py-2 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
              {practical.numberLabel}
            </span>
            <span className="text-slate-300 dark:text-slate-600">·</span>
            <span className="font-medium text-emerald-700 dark:text-emerald-400">
              {t('lab.benchReady')}
            </span>
            {flashMessage && (
              <>
                <span className="text-slate-300 dark:text-slate-600">·</span>
                <span className="font-mono text-[11px] font-medium text-sky-700 dark:text-sky-300">
                  {flashMessage}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <LabButton
              variant={showApparatusBar ? 'active' : 'secondary'}
              size="xs"
              onClick={() => setShowApparatusBar((v) => !v)}
              aria-expanded={showApparatusBar}
            >
              <Wrench className="h-3 w-3" />
              {isSi
                ? `උපකරණ (${def.apparatus.length})`
                : `Apparatus (${def.apparatus.length})`}
            </LabButton>

            <LabButton
              variant="secondary"
              size="xs"
              onClick={handleResetBench}
              title={isSi ? 'පර්යේෂණ මේසය නැවත සකසන්න' : 'Reset bench'}
            >
              <RotateCcw className="h-3 w-3" />
              {isSi ? 'නැවත සකසන්න' : 'Reset'}
            </LabButton>

            <LabButton
              variant="secondary"
              size="xs"
              onClick={() => setInspectorOpen((v) => !v)}
              className="hidden lg:inline-flex"
              aria-label={inspectorOpen ? 'Hide inspector' : 'Show inspector'}
            >
              {inspectorOpen ? (
                <>
                  <PanelRightClose className="h-3.5 w-3.5" />
                  {isSi ? 'පුවරුව සඟවන්න' : 'Hide panel'}
                </>
              ) : (
                <>
                  <PanelRightOpen className="h-3.5 w-3.5" />
                  {isSi ? 'පුවරුව පෙන්වන්න' : 'Inspector'}
                </>
              )}
            </LabButton>
          </div>
        </div>

        {/* Optional Collapsible Apparatus Reference Strip */}
        {showApparatusBar && (
          <div className="border-b border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-white/10 dark:bg-white/[0.02]">
            <div className="flex flex-wrap gap-2">
              {def.apparatus.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setInspectedItem(item)}
                  className="flex items-center gap-2 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1.5 text-left text-xs transition-colors hover:border-[var(--accent-primary)] dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-[var(--accent-primary)]"
                >
                  <ApparatusGraphic
                    name={item.name}
                    iconKind={item.iconKind}
                    className="h-6 w-6 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="max-w-[180px] truncate font-medium text-slate-800 dark:text-slate-100">
                      {isSi ? item.nameSi : item.name}
                    </div>
                    <div className="max-w-[180px] truncate font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                      {isSi ? item.specSi : item.spec}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Contextual Mistake / Technique Notice (Only when triggered) */}
        {activeMistake && (
          <div
            className={`border-b px-3.5 py-2 text-xs ${
              activeMistake.severity === 'error'
                ? 'border-rose-200 bg-rose-50/80 text-rose-900 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-200'
                : 'border-amber-200 bg-amber-50/80 text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <div>
                  <span className="font-semibold">
                    {isSi ? activeMistake.titleSi : activeMistake.title}:
                  </span>{' '}
                  {isSi ? activeMistake.messageSi : activeMistake.message}
                  {showRuleWhy && (
                    <p className="mt-1 opacity-90">
                      {isSi ? activeMistake.whySi : activeMistake.why}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRuleWhy((v) => !v)}
                className="shrink-0 font-medium underline underline-offset-2 opacity-80 hover:opacity-100"
              >
                {isSi ? 'ඇයි?' : 'Why?'}
              </button>
            </div>
          </div>
        )}

        {/* Live Interactive Simulation Stage */}
        <div className="min-w-0 p-3.5 sm:p-4">
          {practical.subject === 'physics' ? (
            <PhysicsSims {...simProps} />
          ) : (
            <ChemistrySims {...simProps} />
          )}
        </div>
      </section>

      {/* Right Collapsible Inspector & Data Rail */}
      <aside
        className={`w-full shrink-0 flex-col rounded-xl border border-slate-200/90 bg-white dark:border-white/10 dark:bg-slate-950/60 lg:w-[390px] xl:w-[420px] ${
          inspectorOpen ? 'flex' : 'flex lg:hidden'
        }`}
      >
        <Tabs.Root
          value={rightTab}
          onValueChange={(v) => setRightTab(v as RightDockTab)}
          className="flex flex-col"
        >
          {/* Underline Segmented Tabs */}
          <Tabs.List className="grid grid-cols-3 border-b border-slate-200/80 dark:border-white/10">
            <Tabs.Trigger
              value="procedure"
              className="flex items-center justify-center gap-1.5 border-b-2 border-transparent px-2 py-2.5 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900 data-[state=active]:border-[var(--accent-primary)] data-[state=active]:font-semibold data-[state=active]:text-slate-950 dark:text-slate-400 dark:hover:text-slate-200 dark:data-[state=active]:text-white"
            >
              <ClipboardList className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{isSi ? 'ක්‍රියාපටිපාටිය' : 'Procedure'}</span>
            </Tabs.Trigger>
            <Tabs.Trigger
              value="data"
              className="flex items-center justify-center gap-1.5 border-b-2 border-transparent px-2 py-2.5 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900 data-[state=active]:border-[var(--accent-primary)] data-[state=active]:font-semibold data-[state=active]:text-slate-950 dark:text-slate-400 dark:hover:text-slate-200 dark:data-[state=active]:text-white"
            >
              <Table2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {isSi ? 'දත්ත' : 'Data'}
                {rows.length > 0 ? ` (${rows.length})` : ''}
              </span>
            </Tabs.Trigger>
            <Tabs.Trigger
              value="guide"
              className="flex items-center justify-center gap-1.5 border-b-2 border-transparent px-2 py-2.5 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900 data-[state=active]:border-[var(--accent-primary)] data-[state=active]:font-semibold data-[state=active]:text-slate-950 dark:text-slate-400 dark:hover:text-slate-200 dark:data-[state=active]:text-white"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{isSi ? 'න්‍යාය' : 'Theory'}</span>
            </Tabs.Trigger>
          </Tabs.List>

          {/* Tab 1: Unlocked Procedure Checklist */}
          <Tabs.Content value="procedure" className="space-y-4 p-3.5 focus:outline-none">
            {/* Aim */}
            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                {t('lab.aim')}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {locPractical.aim}
              </p>
            </div>

            {/* Steps */}
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                  {t('lab.guidedProcedure')}
                </h3>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  {completedStepsCount}/{stepStatuses.length}
                </span>
              </div>

              <div className="space-y-1.5">
                {stepStatuses.map(({ step, idx, completed }) => {
                  const isActive = activeStep === idx;
                  const whyText = isSi ? step.whySi : step.why;
                  const isWhyOpen = expandedWhyId === step.id;
                  return (
                    <div
                      key={step.id}
                      className={`rounded-lg border px-3 py-2.5 transition-colors ${
                        isActive
                          ? 'border-[var(--accent-primary)]/60 bg-sky-50/50 dark:bg-sky-500/[0.07]'
                          : 'border-slate-200/80 bg-transparent hover:border-slate-300 dark:border-white/10 dark:hover:border-white/20'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveStep(idx)}
                        className="flex w-full items-start gap-2.5 text-left"
                      >
                        <span className="mt-0.5 shrink-0">
                          {completed ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Circle
                              className={`h-4 w-4 ${
                                isActive
                                  ? 'text-sky-600 dark:text-sky-400'
                                  : 'text-slate-300 dark:text-slate-600'
                              }`}
                            />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white">
                            <span className="mr-1.5 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                              {idx + 1}.
                            </span>
                            {isSi ? step.titleSi : step.title}
                          </div>
                          <p className="mt-1 text-[11.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                            {isSi ? step.instructionSi : step.instruction}
                          </p>
                        </div>
                      </button>

                      {whyText && (
                        <div className="mt-1.5 pl-6">
                          <button
                            type="button"
                            onClick={() => setExpandedWhyId(isWhyOpen ? null : step.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 hover:underline dark:text-sky-400"
                          >
                            <Info className="h-3 w-3" />
                            {isSi ? 'හේතුව' : 'Why this step'}
                          </button>
                          {isWhyOpen && (
                            <p className="mt-1 rounded-md border border-slate-200/70 bg-white/80 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">
                              {whyText}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Precautions */}
            {locPractical.precautions.length > 0 && (
              <div className="rounded-lg border border-amber-200/80 bg-amber-50/50 px-3 py-2.5 dark:border-amber-500/20 dark:bg-amber-500/[0.06]">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-300">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                  {t('lab.precautions')}
                </div>
                <ul className="space-y-1 text-[11.5px] leading-relaxed text-amber-950/90 dark:text-amber-100/85">
                  {locPractical.precautions.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-amber-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Tabs.Content>

          {/* Tab 2: Observation Data Table + Graph Plotter */}
          <Tabs.Content value="data" className="space-y-4 p-3.5 focus:outline-none">
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <Database className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  {t('lab.readingsTable')}
                </h3>
                <div className="flex items-center gap-1">
                  <LabButton variant="secondary" size="xs" onClick={onLoadSamples}>
                    {isSi ? 'නියැදි' : 'Samples'}
                  </LabButton>
                  <LabButton variant="secondary" size="xs" onClick={onAddManualRow}>
                    <Plus className="h-3 w-3" />
                    {isSi ? 'පේළිය' : 'Row'}
                  </LabButton>
                  {rows.length > 0 && (
                    <LabButton
                      variant="secondary"
                      size="xs"
                      onClick={onClearRows}
                      title={isSi ? 'මකන්න' : 'Clear all'}
                    >
                      <Trash2 className="h-3 w-3 text-rose-500" />
                    </LabButton>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200/90 dark:border-white/10">
                <table className="w-full min-w-[280px] text-left text-[11.5px]">
                  <thead className="border-b border-slate-200/80 bg-slate-50/80 text-slate-600 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">
                    <tr>
                      {locPractical.tableColumns.map((col) => (
                        <th key={col.key} className="px-2 py-1.5 font-semibold">
                          <span>{col.label}</span>
                          {col.unit && (
                            <span className="ml-1 font-mono text-[10px] font-normal text-slate-400">
                              ({col.unit})
                            </span>
                          )}
                        </th>
                      ))}
                      <th className="w-7 px-1 py-1.5" aria-label="Delete" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                    {rows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={locPractical.tableColumns.length + 1}
                          className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400"
                        >
                          {isSi
                            ? 'කියවීම් නොමැත. පර්යේෂණයෙන් කියවීම් සටහන් කරන්න හෝ නියැදි දත්ත පූරණය කරන්න.'
                            : 'No readings yet. Record readings from the bench or load sample data.'}
                        </td>
                      </tr>
                    ) : (
                      rows.map((row, rowIdx) => {
                        const isFlashed =
                          flashRowInfo?.practicalId === practical.id &&
                          flashRowInfo.rowIdx === rowIdx;
                        return (
                          <tr
                            key={rowIdx}
                            className={`transition-colors ${
                              isFlashed
                                ? 'bg-emerald-50/80 dark:bg-emerald-500/15'
                                : 'hover:bg-slate-50/60 dark:hover:bg-white/[0.02]'
                            }`}
                          >
                            {locPractical.tableColumns.map((col) => (
                              <td key={col.key} className="px-1.5 py-1">
                                <input
                                  type="text"
                                  value={String(row[col.key] ?? '')}
                                  onChange={(e) => onUpdateCell(rowIdx, col.key, e.target.value)}
                                  className="w-full min-w-[54px] rounded border border-transparent bg-transparent px-1 py-0.5 font-mono text-[11.5px] text-slate-800 tabular-nums focus:border-[var(--accent-primary)] focus:bg-white focus:outline-none dark:text-slate-100 dark:focus:bg-slate-900"
                                />
                              </td>
                            ))}
                            <td className="px-1 py-1 text-right">
                              <button
                                type="button"
                                onClick={() => onDeleteRow(rowIdx)}
                                className="rounded p-0.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                                title={isSi ? 'පේළිය මකන්න' : 'Remove row'}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Live Graph & Regression Analysis */}
            <LabGraphPlotter practical={practical} rows={rows} />
          </Tabs.Content>

          {/* Tab 3: Theory Formula, Apparatus Specs & Viva Q&A */}
          <Tabs.Content value="guide" className="space-y-4 p-3.5 focus:outline-none">
            {/* Formula */}
            <div className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-3 dark:border-white/10 dark:bg-white/[0.03]">
              <h3 className="mb-2 text-xs font-semibold text-slate-900 dark:text-white">
                {t('lab.theoryEquations')}
              </h3>
              <div className="overflow-x-auto text-xs text-slate-800 dark:text-slate-100">
                <MathText text={locPractical.theoryFormula} />
              </div>
            </div>

            {/* Apparatus Spec List */}
            <div>
              <h3 className="mb-2 text-xs font-semibold text-slate-900 dark:text-white">
                {t('lab.apparatus')}
              </h3>
              <div className="divide-y divide-slate-200/70 rounded-lg border border-slate-200/80 dark:divide-white/[0.08] dark:border-white/10">
                {def.apparatus.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setInspectedItem(item)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-800 dark:text-slate-100">
                        {isSi ? item.nameSi : item.name}
                      </div>
                      <div className="truncate font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                        {isSi ? item.specSi : item.spec}
                      </div>
                    </div>
                    <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  </button>
                ))}
              </div>
            </div>

            {/* Pre-Lab Questions */}
            {locPractical.preLabQuestions.length > 0 && (
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <HelpCircle className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  {t('lab.preLab')}
                </h3>
                <div className="space-y-1.5">
                  {locPractical.preLabQuestions.map((qa, idx) => {
                    const key = `pre-${practical.id}-${idx}`;
                    const open = Boolean(revealedAnswers[key]);
                    return (
                      <Collapsible.Root
                        key={key}
                        open={open}
                        onOpenChange={() => onToggleRevealAnswer(key)}
                        className="rounded-lg border border-slate-200/80 dark:border-white/10"
                      >
                        <Collapsible.Trigger className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-white/[0.03]">
                          <span>
                            <MathText text={qa.q} />
                          </span>
                          <ChevronDown
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
                              open ? 'rotate-180' : ''
                            }`}
                          />
                        </Collapsible.Trigger>
                        <Collapsible.Content className="border-t border-slate-200/70 bg-slate-50/50 px-3 py-2 text-xs leading-relaxed text-slate-600 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-300">
                          <MathText text={qa.a} />
                        </Collapsible.Content>
                      </Collapsible.Root>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Post-Lab Questions */}
            {locPractical.postLabQuestions.length > 0 && (
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <HelpCircle className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  {t('lab.postLab')}
                </h3>
                <div className="space-y-1.5">
                  {locPractical.postLabQuestions.map((qa, idx) => {
                    const key = `post-${practical.id}-${idx}`;
                    const open = Boolean(revealedAnswers[key]);
                    return (
                      <Collapsible.Root
                        key={key}
                        open={open}
                        onOpenChange={() => onToggleRevealAnswer(key)}
                        className="rounded-lg border border-slate-200/80 dark:border-white/10"
                      >
                        <Collapsible.Trigger className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-slate-800 hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-white/[0.03]">
                          <span>
                            <MathText text={qa.q} />
                          </span>
                          <ChevronDown
                            className={`mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
                              open ? 'rotate-180' : ''
                            }`}
                          />
                        </Collapsible.Trigger>
                        <Collapsible.Content className="border-t border-slate-200/70 bg-slate-50/50 px-3 py-2 text-xs leading-relaxed text-slate-600 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-300">
                          <MathText text={qa.a} />
                        </Collapsible.Content>
                      </Collapsible.Root>
                    );
                  })}
                </div>
              </div>
            )}
          </Tabs.Content>
        </Tabs.Root>
      </aside>

      {/* Apparatus Specification Dialog */}
      <AppDialog
        open={Boolean(inspectedItem)}
        onOpenChange={(open) => {
          if (!open) setInspectedItem(null);
        }}
        title={inspectedItem ? (isSi ? inspectedItem.nameSi : inspectedItem.name) : ''}
        description={inspectedItem ? (isSi ? inspectedItem.specSi : inspectedItem.spec) : ''}
      >
        {inspectedItem && (
          <div className="space-y-4">
            <div className="flex items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50/70 p-5 dark:border-white/10 dark:bg-white/[0.03]">
              <ApparatusGraphic
                name={inspectedItem.name}
                iconKind={inspectedItem.iconKind}
                className="h-20 w-20"
              />
            </div>
            <div className="space-y-2 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
              <div>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {isSi ? 'පිරිවිතර:' : 'Specification:'}
                </span>{' '}
                <span className="font-mono text-slate-600 dark:text-slate-300">
                  {isSi ? inspectedItem.specSi : inspectedItem.spec}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {isSi ? 'කාර්යය:' : 'Function:'}
                </span>{' '}
                {isSi ? inspectedItem.roleSi : inspectedItem.role}
              </div>
            </div>
          </div>
        )}
      </AppDialog>
    </div>
  );
};
