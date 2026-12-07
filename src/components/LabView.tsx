import React, { useMemo, useState } from 'react';
import { Tabs } from 'radix-ui';
import {
  ArrowLeft,
  Atom,
  CheckCircle2,
  Circle,
  FlaskConical,
  Search,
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
import { getPracticalSi } from '../lib/labCatalogSi.ts';
import { useI18n } from '../hooks/useI18n.ts';
import { AppSelect } from './ui.tsx';
import { LabButton } from './lab/LabControls.tsx';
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

  const completedSet = useMemo(() => new Set(db.labCompletedIds || []), [db.labCompletedIds]);

  const subjectPracticals = useMemo(() => getPracticalsBySubject(subject), [subject]);
  const unitOptions = useMemo(() => getUnitOptionsForSubject(subject, lang), [subject, lang]);

  const filteredPracticals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjectPracticals.filter((p) => {
      if (unitFilter !== 'all' && p.unitCode !== unitFilter) return false;
      if (!q) return true;
      const localizedUnit = getLocalizedUnitTitle(p.unitTitle, lang).toLowerCase();
      const si = getPracticalSi(p.id);
      return (
        p.title.toLowerCase().includes(q) ||
        p.titleSi.toLowerCase().includes(q) ||
        p.numberLabel.toLowerCase().includes(q) ||
        p.unitTitle.toLowerCase().includes(q) ||
        localizedUnit.includes(q) ||
        p.apparatus.some((a) => a.toLowerCase().includes(q)) ||
        Boolean(si?.apparatus.some((a) => a.toLowerCase().includes(q)))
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

  const toggleRevealAnswer = (id: string) => {
    setRevealedAnswers((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const totalDone = completedSet.size;
  const totalCatalog = ALL_LAB_PRACTICALS.length;

  if (!db.experimentalFeaturesEnabled) {
    return (
      <div className="glass-panel mx-auto max-w-2xl space-y-3 rounded-2xl p-6 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
          <FlaskConical className="h-5 w-5" />
        </div>
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          {t('lab.title')}
        </h2>
        <p className="muted-xs mx-auto max-w-md">
          {isSi
            ? 'අතථ්‍ය විද්‍යාගාරය පෙරනිමියෙන් සඟවා ඇත. විවෘත කිරීමට සැකසුම් → වැඩබිම → පර්යේෂණාත්මක විශේෂාංග සක්‍රීය කරන්න.'
            : 'The Virtual Science Lab is hidden by default. Enable Settings → Workspace → Experimental Features to unlock interactive Physics & Chemistry practicals.'}
        </p>
      </div>
    );
  }

  // Detail Side-by-Side 3-Pane Workbench View
  if (activePractical) {
    const isCompleted = completedSet.has(activePractical.id);
    const displayTitle = isSi ? activePractical.titleSi : activePractical.title;
    const unitTitleLocalized = getLocalizedUnitTitle(activePractical.unitTitle, lang);

    return (
      <div className="flex w-full flex-col gap-2">
        {/* Compact Top Breadcrumb & Completion Bar */}
        <div className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-1.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <LabButton
              variant="secondary"
              size="xs"
              onClick={() => onSelectPractical(null)}
              className="shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t('lab.backToCatalog')}
            </LabButton>
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono text-[10.5px] text-slate-500 dark:text-slate-400">
                <span>{activePractical.numberLabel}</span>
                <span>·</span>
                <span className="truncate">
                  {activePractical.unitCode}: {unitTitleLocalized}
                </span>
              </div>
              <h2 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                {displayTitle}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleComplete(activePractical.id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              isCompleted
                ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300'
                : 'bg-emerald-600 text-white hover:bg-emerald-500'
            }`}
          >
            {isCompleted ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
            {isCompleted ? t('lab.completedBadge') : t('lab.markCompleted')}
          </button>
        </div>

        {/* Full-Viewport Workbench: Collapsible Apparatus Box | Full-Scale Konva/Sim Bench | Collapsible Coach & Data Dock */}
        <LabWorkbenchShell
          practical={activePractical}
          rows={currentRows}
          onCaptureRow={appendRow}
          onLoadSamples={loadSamples}
          onAddManualRow={addEmptyManualRow}
          onUpdateCell={updateCell}
          onDeleteRow={deleteRow}
          onClearRows={clearRows}
          flashMessage={
            flashRowInfo?.practicalId === activePractical.id
              ? t('lab.toastLogged', { n: flashRowInfo.rowIdx + 1 })
              : null
          }
          flashRowInfo={flashRowInfo}
          revealedAnswers={revealedAnswers}
          onToggleRevealAnswer={toggleRevealAnswer}
        />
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

  // Catalog Browser View (43 Physics + 45 Chemistry)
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
          const si = isSi ? getPracticalSi(p.id) : undefined;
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
                  {si?.aim || p.aim}
                </p>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-200/60 pt-2.5 font-mono text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                <span>{getLocalizedUnitTitle(p.unitTitle, lang)}</span>
                <span>
                  {p.steps.length} {t('lab.stepsLabel')}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
