import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlanConfig, WorklogDB } from '../types.ts';
import type { LocalStudyRoomDailyStats } from '../lib/leaderboard.ts';
import {
  publishGlobalLeaderboardEntry,
  subscribeGlobalLeaderboard,
  type GlobalLeaderboardEntry,
} from '../services/globalLeaderboardService.ts';

export interface GlobalLeaderboardController {
  entries: GlobalLeaderboardEntry[];
  loading: boolean;
  publishing: boolean;
  lastError: string | null;
  lastPublishedAt: number | null;
  publishNow: (optedInOverride?: boolean) => Promise<void>;
}

export function useGlobalLeaderboard(opts: {
  authReady: boolean;
  uid: string | null;
  emailVerified: boolean;
  fallbackDisplayName?: string;
  db: WorklogDB;
  plan: PlanConfig;
  roomStats?: LocalStudyRoomDailyStats;
}): GlobalLeaderboardController {
  const { authReady, uid, emailVerified, fallbackDisplayName, db, plan, roomStats } = opts;
  const [entries, setEntries] = useState<GlobalLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [publishing, setPublishing] = useState<boolean>(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastPublishedAt, setLastPublishedAt] = useState<number | null>(null);

  const dbRef = useRef(db);
  dbRef.current = db;
  const planRef = useRef(plan);
  planRef.current = plan;
  const roomStatsRef = useRef(roomStats);
  roomStatsRef.current = roomStats;

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeGlobalLeaderboard(
      uid,
      (next) => {
        setEntries(next);
        setLoading(false);
        setLastError(null);
      },
      (err) => {
        setLoading(false);
        setLastError(err.message);
      }
    );
    return unsub;
  }, [uid]);

  const publishNow = useCallback(
    async (optedInOverride?: boolean) => {
      if (!authReady || !uid || !emailVerified) return;
      const optedIn =
        optedInOverride !== undefined
          ? optedInOverride
          : Boolean(dbRef.current.globalLeaderboardOptIn);
      setPublishing(true);
      setLastError(null);
      try {
        await publishGlobalLeaderboardEntry({
          uid,
          db: dbRef.current,
          plan: planRef.current,
          optedIn,
          fallbackDisplayName,
          roomStats: roomStatsRef.current,
        });
        setLastPublishedAt(Date.now());
      } catch (err) {
        setLastError(err instanceof Error ? err.message : String(err));
      } finally {
        setPublishing(false);
      }
    },
    [authReady, emailVerified, fallbackDisplayName, uid]
  );

  // Sync automatically whenever user is opted-in and key progress/privacy updates (debounced 2.5s)
  const optedIn = Boolean(db.globalLeaderboardOptIn);
  const publishSig = optedIn
    ? `${db.rev}|${db.xpSpent}|${JSON.stringify(db.leaderboardPrivacy || {})}|${db.userProfile?.displayName || ''}|${db.userProfile?.targetTrackNote || ''}`
    : '';

  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !optedIn) return;
    const timer = window.setTimeout(() => {
      void publishNow(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [authReady, emailVerified, optedIn, publishNow, publishSig, uid]);

  return {
    entries,
    loading,
    publishing,
    lastError,
    lastPublishedAt,
    publishNow,
  };
}
