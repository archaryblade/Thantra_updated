import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Download,
  EyeOff,
  FileCheck2,
  Flame,
  KeyRound,
  Lock,
  Plus,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { LeaderboardPrivacyPrefs } from '../types.ts';
import type { LeaderboardPeerEntry } from '../lib/controllerTypes.ts';
import {
  DEFAULT_LEADERBOARD_PRIVACY,
  type LeaderboardSortKey,
  type LeaderboardTimeframe,
  hasAnyLeaderboardSharing,
  isLeaderboardTrustedOnly,
  isTrustedPeerKey,
  normalizeLeaderboardGroupCode,
  normalizeTrustedPeerKeyInput,
  sanitizeLeaderboardPrivacy,
  shortKeyFingerprint,
} from '../lib/leaderboard.ts';
import { readSessionJSON, writeSessionJSON } from '../lib/safeStorage.ts';
import { useI18n } from '../hooks/useI18n.ts';
import type { ToolPlugin, ToolPluginContext } from './types.ts';

const LEADERBOARD_UI_KEY = 'thantra_leaderboard_ui_v2';

interface LeaderboardUiState {
  timeframe: LeaderboardTimeframe;
  sortBy: LeaderboardSortKey;
  showPrivacyPanel: boolean;
  showRoomPanel: boolean;
}

function fmtHoursMin(totalMin: number | null): string {
  if (totalMin === null) return '—';
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function fmtRelativeTime(ts: number, isSi: boolean): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return isSi ? 'දැන්' : 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return isSi ? `මිනි ${mins}` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isSi ? `පැ ${hrs}` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return isSi ? `දින ${days}` : `${days}d ago`;
}

function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const part1 = Array.from(bytes.slice(0, 4))
    .map((b) => alphabet[b % alphabet.length])
    .join('');
  const part2 = Array.from(bytes.slice(4, 8))
    .map((b) => alphabet[b % alphabet.length])
    .join('');
  return `TN-${part1}-${part2}`;
}

function getBucketSortValue(
  entry: LeaderboardPeerEntry,
  timeframe: LeaderboardTimeframe,
  sortBy: LeaderboardSortKey
): number | null {
  const b = entry.buckets[timeframe];
  switch (sortBy) {
    case 'studyMin':
      return b.studyMin;
    case 'exercises':
      return b.exercises;
    case 'papers':
      return b.papers;
    case 'focusScore':
      return b.focusScore;
    case 'studyRoomMin':
      return b.studyRoomMin;
    case 'xpDelta':
    default:
      return b.xpDelta;
  }
}

const LeaderboardPanel: React.FC<{ ctx: ToolPluginContext }> = ({ ctx }) => {
  const { lang } = useI18n();
  const isSi = lang === 'si';
  const lb = ctx.leaderboard;
  const bd = ctx.bodyDoubling;

  const [uiState, setUiState] = useState<LeaderboardUiState>(() =>
    readSessionJSON<LeaderboardUiState>(LEADERBOARD_UI_KEY, {
      timeframe: 'week',
      sortBy: 'xpDelta',
      showPrivacyPanel: false,
      showRoomPanel: true,
    })
  );

  const savedRoomCode = normalizeLeaderboardGroupCode(ctx.db.leaderboardRoomCode);
  const trustedPeerKeys = useMemo(
    () => (Array.isArray(ctx.db.trustedPeerKeys) ? ctx.db.trustedPeerKeys : []),
    [ctx.db.trustedPeerKeys]
  );
  const trustedOnly = isLeaderboardTrustedOnly(ctx.db);

  const [roomCodeDraft, setRoomCodeDraft] = useState(savedRoomCode);
  const [friendKeyDraft, setFriendKeyDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setRoomCodeDraft(savedRoomCode);
  }, [savedRoomCode]);

  const updateUi = (patch: Partial<LeaderboardUiState>) => {
    setUiState((prev) => {
      const next = { ...prev, ...patch };
      writeSessionJSON(LEADERBOARD_UI_KEY, next);
      return next;
    });
  };

  const privacy = useMemo(
    () => sanitizeLeaderboardPrivacy(ctx.db.leaderboardPrivacy ?? DEFAULT_LEADERBOARD_PRIVACY),
    [ctx.db.leaderboardPrivacy]
  );
  const sharingEnabled = hasAnyLeaderboardSharing(privacy);

  const knownNameByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of lb.entries) {
      if (!entry.isSelf && entry.pubKey) {
        map.set(entry.pubKey, entry.displayName);
        map.set(shortKeyFingerprint(entry.pubKey), entry.displayName);
      }
    }
    for (const peer of bd.peers) {
      if (peer.signingPubKey) {
        map.set(peer.signingPubKey, peer.name);
        map.set(shortKeyFingerprint(peer.signingPubKey), peer.name);
      }
    }
    return map;
  }, [bd.peers, lb.entries]);

  const sortedEntries = useMemo(() => {
    const list = [...lb.entries];
    list.sort((a, b) => {
      const av = getBucketSortValue(a, uiState.timeframe, uiState.sortBy);
      const bv = getBucketSortValue(b, uiState.timeframe, uiState.sortBy);
      if (av === null && bv === null) {
        if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
        return a.displayName.localeCompare(b.displayName);
      }
      if (av === null) return 1;
      if (bv === null) return -1;
      if (bv !== av) return bv - av;
      const ax = a.buckets[uiState.timeframe].xpDelta ?? -1;
      const bx = b.buckets[uiState.timeframe].xpDelta ?? -1;
      if (bx !== ax) return bx - ax;
      return a.displayName.localeCompare(b.displayName);
    });
    return list;
  }, [lb.entries, uiState.sortBy, uiState.timeframe]);

  const copyToken = (id: string, val: string, label: string) => {
    void navigator.clipboard?.writeText(val);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    ctx.showToast(label);
  };

  const applyRoomCode = (nextCodeRaw: string) => {
    const clean = normalizeLeaderboardGroupCode(nextCodeRaw);
    setRoomCodeDraft(clean);
    ctx.mutateDb((draft) => {
      if (clean) {
        draft.leaderboardRoomCode = clean;
      } else {
        delete draft.leaderboardRoomCode;
      }
    });
    ctx.showToast(
      clean
        ? isSi
          ? `කණ්ඩායම් කේතය යොදන ලදී (${clean}).`
          : `Joined room (${clean}).`
        : isSi
          ? 'කණ්ඩායමෙන් ඉවත් විය.'
          : 'Left shared room.'
    );
  };

  const handleGenerateRoomCode = () => {
    applyRoomCode(generateRoomCode());
  };

  const addTrustedKey = (rawKey: string) => {
    const clean = normalizeTrustedPeerKeyInput(rawKey);
    if (!clean) return;
    if (
      lb.selfPubKey &&
      (clean === lb.selfPubKey || clean.replace(/\.\.\./g, '…') === shortKeyFingerprint(lb.selfPubKey))
    ) {
      ctx.showToast(
        isSi
          ? 'ඔබේම හැඳුනුම් කේතය දැනටමත් එකතු කර ඇත.'
          : 'Your own ID is already included.'
      );
      return;
    }
    let added = false;
    ctx.mutateDb((draft) => {
      const existing = Array.isArray(draft.trustedPeerKeys) ? draft.trustedPeerKeys : [];
      if (!existing.includes(clean)) {
        draft.trustedPeerKeys = [...existing, clean].slice(0, 100);
        added = true;
      }
    });
    setFriendKeyDraft('');
    ctx.showToast(
      added
        ? isSi
          ? `මිතුරා එක් කරන ලදී (${shortKeyFingerprint(clean)}).`
          : `Saved friend (${shortKeyFingerprint(clean)}).`
        : isSi
          ? 'මෙම මිතුරා දැනටමත් ලැයිස්තුවේ ඇත.'
          : 'Already in your saved friends.'
    );
  };

  const removeTrustedKey = (keyToRemove: string) => {
    ctx.mutateDb((draft) => {
      const existing = Array.isArray(draft.trustedPeerKeys) ? draft.trustedPeerKeys : [];
      const next = existing.filter((k) => k !== keyToRemove);
      if (next.length > 0) {
        draft.trustedPeerKeys = next;
      } else {
        delete draft.trustedPeerKeys;
      }
    });
    ctx.showToast(
      isSi ? 'මිතුරා ඉවත් කරන ලදී.' : 'Removed from saved friends.'
    );
  };

  const handleTrustStudyRoomPeers = () => {
    if (!bd.inRoom) {
      ctx.showToast(
        isSi
          ? 'පළමුව අධ්‍යයන කාමරයකට එක්වන්න.'
          : 'Join a Study Room first to add friends from it.'
      );
      return;
    }
    const candidateKeys = bd.peers
      .map((p) => p.signingPubKey)
      .filter((k): k is string => Boolean(k && (!lb.selfPubKey || k !== lb.selfPubKey)));
    if (candidateKeys.length === 0) {
      ctx.showToast(
        isSi
          ? 'කාමරයේ මිතුරන්ගේ හැඳුනුම් කේත තවම නොලැබුණි.'
          : 'No friend IDs available yet — ask them to copy and share their ID.'
      );
      return;
    }
    let addedCount = 0;
    ctx.mutateDb((draft) => {
      const cur = new Set(Array.isArray(draft.trustedPeerKeys) ? draft.trustedPeerKeys : []);
      for (const k of candidateKeys) {
        if (!cur.has(k)) {
          cur.add(k);
          addedCount++;
        }
      }
      draft.trustedPeerKeys = Array.from(cur).slice(0, 100);
    });
    ctx.showToast(
      addedCount > 0
        ? isSi
          ? `මිතුරන් ${addedCount} ක් එක් කළා.`
          : `Added ${addedCount} friend(s) from Study Room.`
        : isSi
          ? 'කාමරයේ සියලු මිතුරන් දැනටමත් එකතු කර ඇත.'
          : 'Everyone in the Study Room is already saved.'
    );
  };

  const toggleTrustedOnly = () => {
    const next = !trustedOnly;
    ctx.mutateDb((draft) => {
      draft.leaderboardTrustedOnly = next;
    });
    ctx.showToast(
      next
        ? isSi
          ? 'සුරැකි මිතුරන් සහ ඔබේ කණ්ඩායම පමණක් පෙන්වයි.'
          : 'Showing saved friends and active room members only.'
        : isSi
          ? 'සියලු වලංගු ඇතුළත් කිරීම් පෙන්වයි.'
          : 'Showing all valid imported and room entries.'
    );
  };

  const togglePrivacyKey = (key: keyof LeaderboardPrivacyPrefs) => {
    ctx.mutateDb((draft) => {
      const cur = sanitizeLeaderboardPrivacy(draft.leaderboardPrivacy);
      draft.leaderboardPrivacy = {
        ...cur,
        [key]: !cur[key],
      };
    });
  };

  const setAllPrivacy = (val: boolean) => {
    ctx.mutateDb((draft) => {
      draft.leaderboardPrivacy = {
        shareStudyTime: val,
        shareExercises: val,
        sharePapersXp: val,
        shareInsights: val,
        shareStudyRoom: val,
      };
    });
  };

  const handleExport = async () => {
    const json = await (lb.exportMyPacketJson());
    if (!json) {
      ctx.showToast(isSi ? 'ගොනුව සෑදිය නොහැකි විය.' : 'Could not export rankings file.');
      return;
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `thantra-rankings-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    ctx.showToast(isSi ? 'ශ්‍රේණිගත කිරීම් ගොනුව බාගන්නා ලදී.' : 'Exported rankings file.');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const res = await lb.importPeerPacketJson(parsed);
      if (res.ok) {
        ctx.showToast(isSi ? 'ශ්‍රේණිගත කිරීම් යාවත්කාලීන කරන ලදී.' : 'Rankings updated from file.');
      } else {
        ctx.showToast(
          isSi ? `ආයාත කළ නොහැක: ${res.error || 'වලංගු නැත'}` : `Skipped file: ${res.error}`
        );
      }
    } catch {
      ctx.showToast(isSi ? 'වලංගු JSON ගොනුවක් නොවේ.' : 'Please select a valid JSON file.');
    }
  };

  const privacyOptions: Array<{
    key: keyof LeaderboardPrivacyPrefs;
    label: string;
    desc: string;
  }> = [
    {
      key: 'shareStudyTime',
      label: isSi ? 'අධ්‍යයන කාලය' : 'Study Time',
      desc: isSi ? 'දෛනික, සතිපතා හා මාසික පැය' : 'Daily, weekly & monthly hours',
    },
    {
      key: 'shareExercises',
      label: isSi ? 'අභ්‍යාස' : 'Exercises',
      desc: isSi ? 'ව්‍යායාම හා පුහුණු වාර' : 'Workouts, questions & reviews',
    },
    {
      key: 'sharePapersXp',
      label: isSi ? 'පත්‍ර හා XP' : 'Papers & XP',
      desc: isSi ? 'සම්පූර්ණ කළ පත්‍ර හා XP' : 'Completed papers & XP earned',
    },
    {
      key: 'shareInsights',
      label: isSi ? 'අවධාන ලකුණු' : 'Focus Score',
      desc: isSi ? '0–100 අවධාන ප්‍රතිශතය' : '0–100 focus score',
    },
    {
      key: 'shareStudyRoom',
      label: isSi ? 'කාමර කාලය' : 'Study Room',
      desc: isSi ? 'කාමරයේ ගත කළ කාලය' : 'Time & messages in study rooms',
    },
  ];

  const sortColumns: Array<{
    id: LeaderboardSortKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'xpDelta', label: 'XP', icon: Flame },
    { id: 'studyMin', label: isSi ? 'කාලය' : 'Study Time', icon: Clock },
    { id: 'papers', label: isSi ? 'පත්‍ර' : 'Papers', icon: FileCheck2 },
    { id: 'exercises', label: isSi ? 'අභ්‍යාස' : 'Exercises', icon: Sparkles },
    { id: 'focusScore', label: isSi ? 'අවධානය' : 'Focus', icon: ShieldCheck },
    { id: 'studyRoomMin', label: isSi ? 'කාමරය' : 'Room', icon: Users },
  ];

  const openRelays = lb.relayStatuses.filter((r) => r.label === 'open').length;
  const isRoomActive = Boolean(lb.activeGroupRoomId);
  const recordCount = Math.max(0, (lb.chainLength ?? 1) - 1);

  return (
    <div className="space-y-4">
      {/* Header & Quick Actions */}
      <div className="glass-panel rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Trophy className="accent-text h-5 w-5" />
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {isSi ? 'ප්‍රමුඛතා පුවරුව' : 'Leaderboard'}
              </h3>
            </div>
            <p className="muted-xs mt-1">
              {isSi
                ? 'ගිණුමක් අවශ්‍ය නැත — මෙම උපාංගයේ හෝ කණ්ඩායම් කේතයක් සමඟ ප්‍රගතිය සසඳන්න.'
                : 'No sign-in required. Compare progress on this browser or with anyone sharing your room code.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void lb.syncNow()}
              disabled={lb.syncing}
              className="accent-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${lb.syncing ? 'animate-spin' : ''}`} />
              <span>{isSi ? 'යාවත්කාලීන කරන්න' : 'Sync'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleExport()}
              className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
              title={isSi ? 'ශ්‍රේණිගත කිරීම් ගොනුව බාගන්න' : 'Export rankings file'}
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isSi ? 'නිර්යාත' : 'Export'}</span>
            </button>

            <label className="glass-subtle inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200">
              <Upload className="h-3.5 w-3.5" />
              <span>{isSi ? 'ආයාත' : 'Import'}</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleImport(e)}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-600 dark:text-slate-300">
          <span className="glass-subtle inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-mono tabular-nums">
            <Radio
              className={`h-3 w-3 ${
                isRoomActive && (lb.connectedPeerCount > 0 || openRelays > 0)
                  ? 'text-emerald-500'
                  : 'text-slate-400'
              }`}
            />
            <span>
              {isRoomActive
                ? isSi
                  ? `සජීවී ${lb.connectedPeerCount} · පුද්ගලයන් ${sortedEntries.length}`
                  : `${lb.connectedPeerCount} online · ${sortedEntries.length} total`
                : isSi
                  ? `මෙම උපාංගය · සටහන් ${recordCount}`
                  : `This site · ${recordCount} saved`}
            </span>
          </span>

          {lb.lastSyncedAt && (
            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              {isSi
                ? `යාවත්කාලීන කළේ: ${fmtRelativeTime(lb.lastSyncedAt, true)}`
                : `Updated ${fmtRelativeTime(lb.lastSyncedAt, false)}`}
            </span>
          )}

          {lb.rejectedCount > 0 && (
            <span className="text-amber-600 dark:text-amber-300">
              {isSi
                ? `නොගැළපෙන ගොනු ${lb.rejectedCount} ක් ප්‍රතික්ෂේප කළා`
                : `${lb.rejectedCount} invalid update(s) skipped`}
            </span>
          )}
        </div>
      </div>

      {/* Room Code & Saved Friends */}
      <div className="glass-panel rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => updateUi({ showRoomPanel: !uiState.showRoomPanel })}
            className="flex items-center gap-2 text-left"
          >
            <KeyRound
              className={`h-4 w-4 ${isRoomActive || trustedPeerKeys.length > 0 ? 'accent-text' : 'text-slate-400'}`}
            />
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                {isSi ? 'කණ්ඩායම් කේතය සහ මිතුරන්' : 'Share Room & Friends'}
              </div>
              <div className="muted-2xs">
                {isRoomActive
                  ? isSi
                    ? `කණ්ඩායම: ${savedRoomCode}`
                    : `Room active: ${savedRoomCode}`
                  : isSi
                    ? 'වෙනත් උපාංග සමඟ සැසඳීමට කෙටි කේතයක් සාදන්න හෝ ගොනුවක් ආයාත කරන්න.'
                    : 'Enter a shared code to sync with friends, or exchange exported files.'}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => updateUi({ showRoomPanel: !uiState.showRoomPanel })}
            className="glass-subtle rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
          >
            {uiState.showRoomPanel ? (isSi ? 'සඟවන්න' : 'Hide') : isSi ? 'වෙනස් කරන්න' : 'Manage'}
          </button>
        </div>

        {uiState.showRoomPanel && (
          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {/* Room Code */}
            <div className="glass-subtle rounded-xl border border-slate-200/60 p-3 space-y-2.5 dark:border-white/10">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {isSi ? 'කණ්ඩායම් කේතය' : 'Room Code'}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  value={roomCodeDraft}
                  onChange={(e) => setRoomCodeDraft(e.target.value.slice(0, 64))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      applyRoomCode(roomCodeDraft);
                    }
                  }}
                  placeholder={isSi ? 'උදා: STUDY-2027' : 'Enter or create a room code…'}
                  className="min-w-0 flex-1 rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => applyRoomCode(roomCodeDraft)}
                  disabled={normalizeLeaderboardGroupCode(roomCodeDraft) === savedRoomCode}
                  className="accent-btn rounded-lg px-2.5 py-1.5 text-xs font-semibold disabled:opacity-45"
                >
                  {savedRoomCode ? (isSi ? 'සුරකින්න' : 'Update') : isSi ? 'එක්වන්න' : 'Join'}
                </button>
                <button
                  type="button"
                  onClick={handleGenerateRoomCode}
                  className="glass-panel rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:brightness-110 dark:text-slate-200"
                >
                  {isSi ? 'නව කේතය' : 'New Code'}
                </button>
                {savedRoomCode && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        copyToken(
                          'room_code',
                          savedRoomCode,
                          isSi ? 'කණ්ඩායම් කේතය පිටපත් කළා.' : 'Copied room code.'
                        )
                      }
                      aria-label={isSi ? 'පිටපත් කරන්න' : 'Copy room code'}
                      className="glass-panel inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
                    >
                      {copiedId === 'room_code' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyRoomCode('')}
                      className="glass-panel rounded-lg px-2 py-1.5 text-xs font-medium text-rose-600 hover:brightness-110 dark:text-rose-400"
                    >
                      {isSi ? 'ඉවත් වන්න' : 'Leave'}
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-slate-200/60 pt-2.5 dark:border-white/10">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                    {isSi ? 'සුරැකි මිතුරන් පමණක්' : 'Saved Friends Only'}
                  </div>
                  <div className="text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                    {trustedOnly
                      ? isSi
                        ? 'ඔබ සුරැකි මිතුරන් හා මෙම කණ්ඩායමේ අය පමණක් පෙන්වයි.'
                        : 'Only shows saved friends and members in your active room.'
                      : isSi
                        ? 'වලංගු ඕනෑම ආයාත කළ ප්‍රතිඵලයක් පෙන්වයි.'
                        : 'Shows every valid entry you import or receive.'}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={trustedOnly}
                  onClick={toggleTrustedOnly}
                  className={`shrink-0 rounded-lg border px-2.5 py-1 font-mono text-[10px] font-bold transition-colors ${
                    trustedOnly
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {trustedOnly ? (isSi ? 'සක්‍රීය' : 'ON') : isSi ? 'අක්‍රීය' : 'OFF'}
                </button>
              </div>
            </div>

            {/* Your ID + Saved Friends */}
            <div className="glass-subtle rounded-xl border border-slate-200/60 p-3 space-y-2.5 dark:border-white/10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  {isSi ? 'සුරැකි මිතුරන්' : 'Saved Friends'}
                </span>
                <button
                  type="button"
                  onClick={handleTrustStudyRoomPeers}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all ${
                    bd.inRoom
                      ? 'accent-btn'
                      : 'glass-panel text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  <UserCheck className="h-3 w-3" />
                  <span>
                    {isSi
                      ? `කාමරයේ මිතුරන් එක් කරන්න${bd.inRoom ? ` (${bd.peers.length})` : ''}`
                      : `Add from Study Room${bd.inRoom ? ` (${bd.peers.length})` : ''}`}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  readOnly
                  value={lb.selfPubKey ? shortKeyFingerprint(lb.selfPubKey) : isSi ? 'සකසමින්…' : 'Preparing ID…'}
                  title={lb.selfPubKey || undefined}
                  aria-label={isSi ? 'ඔබේ හැඳුනුම් කේතය' : 'Your ID'}
                  className="min-w-0 flex-1 rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-[11px] text-slate-700 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-300"
                />
                <button
                  type="button"
                  disabled={!lb.selfPubKey}
                  onClick={() =>
                    lb.selfPubKey &&
                    copyToken(
                      'self_key',
                      lb.selfPubKey,
                      isSi ? 'ඔබේ හැඳුනුම් කේතය පිටපත් කළා.' : 'Copied your ID.'
                    )
                  }
                  className="glass-panel inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 disabled:opacity-45 dark:text-slate-100"
                >
                  {copiedId === 'self_key' ? (
                    <Check className="h-3 w-3 text-emerald-500" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copiedId === 'self_key' ? (isSi ? 'පිටපත් විය' : 'Copied') : isSi ? 'මගේ ID' : 'Copy ID'}</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={friendKeyDraft}
                  onChange={(e) => setFriendKeyDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTrustedKey(friendKeyDraft);
                    }
                  }}
                  placeholder={isSi ? 'මිතුරාගේ ID අලවන්න…' : "Paste a friend's ID…"}
                  className="min-w-0 flex-1 rounded-lg border border-slate-300/70 bg-white/80 px-2.5 py-1.5 font-mono text-[11px] text-slate-900 dark:border-white/15 dark:bg-slate-950/60 dark:text-slate-100"
                />
                <button
                  type="button"
                  disabled={!friendKeyDraft.trim()}
                  onClick={() => addTrustedKey(friendKeyDraft)}
                  className="accent-btn inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold disabled:opacity-45"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isSi ? 'එක් කරන්න' : 'Add'}</span>
                </button>
              </div>

              {trustedPeerKeys.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {trustedPeerKeys.map((key) => {
                    const knownName =
                      knownNameByKey.get(key) || knownNameByKey.get(shortKeyFingerprint(key));
                    return (
                      <span
                        key={key}
                        title={key}
                        className="glass-panel inline-flex items-center gap-1.5 rounded-lg px-2 py-1 font-mono text-[10px] text-slate-700 dark:text-slate-200"
                      >
                        <ShieldCheck className="h-3 w-3 text-emerald-500" />
                        {knownName && (
                          <span className="font-sans font-semibold text-slate-900 dark:text-white">
                            {knownName}
                          </span>
                        )}
                        <span className="opacity-80">{shortKeyFingerprint(key)}</span>
                        <button
                          type="button"
                          onClick={() => removeTrustedKey(key)}
                          aria-label={isSi ? 'ඉවත් කරන්න' : 'Remove friend'}
                          className="rounded p-0.5 text-slate-400 hover:text-rose-500"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* What you share */}
      <div className="glass-panel rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => updateUi({ showPrivacyPanel: !uiState.showPrivacyPanel })}
            className="flex items-center gap-2 text-left"
          >
            <Lock className={`h-4 w-4 ${sharingEnabled ? 'accent-text' : 'text-slate-400'}`} />
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                {isSi ? 'ඔබ බෙදාගන්නා දත්ත' : 'What You Share'}
              </div>
              <div className="muted-2xs">
                {sharingEnabled
                  ? isSi
                    ? 'තෝරාගත් කොටස් පමණක් පුවරුවේ පෙන්වයි.'
                    : 'Only selected stats are shown to others.'
                  : isSi
                    ? 'සියල්ල සැඟවී ඇත — ඔබේ අගයන් පෞද්ගලිකයි.'
                    : 'Everything is hidden right now.'}
              </div>
            </div>
          </button>

          <div className="flex items-center gap-1.5">
            {sharingEnabled && (
              <button
                type="button"
                onClick={() => setAllPrivacy(false)}
                className="glass-subtle rounded-lg px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:brightness-110 dark:text-rose-400"
              >
                {isSi ? 'සියල්ල සඟවන්න' : 'Hide All'}
              </button>
            )}
            <button
              type="button"
              onClick={() => updateUi({ showPrivacyPanel: !uiState.showPrivacyPanel })}
              className="glass-subtle rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
            >
              {uiState.showPrivacyPanel ? (isSi ? 'සඟවන්න' : 'Hide') : isSi ? 'තෝරන්න' : 'Choose'}
            </button>
          </div>
        </div>

        {uiState.showPrivacyPanel && (
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {privacyOptions.map((item) => {
              const on = privacy[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => togglePrivacyKey(item.key)}
                  className={`flex flex-col justify-between rounded-xl border p-2.5 text-left transition-all ${
                    on
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'glass-subtle opacity-85 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      {item.label}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        on
                          ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-500/15 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {on ? (isSi ? 'ON' : 'ON') : isSi ? 'OFF' : 'OFF'}
                    </span>
                  </div>
                  <span className="mt-1 text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                    {item.desc}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Timeframe & Sort */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="glass-subtle inline-flex rounded-xl p-1">
          {(
            [
              ['day', isSi ? 'අද' : 'Day'],
              ['week', isSi ? 'සතිය' : 'Week'],
              ['month', isSi ? 'මාසය' : 'Month'],
            ] as Array<[LeaderboardTimeframe, string]>
          ).map(([tf, label]) => (
            <button
              key={tf}
              type="button"
              onClick={() => updateUi({ timeframe: tf })}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                uiState.timeframe === tf
                  ? 'accent-btn'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {sortColumns.map((col) => {
            const Icon = col.icon;
            const active = uiState.sortBy === col.id;
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => updateUi({ sortBy: col.id })}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? 'accent-btn'
                    : 'glass-subtle text-slate-600 hover:brightness-110 dark:text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{col.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Rankings Table */}
      <div className="glass-panel overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[660px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/60 text-[11px] uppercase tracking-wider text-slate-500 dark:border-white/10 dark:text-slate-400">
                <th className="px-4 py-3 font-semibold">#</th>
                <th className="px-3 py-3 font-semibold">{isSi ? 'නම' : 'Name'}</th>
                <th className="px-3 py-3 font-semibold">{isSi ? 'කාලය' : 'Study'}</th>
                <th className="px-3 py-3 font-semibold">{isSi ? 'අභ්‍යාස' : 'Exercises'}</th>
                <th className="px-3 py-3 font-semibold">{isSi ? 'පත්‍ර' : 'Papers'}</th>
                <th className="px-3 py-3 font-semibold">XP</th>
                <th className="px-3 py-3 font-semibold">{isSi ? 'අවධානය' : 'Focus'}</th>
                <th className="px-3 py-3 font-semibold">{isSi ? 'කාමරය' : 'Room'}</th>
                <th className="px-4 py-3 font-semibold text-right">{isSi ? 'යාවත්කාලීන' : 'Updated'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/40 dark:divide-white/5">
              {sortedEntries.map((entry, idx) => {
                const bucket = entry.buckets[uiState.timeframe];
                const isTop1 = idx === 0 && getBucketSortValue(entry, uiState.timeframe, uiState.sortBy) !== null;
                const peerTrusted = entry.isSelf || isTrustedPeerKey(entry.pubKey, trustedPeerKeys);
                const hiddenCell = (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-500">
                    <EyeOff className="h-3 w-3" />
                    <span>{isSi ? 'සැඟවූ' : 'Private'}</span>
                  </span>
                );
                return (
                  <tr
                    key={entry.pubKey}
                    className={`transition-colors ${
                      entry.isSelf
                        ? 'bg-[var(--accent-soft)]/50'
                        : 'hover:bg-slate-200/20 dark:hover:bg-white/5'
                    }`}
                  >
                    <td className="px-4 py-3 font-mono font-bold tabular-nums">
                      {isTop1 ? (
                        <span className="inline-flex items-center gap-1 text-amber-500">
                          <Crown className="h-4 w-4" />1
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">{idx + 1}</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2.5">
                        {entry.avatarDataUrl ? (
                          <img
                            src={entry.avatarDataUrl}
                            alt={entry.displayName}
                            className="h-8 w-8 rounded-full object-cover ring-1 ring-white/20"
                          />
                        ) : (
                          <div className="glass-subtle flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-bold text-slate-700 dark:text-slate-200">
                            {entry.displayName.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-semibold text-slate-900 dark:text-white">
                              {entry.displayName}
                            </span>
                            {entry.isSelf && (
                              <span className="rounded bg-[var(--accent-primary)]/15 px-1.5 py-0.5 text-[10px] font-bold accent-text">
                                {isSi ? 'ඔබ' : 'YOU'}
                              </span>
                            )}
                            {!entry.isSelf && !peerTrusted && (
                              <button
                                type="button"
                                onClick={() => addTrustedKey(entry.pubKey)}
                                className="glass-subtle rounded px-1.5 py-0.5 text-[10px] font-semibold accent-text hover:brightness-110"
                              >
                                + {isSi ? 'සුරකින්න' : 'Save'}
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                            {entry.trackNote && <span className="truncate max-w-[160px]">{entry.trackNote}</span>}
                            <span className="font-mono opacity-70">
                              {shortKeyFingerprint(entry.pubKey)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold tabular-nums">
                      {bucket.studyMin === null ? hiddenCell : fmtHoursMin(bucket.studyMin)}
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold tabular-nums">
                      {bucket.exercises === null ? hiddenCell : bucket.exercises}
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold tabular-nums">
                      {bucket.papers === null ? hiddenCell : bucket.papers}
                    </td>
                    <td className="px-3 py-3 font-mono font-bold tabular-nums accent-text">
                      {bucket.xpDelta === null ? hiddenCell : bucket.xpDelta.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold tabular-nums">
                      {bucket.focusScore === null ? hiddenCell : `${bucket.focusScore}%`}
                    </td>
                    <td className="px-3 py-3 font-mono font-semibold tabular-nums">
                      {bucket.studyRoomMin === null
                        ? hiddenCell
                        : `${fmtHoursMin(bucket.studyRoomMin)} (${bucket.studyRoomMessages ?? 0})`}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {entry.isSelf ? (isSi ? 'සජීවී' : 'Live') : fmtRelativeTime(entry.issuedAt, isSi)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {sortedEntries.length <= 1 && (
          <div className="border-t border-slate-200/50 px-4 py-3 text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
            {isSi
              ? 'දැනට ඔබේ ප්‍රතිඵලය පමණක් පෙන්වයි. මිතුරන් සමඟ සැසඳීමට කණ්ඩායම් කේතයක් බෙදාගන්න හෝ නිර්යාත කළ ගොනුවක් ආයාත කරන්න.'
              : 'Showing your own stats right now. Share a room code or import an exported file to compare with others.'}
          </div>
        )}
      </div>
    </div>
  );
};

export const leaderboardToolPlugin: ToolPlugin = {
  id: 'leaderboard',
  name: 'Leaderboard',
  shortName: 'Leaderboard',
  subtitle: 'Compare study progress with friends',
  description:
    'Track and compare study time, exercises, papers, and XP with no account required.',
  category: 'social',
  icon: Trophy,
  defaultEnabled: true,
  getStatus: (ctx) => {
    const peerCount = Math.max(0, ctx.leaderboard.entries.length - 1);
    const hasRoom = Boolean(ctx.leaderboard.activeGroupRoomId);
    return {
      label:
        peerCount > 0
          ? `${peerCount + 1} ranked`
          : hasRoom
            ? 'Room active'
            : 'Ready',
      active: ctx.leaderboard.connectedPeerCount > 0 || hasRoom,
    };
  },
  render: (ctx) => <LeaderboardPanel ctx={ctx} />,
};
