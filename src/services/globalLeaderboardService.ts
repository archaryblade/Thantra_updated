import {
  collection,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  query,
  limit,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import type { LeaderboardPrivacyPrefs, PlanConfig, WorklogDB } from '../types.ts';
import type { LeaderboardPeerEntry } from '../lib/controllerTypes.ts';
import {
  computeLocalLeaderboardBuckets,
  sanitizeLeaderboardPrivacy,
  type LocalStudyRoomDailyStats,
} from '../lib/leaderboard.ts';
import { clamp } from '../lib/math.ts';
import { getTodayKey } from '../lib/time.ts';
import { computeStats } from '../lib/xp.ts';
import {
  firestoreDb,
  handleFirestoreError,
  OperationType,
} from './firebase.ts';

export interface GlobalLeaderboardEntry extends LeaderboardPeerEntry {
  ownerUid: string;
  level: number;
  totalXp: number;
  streak: number;
  optedIn: boolean;
}

const LEADERBOARD_COLLECTION = 'leaderboard_global';

function clampBucket(
  b: ReturnType<typeof computeLocalLeaderboardBuckets>['week']
): ReturnType<typeof computeLocalLeaderboardBuckets>['week'] {
  return {
    studyMin: b.studyMin === null ? null : clamp(Math.round(b.studyMin), 0, 50_000),
    exercises: b.exercises === null ? null : clamp(Math.round(b.exercises), 0, 50_000),
    papers: b.papers === null ? null : clamp(Math.round(b.papers), 0, 5_000),
    xpDelta: b.xpDelta === null ? null : clamp(Math.round(b.xpDelta), 0, 2_000_000),
    focusScore: b.focusScore === null ? null : clamp(Math.round(b.focusScore), 0, 100),
    studyRoomMin: b.studyRoomMin === null ? null : clamp(Math.round(b.studyRoomMin), 0, 50_000),
    studyRoomMessages:
      b.studyRoomMessages === null ? null : clamp(Math.round(b.studyRoomMessages), 0, 50_000),
  };
}

function readTimestampMs(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (raw && typeof (raw as Timestamp).toMillis === 'function') {
    return (raw as Timestamp).toMillis();
  }
  return Date.now();
}

export function subscribeGlobalLeaderboard(
  currentUid: string | null,
  onEntries: (entries: GlobalLeaderboardEntry[]) => void,
  onError?: (err: Error) => void
): () => void {
  const colQuery = query(
    collection(firestoreDb, LEADERBOARD_COLLECTION),
    where('optedIn', '==', true),
    limit(50)
  );

  return onSnapshot(
    colQuery,
    (snapshot) => {
      const list: GlobalLeaderboardEntry[] = [];
      for (const snapDoc of snapshot.docs) {
        const d = snapDoc.data();
        if (!d || d.optedIn !== true) continue;
        const ownerUid = typeof d.ownerUid === 'string' ? d.ownerUid : snapDoc.id;
        const displayName =
          typeof d.displayName === 'string' && d.displayName.trim()
            ? d.displayName.trim().slice(0, 40)
            : 'Scholar';
        const privacy = sanitizeLeaderboardPrivacy(
          (d.privacy || {}) as Partial<LeaderboardPrivacyPrefs>
        );
        const bucketsRaw = (d.buckets || {}) as Record<string, unknown>;
        const emptyBucket = {
          studyMin: null,
          exercises: null,
          papers: null,
          xpDelta: null,
          focusScore: null,
          studyRoomMin: null,
          studyRoomMessages: null,
        };
        const parseB = (raw: unknown) => {
          if (!raw || typeof raw !== 'object') return emptyBucket;
          const r = raw as Record<string, unknown>;
          return {
            studyMin: typeof r.studyMin === 'number' ? r.studyMin : null,
            exercises: typeof r.exercises === 'number' ? r.exercises : null,
            papers: typeof r.papers === 'number' ? r.papers : null,
            xpDelta: typeof r.xpDelta === 'number' ? r.xpDelta : null,
            focusScore: typeof r.focusScore === 'number' ? r.focusScore : null,
            studyRoomMin: typeof r.studyRoomMin === 'number' ? r.studyRoomMin : null,
            studyRoomMessages:
              typeof r.studyRoomMessages === 'number' ? r.studyRoomMessages : null,
          };
        };

        list.push({
          ownerUid,
          pubKey: `global:${ownerUid}`,
          alg: 'Ed25519',
          seq: 1,
          issuedAt: readTimestampMs(d.updatedAt),
          displayName,
          trackNote: typeof d.trackNote === 'string' ? d.trackNote.slice(0, 80) : undefined,
          isSelf: Boolean(currentUid && ownerUid === currentUid),
          verifiedSignature: true,
          optedIn: true,
          level: typeof d.level === 'number' ? Math.max(1, Math.round(d.level)) : 1,
          totalXp: typeof d.totalXp === 'number' ? Math.max(0, Math.round(d.totalXp)) : 0,
          streak: typeof d.streak === 'number' ? Math.max(0, Math.round(d.streak)) : 0,
          privacy,
          buckets: {
            day: parseB(bucketsRaw.day),
            week: parseB(bucketsRaw.week),
            month: parseB(bucketsRaw.month),
          },
        });
      }
      onEntries(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, LEADERBOARD_COLLECTION);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    }
  );
}

export async function publishGlobalLeaderboardEntry(opts: {
  uid: string;
  db: WorklogDB;
  plan: PlanConfig;
  optedIn: boolean;
  fallbackDisplayName?: string;
  roomStats?: LocalStudyRoomDailyStats;
}): Promise<void> {
  const { uid, db, plan, optedIn, fallbackDisplayName, roomStats } = opts;
  const docPath = `${LEADERBOARD_COLLECTION}/${uid}`;
  const docRef = doc(firestoreDb, LEADERBOARD_COLLECTION, uid);

  const privacy = sanitizeLeaderboardPrivacy(db.leaderboardPrivacy);
  const buckets = computeLocalLeaderboardBuckets(db, plan, getTodayKey(), roomStats);
  const day = clampBucket(buckets.day);
  const week = clampBucket(buckets.week);
  const month = clampBucket(buckets.month);
  const stats = computeStats(db, plan);

  const rawName =
    db.userProfile?.displayName?.trim() ||
    fallbackDisplayName?.trim() ||
    'Scholar';
  const displayName = rawName.slice(0, 40) || 'Scholar';
  const rawTrack =
    db.userProfile?.targetTrackNote?.trim() ||
    db.academicProfile?.streamOrProgram?.trim() ||
    '';
  const trackNote = rawTrack.slice(0, 80);

  const weekStudyMin = week.studyMin === null ? 0 : clamp(Math.round(week.studyMin), 0, 10080);
  const weekExercises = week.exercises === null ? 0 : clamp(Math.round(week.exercises), 0, 5000);
  const weekPapers = week.papers === null ? 0 : clamp(Math.round(week.papers), 0, 500);
  const weekXpDelta = week.xpDelta === null ? 0 : clamp(Math.round(week.xpDelta), 0, 500000);

  let existsAlready = false;
  try {
    const existingSnap = await getDoc(docRef);
    existsAlready = existingSnap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, docPath);
  }

  const basePayload: Record<string, unknown> = {
    displayName,
    optedIn: Boolean(optedIn),
    level: clamp(Math.round(stats.level || 1), 1, 500),
    totalXp: clamp(Math.round(stats.xp || 0), 0, 5_000_000),
    streak: clamp(Math.round(stats.streak || 0), 0, 3650),
    weekStudyMin,
    weekExercises,
    weekPapers,
    weekXpDelta,
    privacy,
    buckets: { day, week, month },
    updatedAt: serverTimestamp(),
  };

  try {
    if (!existsAlready) {
      await setDoc(docRef, {
        ...basePayload,
        ownerUid: uid,
        ...(trackNote ? { trackNote } : {}),
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        ...basePayload,
        trackNote: trackNote || deleteField(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      existsAlready ? OperationType.UPDATE : OperationType.CREATE,
      docPath
    );
  }
}
