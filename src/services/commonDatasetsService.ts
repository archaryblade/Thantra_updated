import { doc, getDoc } from 'firebase/firestore';
import type { DailyGoalAspect } from '../types.ts';
import type { DailyGoalTemplate } from '../lib/dailyGoals.ts';
import { readJSON, writeJSON } from '../lib/safeStorage.ts';
import { firestoreDb } from './firebase.ts';

const COMMON_DATASET_CACHE_KEY = 'thantra_common_goal_packs_v1';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

interface CachedDatasetPayload {
  fetchedAt: number;
  items: DailyGoalTemplate[];
}

function sanitizeCommonDatasetItems(rawItems: unknown): DailyGoalTemplate[] {
  if (!Array.isArray(rawItems)) return [];
  const allowedAspects = new Set<DailyGoalAspect>([
    'education',
    'hobby',
    'fitness',
    'mindset',
    'general',
  ]);
  const out: DailyGoalTemplate[] = [];
  for (const item of rawItems.slice(0, 120)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 64) : '';
    const titleEn = typeof obj.titleEn === 'string' ? obj.titleEn.trim().slice(0, 140) : '';
    if (!id || !titleEn) continue;
    const titleSi =
      typeof obj.titleSi === 'string' && obj.titleSi.trim()
        ? obj.titleSi.trim().slice(0, 160)
        : titleEn;
    const aspect = allowedAspects.has(obj.aspect as DailyGoalAspect)
      ? (obj.aspect as DailyGoalAspect)
      : 'general';
    const keywords = Array.isArray(obj.keywords)
      ? obj.keywords
          .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
          .slice(0, 12)
      : [];
    const xpNum = typeof obj.xpReward === 'number' && Number.isFinite(obj.xpReward) ? obj.xpReward : 110;
    out.push({
      id,
      aspect,
      hobbyName: typeof obj.hobbyName === 'string' ? obj.hobbyName.trim().slice(0, 60) : undefined,
      categoryLabelEn:
        typeof obj.categoryLabelEn === 'string' && obj.categoryLabelEn.trim()
          ? obj.categoryLabelEn.trim().slice(0, 40)
          : aspect,
      categoryLabelSi:
        typeof obj.categoryLabelSi === 'string' && obj.categoryLabelSi.trim()
          ? obj.categoryLabelSi.trim().slice(0, 50)
          : aspect,
      titleEn,
      titleSi,
      keywords,
      xpReward: Math.max(40, Math.min(250, Math.round(xpNum))),
    });
  }
  return out;
}

export async function fetchCommonDailyGoalPacks(): Promise<DailyGoalTemplate[]> {
  const cached = readJSON<CachedDatasetPayload | null>(COMMON_DATASET_CACHE_KEY, null);
  if (
    cached &&
    Array.isArray(cached.items) &&
    typeof cached.fetchedAt === 'number' &&
    Date.now() - cached.fetchedAt < CACHE_TTL_MS
  ) {
    return cached.items;
  }

  try {
    const snap = await getDoc(doc(firestoreDb, 'common_datasets', 'daily_goal_packs'));
    if (!snap.exists()) {
      return cached?.items || [];
    }
    const data = snap.data();
    if (!data || data.isPublic !== true) {
      return cached?.items || [];
    }
    const items = sanitizeCommonDatasetItems(data.items);
    if (items.length > 0) {
      writeJSON(COMMON_DATASET_CACHE_KEY, {
        fetchedAt: Date.now(),
        items,
      } satisfies CachedDatasetPayload);
    }
    return items.length > 0 ? items : cached?.items || [];
  } catch {
    // Graceful offline / missing-dataset fallback to built-in curated packs
    return cached?.items || [];
  }
}
