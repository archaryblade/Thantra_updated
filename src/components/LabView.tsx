import React, { useMemo, useState } from 'react';
import { Collapsible, Tabs } from 'radix-ui';
import {
  ArrowLeft,
  Atom,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ClipboardCheck,
  Database,
  FlaskConical,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import type { WorklogDB } from '../types.ts';
import type { LabPractical, LabSubject } from '../lib/labTypes.ts';
import {
  ALL_LAB_PRACTICALS,
  getLocalizedUnitTitle,
  getPracticalById,
  getPracticalsBySubject,
  getUnitOptionsForSubject,
} from '../lib/labCatalog.ts';
import { useI18n } from '../hooks/useI18n.ts';
import { MathText } from './MathText.tsx';
import { AppSelect } from './ui.tsx';
import { LabButton } from './lab/LabControls.tsx';
import { LabGraphPlotter } from './lab/LabGraphPlotter.tsx';
import { LabWorkbenchShell } from './lab/LabWorkbenchShell.tsx';

interface LabViewProps {
  db: WorklogDB;
  subject: LabSubject;
  onSubjectChange: (subj: LabSubject) => void;
  selectedPracticalId: string | null;
  onSelectPractical: (id: string | null) => void;
  onToggleComplete: (practicalId: string) => void;
}

export const LabView: React.FC<LabViewProps> = ({
  db,
  subject,
  onSubjectChange,
  selectedPracticalId,
  onSelectPractical,
  onToggleComplete,
}) => {
  const { t, lang } = useI18n();
  const isSi = lang === 'si';

  const [unitFilter, setUnitFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [readingsMap, setReadingsMap] = useState<Record<string, Array<Record<string, number | string>>>>({});
  const [revealedAnswers, setRevealedAnswers] = useState<Record<string, boolean>>({});
  const [flashRowInfo, setFlashRowInfo] = useState<{ practicalId: string; rowIdx: number } | null>(null);
  const flashTimerRef = React.useRef<number | null>(null);
  const tableCardRef = React.useRef<HTMLDivElement | null>(null);
  const [openSections, setOpenSections] = useState<{ theory: boolean; precautions: boolean; questions: boolean }>({
    theory: true,
    precautions: true,
    questions: true,
  });

  const toggleSection = (key: 'theory' | 'precautions' | 'questions') => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const completedSet = useMemo(() => new Set(db.labCompletedIds || []), [db.labCompletedIds]);

  const subjectPracticals = useMemo(() => getPracticalsBySubject(subject), [subject]);
  const unitOptions = useMemo(() => getUnitOptionsForSubject(subject, lang), [subject, lang]);

  const filteredPracticals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjectPracticals.filter((p) => {
      if (unitFilter !== 'all' && p.unitCode !== unitFilter) return false;
      if (!q) return true;
      const localizedUnit = getLocalizedUnitTitle(p.unitTitle, lang).toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.titleSi.toLowerCase().includes(q) ||
        p.numberLabel.toLowerCase().includes(q) ||
        p.unitTitle.toLowerCase().includes(q) ||
        localizedUnit.includes(q) ||
        p.apparatus.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [subjectPracticals, unitFilter, searchQuery, lang]);

  const activePractical: LabPractical | undefined = useMemo(
    () => (selectedPracticalId ? getPracticalById(selectedPracticalId) : undefined),
    [selectedPracticalId]
  );

  // Reset transient feedback when opening another practical
  React.useEffect(() => {
    setRevealedAnswers({});
    setFlashRowInfo(null);
  }, [selectedPracticalId]);

  React.useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  const handleSubjectSwitch = (nextSubj: LabSubject) => {
    onSubjectChange(nextSubj);
    setUnitFilter('all');
    onSelectPractical(null);
  };

  const currentRows: Array<Record<string, number | string>> = activePractical
    ? readingsMap[activePractical.id] ?? []
    : [];

  const appendRow = (row: Record<string, number | string>) => {
    if (!activePractical) return;
    const nextIdx = (readingsMap[activePractical.id] ?? []).length;
    setReadingsMap((prev) => ({
      ...prev,
      [activePractical.id]: [...(prev[activePractical.id] ?? []), row],
    }));
    toast.success(t('lab.toastLogged', { n: nextIdx + 1 }));
    setFlashRowInfo({ practicalId: activePractical.id, rowIdx: nextIdx });
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      setFlashRowInfo(null);
    }, 2200);
  };

  const loadSamples = () => {
    if (!activePractical) return;
    setReadingsMap((prev) => ({
      ...prev,
      [activePractical.id]: activePractical.sampleRows.map((r) => ({ ...r })),
    }));
  };

  const addEmptyManualRow = () => {
    if (!activePractical) return;
    const blank: Record<string, number | string> = {};
    activePractical.tableColumns.forEach((col, i) => {
      blank[col.key] = i === 0 ? `${currentRows.length + 1}` : 0;
    });
    appendRow(blank);
  };

  const updateCell = (rowIdx: number, colKey: string, val: string) => {
    if (!activePractical) return;
    const numVal = Number(val);
    const parsed: number | string = val.trim() !== '' && Number.isFinite(numVal) ? numVal : val;
    setReadingsMap((prev) => {
      const list = [...(prev[activePractical.id] ?? [])];
      if (!list[rowIdx]) return prev;
      list[rowIdx] = { ...list[rowIdx], [colKey]: parsed };
      return { ...prev, [activePractical.id]: list };
    });
  };

  const deleteRow = (rowIdx: number) => {
    if (!activePractical) return;
    setReadingsMap((prev) => {
      const list = [...(prev[activePractical.id] ?? [])];
      list.splice(rowIdx, 1);
      return { ...prev, [activePractical.id]: list };
    });
  };

  const clearRows = () => {
    if (!activePractical) return;
    setReadingsMap((prev) => ({ ...prev, [activePractical.id]: [] }));
  };

  const totalDone = completedSet.size;
  const totalCatalog = ALL_LAB_PRACTICALS.length;

  // Detail Workbench View
  if (activePractical) {
    const isCompleted = completedSet.has(activePractical.id);
    const displayTitle = isSi ? activePractical.titleSi : activePractical.title;
    const unitTitleLocalized = getLocalizedUnitTitle(activePractical.unitTitle, lang);
    const allQuestions = [
      ...activePractical.preLabQuestions.map((q, i) => ({ ...q, kind: t('lab.preLab'), id: `pre-${i}` })),
      ...activePractical.postLabQuestions.map((q, i) => ({ ...q, kind: t('lab.postLab'), id: `post-${i}` })),
    ];

    return (
      <div className="space-y-5">
        {/* Top Breadcrumb & Completion Bar */}
        <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <LabButton
              variant="secondary"
              onClick={() => onSelectPractical(null)}
              className="shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t('lab.backToCatalog')}
            </LabButton>
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                <span>{activePractical.numberLabel}</span>
                <span>·</span>
                <span>{activePractical.unitCode}: {unitTitleLocalized}</span>
              </div>
              <h2 className="truncate text-base font-bold text-slate-900 dark:text-white">
                {displayTitle}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleComplete(activePractical.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              isCompleted
                ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300'
                : 'bg-emerald-600 text-white hover:bg-emerald-500'
            }`}
          >
            {isCompleted ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-4 w-4" />}
            {isCompleted ? t('lab.completedBadge') : t('lab.markCompleted')}
          </button>
        </div>

        {/* Two-Zone Workbench: Left Procedure + Interactive Sim | Right Table + Graph */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Left 7 cols: Data-driven Guided + Sandbox Workbench Shell */}
          <div className="min-w-0 xl:col-span-7">
            <LabWorkbenchShell
              practical={activePractical}
              rows={currentRows}
              onCaptureRow={appendRow}
              flashMessage={
                flashRowInfo?.practicalId === activePractical.id
                  ? t('lab.toastLogged', { n: flashRowInfo.rowIdx + 1 })
                  : null
              }
              onScrollToTable={() =>
                tableCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
              }
            />
          </div>

          {/* Right 5 cols: Editable Readings Table + Graph Plotter */}
          <div className="min-w-0 space-y-4 xl:col-span-5">
            <div ref={tableCardRef} className="glass-panel rounded-xl p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {t('lab.readingsTable')}
                  {currentRows.length > 0 && (
                    <span className="ml-2 font-mono text-xs font-normal text-sky-600 tabular-nums dark:text-sky-400">
                      ({currentRows.length})
                    </span>
                  )}
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  <LabButton
                    size="xs"
                    variant="active"
                    onClick={loadSamples}
                  >
                    <Database className="h-3 w-3" />
                    {t('lab.loadSampleData')}
                  </LabButton>
                  <LabButton
                    size="xs"
                    variant="secondary"
                    onClick={addEmptyManualRow}
                  >
                    <Plus className="h-3 w-3" />
                    {t('lab.addManualRow')}
                  </LabButton>
                  {currentRows.length > 0 && (
                    <button
                      type="button"
                      onClick={clearRows}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-600 transition-colors hover:bg-rose-500/20 dark:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                      {t('lab.clearReadings')}
                    </button>
                  )}
                </div>
              </div>

              {currentRows.length > 0 ? (
                <div className="overflow-x-auto rounded-lg border border-slate-200/70 dark:border-white/10">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-100/80 text-[11px] font-semibold text-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
                      <tr>
                        {activePractical.tableColumns.map((col) => (
                          <th key={col.key} className="whitespace-nowrap px-2.5 py-2">
                            {col.label}
                            {col.unit ? ` (${col.unit})` : ''}
                          </th>
                        ))}
                        <th className="w-8 px-1 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                      {currentRows.map((row, rIdx) => {
                        const isNewRow = flashRowInfo?.practicalId === activePractical.id && flashRowInfo.rowIdx === rIdx;
                        return (
                        <tr key={rIdx} className={isNewRow ? 'bg-emerald-500/15 ring-1 ring-inset ring-emerald-500/50 transition-colors' : 'transition-colors odd:bg-slate-500/[0.03]'}>
                          {activePractical.tableColumns.map((col) => (
                            <td key={col.key} className="px-1.5 py-1">
                              <input
                                type="text"
                                value={String(row[col.key] ?? '')}
                                onChange={(e) => updateCell(rIdx, col.key, e.target.value)}
                                className="w-full min-w-[54px] rounded border border-transparent bg-transparent px-1.5 py-1 font-mono text-xs text-slate-900 tabular-nums focus:border-[var(--accent-primary)] focus:bg-slate-500/10 focus:outline-none dark:text-slate-100"
                              />
                            </td>
                          ))}
                          <td className="px-1 py-1 text-right">
                            <button
                              type="button"
                              onClick={() => deleteRow(rIdx)}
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
                <div className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-xs text-slate-500 dark:border-white/15 dark:text-slate-400">
                  {isSi
                    ? 'සමාකරණයෙන් “පාඨාංකය සටහන් කරන්න” ඔබන්න හෝ නියැදි දත්ත පූරණය කරන්න.'
                    : 'Adjust controls and click "Record Reading", or load sample NIE readings above.'}
                </div>
              )}
            </div>

            <LabGraphPlotter practical={activePractical} rows={currentRows} />
          </div>
        </div>

        {/* Collapsible Reference Sections: Theory, Precautions, Pre/Post-Lab Questions */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          {/* Theory */}
          <Collapsible.Root
            open={openSections.theory}
            onOpenChange={() => toggleSection('theory')}
            className="glass-panel min-w-0 rounded-xl"
          >
            <Collapsible.Trigger asChild>
              <button
                type="button"
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-500/5 dark:text-white"
              >
                <span className="inline-flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-sky-500" />
                  {t('lab.theoryEquations')}
                </span>
                {openSections.theory ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
            </Collapsible.Trigger>
            <Collapsible.Content className="overflow-x-auto border-t border-slate-200/60 px-4 py-3 text-xs leading-relaxed text-slate-700 dark:border-white/10 dark:text-slate-200">
              <MathText text={activePractical.theoryFormula} />
            </Collapsible.Content>
          </Collapsible.Root>

          {/* Apparatus & Precautions */}
          <Collapsible.Root
            open={openSections.precautions}
            onOpenChange={() => toggleSection('precautions')}
            className="glass-panel min-w-0 rounded-xl"
          >
            <Collapsible.Trigger asChild>
              <button
                type="button"
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-500/5 dark:text-white"
              >
                <span className="inline-flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-amber-500" />
                  {t('lab.precautions')}
                </span>
                {openSections.precautions ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
            </Collapsible.Trigger>
            <Collapsible.Content className="space-y-2 border-t border-slate-200/60 px-4 py-3 text-xs text-slate-700 dark:border-white/10 dark:text-slate-300">
              <div>
                <span className="font-semibold text-slate-900 dark:text-white">{t('lab.apparatus')}: </span>
                {activePractical.apparatus.join(' · ')}
              </div>
              <ul className="list-disc space-y-1 pl-4">
                {activePractical.precautions.map((p, idx) => (
                  <li key={idx}>{p}</li>
                ))}
              </ul>
            </Collapsible.Content>
          </Collapsible.Root>

          {/* Pre-Lab & Post-Lab Questions */}
          <Collapsible.Root
            open={openSections.questions}
            onOpenChange={() => toggleSection('questions')}
            className="glass-panel min-w-0 rounded-xl"
          >
            <Collapsible.Trigger asChild>
              <button
                type="button"
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-500/5 dark:text-white"
              >
                <span className="inline-flex items-center gap-2">
                  <ClipboardCheck className="h-4 w-4 text-emerald-500" />
                  {t('lab.prePostQuestions')} ({allQuestions.length})
                </span>
                {openSections.questions ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
            </Collapsible.Trigger>
            <Collapsible.Content className="space-y-2.5 border-t border-slate-200/60 px-4 py-3 text-xs dark:border-white/10">
              {allQuestions.map((item) => {
                const shown = Boolean(revealedAnswers[item.id]);
                return (
                  <div key={item.id} className="glass-subtle rounded-lg p-2.5">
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
                      onClick={() =>
                        setRevealedAnswers((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                      }
                      className="mt-1.5 font-medium text-sky-600 hover:underline dark:text-sky-400"
                    >
                      {shown ? t('lab.hideAnswer') : t('lab.showAnswer')}
                    </button>
                  </div>
                );
              })}
            </Collapsible.Content>
          </Collapsible.Root>
        </div>
      </div>
    );
  }

  const unitSelectOptions = [
    { value: 'all', label: t('lab.allUnits') },
    ...unitOptions.map((u) => ({
      value: u.code,
      label: `${u.code} · ${u.title} (${u.count})`,
    })),
  ];

  // Catalog Browser View (42 Physics + 45 Chemistry)
  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="glass-panel flex flex-wrap items-start justify-between gap-4 rounded-xl p-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('lab.title')}
          </h1>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {t('lab.subtitle')}
          </p>
        </div>

        <div className="font-mono text-xs font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
          {t('lab.completedCount', { done: totalDone, total: totalCatalog })}
        </div>
      </div>

      {/* Subject Switcher, Unit Filter & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs.Root value={subject} onValueChange={(v) => handleSubjectSwitch(v as LabSubject)}>
          <Tabs.List className="glass-panel inline-flex rounded-xl p-1">
            <Tabs.Trigger
              value="physics"
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-500/10 hover:text-slate-900 data-[state=active]:accent-btn data-[state=active]:shadow-sm dark:text-slate-300 dark:hover:text-white"
            >
              <Atom className="h-3.5 w-3.5" />
              {t('lab.physicsTab')}
            </Tabs.Trigger>
            <Tabs.Trigger
              value="chemistry"
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-500/10 hover:text-slate-900 data-[state=active]:accent-btn data-[state=active]:shadow-sm dark:text-slate-300 dark:hover:text-white"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              {t('lab.chemistryTab')}
            </Tabs.Trigger>
          </Tabs.List>
        </Tabs.Root>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <AppSelect
            value={unitFilter}
            onValueChange={setUnitFilter}
            options={unitSelectOptions}
            ariaLabel={t('common.filter')}
            className="min-w-[185px] max-w-[260px]"
          />

          <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('lab.searchPlaceholder')}
              className="glass-subtle w-full rounded-lg py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[var(--accent-primary)] focus:outline-none dark:text-white"
            />
          </div>
        </div>
      </div>

      {/* Practicals Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filteredPracticals.map((p) => {
          const done = completedSet.has(p.id);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPractical(p.id)}
              className="glass-panel group flex flex-col justify-between rounded-xl p-4 text-left transition-all hover:border-[var(--accent-primary)] hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-sky-600 tabular-nums dark:text-sky-400">
                    {p.numberLabel} · {p.unitCode}
                  </span>
                  {done ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  ) : (
                    <Circle className="h-4 w-4 shrink-0 text-slate-300 group-hover:text-sky-400 dark:text-slate-600" />
                  )}
                </div>

                <h3 className="mt-1.5 text-sm font-semibold leading-snug text-slate-900 group-hover:text-sky-600 dark:text-white dark:group-hover:text-sky-300">
                  {isSi ? p.titleSi : p.title}
                </h3>

                <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                  {p.aim}
                </p>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-200/60 pt-2.5 font-mono text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                <span>{getLocalizedUnitTitle(p.unitTitle, lang)}</span>
                <span>{p.steps.length} {t('lab.stepsLabel')}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
