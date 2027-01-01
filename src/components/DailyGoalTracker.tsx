import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  Code2,
  Compass,
  Dumbbell,
  Flame,
  Gamepad2,
  GraduationCap,
  HeartHandshake,
  Languages,
  Music,
  Palette,
  Camera,
  PenLine,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import type { DailyGoalAspect, DailyGoalItem, HobbySlot } from '../types.ts';
import {
  DAILY_GOAL_PACKS,
  HOBBY_NAME_SI,
  INBUILT_HOBBY_NAMES,
  matchDailyGoalSuggestions,
  mergeCommonDatasetGoals,
  type DailyGoalTemplate,
} from '../lib/dailyGoals.ts';
import { fetchCommonDailyGoalPacks } from '../services/commonDatasetsService.ts';
import { useI18n } from '../hooks/useI18n.ts';
import { AppCollapsibleSection } from './ui.tsx';

interface DailyGoalTrackerProps {
  selectedDate: string;
  goals: DailyGoalItem[];
  configuredHobbies?: HobbySlot[];
  onAddGoal: (args: {
    title: string;
    aspect: DailyGoalAspect;
    hobbyName?: string;
    xpReward?: number;
  }) => void;
  onToggleGoal: (goalId: string) => void;
  onDeleteGoal: (goalId: string) => void;
}

const ASPECT_OPTIONS: Array<{
  id: DailyGoalAspect | 'all';
  labelEn: string;
  labelSi: string;
}> = [
  { id: 'all', labelEn: 'All', labelSi: 'සියල්ල' },
  { id: 'education', labelEn: 'Education', labelSi: 'අධ්‍යාපන' },
  { id: 'hobby', labelEn: 'Hobbies', labelSi: 'විනෝදාංශ' },
  { id: 'fitness', labelEn: 'Fitness & Health', labelSi: 'සෞඛ්‍ය හා ව්‍යායාම' },
  { id: 'mindset', labelEn: 'Mindset', labelSi: 'මනස හා චර්යාව' },
];

function getHobbyIcon(name: string) {
  switch (name) {
    case 'Reading':
      return BookOpen;
    case 'Coding / Side Project':
      return Code2;
    case 'Music / Instrument':
      return Music;
    case 'Art / Sketching':
      return Palette;
    case 'Gaming / Esports':
      return Gamepad2;
    case 'Language Learning':
      return Languages;
    case 'Journaling & Reflection':
      return PenLine;
    case 'Photography / Design':
      return Camera;
    default:
      return Sparkles;
  }
}

function getAspectBadgeStyle(aspect: DailyGoalAspect): string {
  switch (aspect) {
    case 'education':
      return 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300';
    case 'hobby':
      return 'bg-violet-500/15 text-violet-700 dark:text-violet-300';
    case 'fitness':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
    case 'mindset':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
    default:
      return 'bg-slate-500/15 text-slate-700 dark:text-slate-300';
  }
}

export const DailyGoalTracker: React.FC<DailyGoalTrackerProps> = ({
  selectedDate,
  goals,
  configuredHobbies = [],
  onAddGoal,
  onToggleGoal,
  onDeleteGoal,
}) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';

  const [aspectFilter, setAspectFilter] = useState<DailyGoalAspect | 'all'>('all');
  const [selectedHobby, setSelectedHobby] = useState<string | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [customAspect, setCustomAspect] = useState<DailyGoalAspect>('education');
  const [customXp, setCustomXp] = useState<number>(120);
  const [showIdeas, setShowIdeas] = useState(false);
  const [commonDatasetItems, setCommonDatasetItems] = useState<DailyGoalTemplate[]>([]);

  useEffect(() => {
    let active = true;
    void fetchCommonDailyGoalPacks().then((items) => {
      if (active && items.length > 0) {
        setCommonDatasetItems(items);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const allTemplates = useMemo(
    () => mergeCommonDatasetGoals(commonDatasetItems),
    [commonDatasetItems]
  );

  const configuredHobbyNames = useMemo(
    () => configuredHobbies.map((h) => h.title.trim()).filter(Boolean),
    [configuredHobbies]
  );

  // Put user's configured hobbies first, followed by all 8 inbuilt hobbies
  const orderedHobbies = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ name: string; isConfigured: boolean }> = [];
    for (const h of configuredHobbyNames) {
      if (!seen.has(h.toLowerCase())) {
        seen.add(h.toLowerCase());
        list.push({ name: h, isConfigured: true });
      }
    }
    for (const builtIn of INBUILT_HOBBY_NAMES) {
      if (!seen.has(builtIn.toLowerCase())) {
        seen.add(builtIn.toLowerCase());
        list.push({ name: builtIn, isConfigured: false });
      }
    }
    return list;
  }, [configuredHobbyNames]);

  const suggestions = useMemo(
    () =>
      matchDailyGoalSuggestions({
        query: customTitle,
        aspect: selectedHobby ? 'hobby' : aspectFilter,
        activeHobby: selectedHobby,
        configuredHobbies: configuredHobbyNames,
        templates: allTemplates,
        limit: customTitle.trim() ? 6 : 4,
      }),
    [allTemplates, aspectFilter, configuredHobbyNames, customTitle, selectedHobby]
  );

  const doneCount = goals.filter((g) => g.completed).length;
  const earnedXpToday = goals
    .filter((g) => g.completed)
    .reduce((sum, g) => sum + (Number(g.xpReward) || 0), 0);
  const existingTitlesLower = new Set(goals.map((g) => g.title.trim().toLowerCase()));

  const handleSubmitCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customTitle.trim();
    if (!trimmed) return;
    onAddGoal({
      title: trimmed,
      aspect: selectedHobby ? 'hobby' : customAspect,
      ...(selectedHobby ? { hobbyName: selectedHobby } : {}),
      xpReward: customXp,
    });
    setCustomTitle('');
  };

  return (
    <AppCollapsibleSection
      sectionKey="planner_daily_goal_tracker"
      testId="daily-goal-tracker"
      lang={lang}
      defaultOpen={true}
      icon={<Target className="accent-text h-4 w-4" />}
      title={isSi ? 'දෛනික ඉහළ බලපෑම් ඉලක්ක' : 'Daily High-Impact Goal Tracker'}
      subtitle={
        isSi
          ? `${selectedDate} · අධ්‍යාපනය, විනෝදාංශ හා ජීවිතයේ සෑම අංශයකින්ම අද ඉලක්කයක් සම්පූර්ණ කර අතිරේක XP දිනාගන්න`
          : `${selectedDate} · Pick or set a meaningful daily goal across study, hobbies, fitness & mindset for extra XP`
      }
      badge={
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-md bg-slate-900/[0.06] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:bg-white/[0.08] dark:text-slate-200">
            {doneCount}/{goals.length} {isSi ? 'සම්පූර්ණයි' : 'done'}
          </span>
          {earnedXpToday > 0 && (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
              <Flame className="h-3 w-3" />+{earnedXpToday} {isSi ? 'ලකුණු' : 'XP'}
            </span>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {/* Input Bar + Keyword Suggestions Trigger */}
        <form onSubmit={handleSubmitCustom} className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <input
              type="text"
              value={customTitle}
              onChange={(e) => {
                const val = e.target.value;
                setCustomTitle(val);
              }}
              placeholder={
                isSi
                  ? 'අද ඉලක්කය ලියන්න හෝ මූල පදයක් යොදන්න (උදා: Coding, Music, Paper, Gym)...'
                  : 'Set today’s high-impact goal or type a keyword (e.g., Coding, Music, Reading, Paper)...'
              }
              maxLength={140}
              className="w-full rounded-xl border border-slate-300/70 bg-white/75 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/45 dark:text-slate-100"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label={isSi ? 'අංශය' : 'Goal Aspect'}
              value={selectedHobby ? 'hobby' : customAspect}
              onChange={(e) => {
                const next = e.target.value as DailyGoalAspect;
                setCustomAspect(next);
                if (next !== 'hobby') setSelectedHobby(null);
              }}
              className="rounded-xl border border-slate-300/70 bg-white/75 px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/45 dark:text-slate-100"
            >
              <option value="education">{isSi ? 'අධ්‍යාපන' : 'Education'}</option>
              <option value="hobby">{isSi ? 'විනෝදාංශ' : 'Hobby'}</option>
              <option value="fitness">{isSi ? 'ශාරීරික සුවතා' : 'Fitness'}</option>
              <option value="mindset">{isSi ? 'මනස හා චර්යාව' : 'Mindset'}</option>
              <option value="general">{isSi ? 'සාමාන්‍ය' : 'General'}</option>
            </select>
            <select
              aria-label={isSi ? 'XP ත්‍යාගය' : 'XP Reward'}
              value={customXp}
              onChange={(e) => setCustomXp(Number(e.target.value))}
              className="rounded-xl border border-slate-300/70 bg-white/75 px-2.5 py-2 font-mono text-xs font-semibold tabular-nums text-slate-800 focus:border-[var(--accent-primary)] focus:outline-none dark:border-white/15 dark:bg-slate-950/45 dark:text-slate-100"
            >
              <option value={80}>+80 XP</option>
              <option value={120}>+120 XP</option>
              <option value={160}>+160 XP</option>
              <option value={220}>+220 XP</option>
            </select>
            <button
              type="submit"
              disabled={!customTitle.trim()}
              className="accent-btn inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-45 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              {isSi ? 'ඉලක්කය එක් කරන්න' : 'Set Goal'}
            </button>
          </div>
        </form>

        {/* Active Today Checklist */}
        {goals.length > 0 && (
          <div className="space-y-1.5">
            {goals.map((g) => {
              const hobbyLabel = g.hobbyName
                ? isSi
                  ? HOBBY_NAME_SI[g.hobbyName] || g.hobbyName
                  : g.hobbyName
                : null;
              const aspectText =
                g.aspect === 'education'
                  ? isSi ? 'අධ්‍යාපන' : 'Education'
                  : g.aspect === 'hobby'
                    ? hobbyLabel || (isSi ? 'විනෝදාංශ' : 'Hobby')
                    : g.aspect === 'fitness'
                      ? isSi ? 'සුවතා' : 'Fitness'
                      : g.aspect === 'mindset'
                        ? isSi ? 'මනස' : 'Mindset'
                        : isSi ? 'සාමාන්‍ය' : 'General';
              return (
                <div
                  key={g.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 transition-colors ${
                    g.completed
                      ? 'border-emerald-500/35 bg-emerald-500/10'
                      : 'border-slate-200/70 bg-white/45 dark:border-white/10 dark:bg-white/[0.03]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onToggleGoal(g.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        g.completed
                          ? 'border-emerald-500 bg-emerald-500 text-white'
                          : 'border-slate-400/70 bg-transparent text-transparent hover:border-[var(--accent-primary)] dark:border-white/25'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-xs font-medium ${
                          g.completed
                            ? 'line-through text-slate-500 dark:text-slate-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {g.title}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${getAspectBadgeStyle(
                        g.aspect
                      )}`}
                    >
                      {aspectText}
                    </span>
                    <span
                      className={`font-mono text-[11px] font-semibold tabular-nums ${
                        g.completed
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      +{g.xpReward} {isSi ? 'ලකුණු' : 'XP'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteGoal(g.id)}
                      aria-label={isSi ? 'ඉවත් කරන්න' : 'Remove goal'}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Aspect Tabs & Inbuilt Hobby Goal Sets (collapsed by default unless user types a keyword) */}
        <div className="space-y-2">
          <button
            type="button"
            aria-expanded={showIdeas || Boolean(customTitle.trim())}
            onClick={() => setShowIdeas((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-900/[0.05] hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            <Sparkles className="accent-text h-3.5 w-3.5 shrink-0" />
            <span>
              {showIdeas || customTitle.trim()
                ? isSi ? 'ඉලක්ක අදහස් සඟවන්න' : 'Hide goal ideas'
                : isSi ? 'ඉලක්ක අදහස් පිරික්සන්න (විනෝදාංශ 8ක් ඇතුළුව)' : 'Browse goal ideas (incl. 8 hobby packs)'}
            </span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                showIdeas || customTitle.trim() ? 'rotate-180' : ''
              }`}
            />
          </button>

          {(showIdeas || Boolean(customTitle.trim())) && (
          <div className="space-y-2.5 rounded-xl border border-slate-200/70 bg-slate-900/[0.02] p-3 dark:border-white/10 dark:bg-white/[0.02]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {ASPECT_OPTIONS.map((opt) => {
                const active = !selectedHobby && aspectFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSelectedHobby(null);
                      setAspectFilter(opt.id);
                      if (opt.id !== 'all') setCustomAspect(opt.id);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'accent-btn text-white'
                        : 'glass-subtle text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {isSi ? opt.labelSi : opt.labelEn}
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {customTitle.trim()
                ? isSi
                  ? `"${customTitle.trim()}" සඳහා ගැලපෙන ඉලක්ක`
                  : `Matching goals for "${customTitle.trim()}"`
                : isSi
                  ? 'ඉක්මනින් එක් කිරීමට ඉලක්කයක් තෝරන්න'
                  : 'Curated high-impact packs'}
            </span>
          </div>

          {/* 8 Inbuilt Hobby Goal Set Selector */}
          {(aspectFilter === 'all' || aspectFilter === 'hobby' || selectedHobby) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {orderedHobbies.map((hb) => {
                const HobbyIcon = getHobbyIcon(hb.name);
                const active = selectedHobby === hb.name;
                const label = isSi ? HOBBY_NAME_SI[hb.name] || hb.name : hb.name;
                return (
                  <button
                    key={hb.name}
                    type="button"
                    onClick={() => {
                      if (active) {
                        setSelectedHobby(null);
                      } else {
                        setSelectedHobby(hb.name);
                        setAspectFilter('hobby');
                        setCustomAspect('hobby');
                      }
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 accent-text font-semibold'
                        : hb.isConfigured
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:brightness-110 dark:text-emerald-300'
                          : 'border-slate-300/60 bg-white/50 text-slate-600 hover:border-[var(--accent-primary)]/50 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300'
                    }`}
                  >
                    <HobbyIcon className="h-3 w-3 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Matched Goal Suggestions Grid */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {suggestions.length === 0 ? (
              <div className="col-span-full py-2 text-center text-xs text-slate-500 dark:text-slate-400">
                {isSi
                  ? 'ගැලපෙන පෙරසැකසූ ඉලක්ක හමු නොවීය — ඉහත බොත්තමෙන් ඔබේම ඉලක්කය එක් කරන්න.'
                  : 'No preset match — click "Set Goal" above to add your custom daily goal!'}
              </div>
            ) : (
              suggestions.map((tpl) => {
                const title = isSi ? tpl.titleSi : tpl.titleEn;
                const catLabel = isSi ? tpl.categoryLabelSi : tpl.categoryLabelEn;
                const alreadyAdded = existingTitlesLower.has(title.trim().toLowerCase());
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={alreadyAdded}
                    onClick={() =>
                      onAddGoal({
                        title,
                        aspect: tpl.aspect,
                        hobbyName: tpl.hobbyName,
                        xpReward: tpl.xpReward,
                      })
                    }
                    className={`flex items-start justify-between gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                      alreadyAdded
                        ? 'border-emerald-500/30 bg-emerald-500/5 opacity-60 cursor-default'
                        : 'border-slate-200/70 bg-white/60 hover:border-[var(--accent-primary)]/60 hover:bg-white/90 dark:border-white/10 dark:bg-white/[0.03] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${getAspectBadgeStyle(
                            tpl.aspect
                          )}`}
                        >
                          {catLabel}
                        </span>
                        <span className="font-mono text-[10px] font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                          +{tpl.xpReward} {isSi ? 'ලකුණු' : 'XP'}
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-medium text-slate-800 dark:text-slate-200 leading-snug">
                        {title}
                      </div>
                    </div>
                    <span className="mt-1 shrink-0 rounded-lg bg-slate-900/[0.06] p-1 text-slate-600 dark:bg-white/[0.08] dark:text-slate-300">
                      {alreadyAdded ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                    </span>
                  </button>
                );
              })
            )}
          </div>
          </div>
          )}
        </div>
      </div>
    </AppCollapsibleSection>
  );
};
