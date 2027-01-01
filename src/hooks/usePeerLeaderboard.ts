import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getRelaySockets, joinRoom, type Room } from 'trystero';
import type { PlanConfig, WorklogDB } from '../types.ts';
import type {
  LeaderboardPeerEntry,
  PeerLeaderboardController,
  RelaySocketStatus,
} from '../lib/controllerTypes.ts';
import {
  LEADERBOARD_APP_ID,
  type LocalStudyRoomDailyStats,
  type SignedLeaderboardPacket,
  buildSignedLeaderboardPacket,
  computeLocalLeaderboardBuckets,
  deriveLeaderboardRoomId,
  hasAnyLeaderboardSharing,
  isLeaderboardPeerAuthorized,
  isLeaderboardTrustedOnly,
  isNewerLeaderboardPacket,
  mergeLeaderboardPeers,
  normalizeLeaderboardGroupCode,
  sanitizeLeaderboardPrivacy,
  verifyLeaderboardPacket,
} from '../lib/leaderboard.ts';
import {
  type LeaderboardChainBlock,
  appendPacketToChain,
  createGenesisBlock,
  ensureLeaderboardChain,
  exportLeaderboardChainJson,
  extractLatestPacketsFromChain,
  mergeLeaderboardChains,
  parseLeaderboardChainJson,
  resolveSiteScope,
  verifyLeaderboardChain,
} from '../lib/leaderboardChain.ts';
import { readJSON, writeJSON } from '../lib/safeStorage.ts';
import type { StorageBackendMode } from '../lib/storageApi.ts';
import { getTodayKey, nowMs } from '../lib/time.ts';
import { getOrCreateSigningIdentity } from '../lib/trustAndGraph.ts';
import { loadRelayUrls } from './useBodyDoubling.ts';

const LB_IDB_NAME = 'thantra_leaderboard_idb_v1';
const LB_IDB_STORE = 'cache';
const LB_IDB_KEY = 'verified_peers_v1';
const LB_IDB_CHAIN_KEY = 'site_rankings_chain_v1';
const LB_LOCAL_CHAIN_KEY = 'thantra_leaderboard_chain_v1';
const LB_BROADCAST_CHANNEL = 'thantra_leaderboard_sync_v1';
const LB_SEQ_KEY = 'learnos_lb_seq_v1';
const LB_ROOM_STATS_KEY = 'learnos_lb_room_stats_v1';

interface StoredPeerCacheEntry {
  packet: SignedLeaderboardPacket;
  roomIds?: string[];
}

interface StoredChainRecord {
  blocks: LeaderboardChainBlock[];
  roomTagsByPubKey?: Record<string, string[]>;
}

async function openLeaderboardIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return null;
  return await new Promise((resolve) => {
    try {
      const req = indexedDB.open(LB_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(LB_IDB_STORE)) {
          db.createObjectStore(LB_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readChainFromStorage(): Promise<{
  blocks: LeaderboardChainBlock[];
  roomTagsByPubKey: Record<string, string[]>;
}> {
  const siteScope = resolveSiteScope();
  const idb = await openLeaderboardIdb();
  if (idb) {
    const rec = await new Promise<StoredChainRecord | null>((resolve) => {
      try {
        const tx = idb.transaction(LB_IDB_STORE, 'readonly');
        const req = tx.objectStore(LB_IDB_STORE).get(LB_IDB_CHAIN_KEY);
        req.onsuccess = () => {
          idb.close();
          const val = req.result;
          if (val && typeof val === 'object' && Array.isArray((val as StoredChainRecord).blocks)) {
            resolve(val as StoredChainRecord);
          } else {
            resolve(null);
          }
        };
        req.onerror = () => {
          idb.close();
          resolve(null);
        };
      } catch {
        idb.close();
        resolve(null);
      }
    });
    if (rec) {
      const ensured = await ensureLeaderboardChain(rec.blocks, siteScope);
      return {
        blocks: ensured,
        roomTagsByPubKey: rec.roomTagsByPubKey && typeof rec.roomTagsByPubKey === 'object'
          ? rec.roomTagsByPubKey
          : {},
      };
    }
  }

  // Fallback to localStorage snapshot if IndexedDB unavailable or empty
  const lsRec = readJSON<StoredChainRecord | null>(LB_LOCAL_CHAIN_KEY, null);
  if (lsRec && Array.isArray(lsRec.blocks)) {
    const ensured = await ensureLeaderboardChain(lsRec.blocks, siteScope);
    return {
      blocks: ensured,
      roomTagsByPubKey: lsRec.roomTagsByPubKey && typeof lsRec.roomTagsByPubKey === 'object'
        ? lsRec.roomTagsByPubKey
        : {},
    };
  }

  return {
    blocks: [await createGenesisBlock(siteScope)],
    roomTagsByPubKey: {},
  };
}

async function writeChainToStorage(
  blocks: LeaderboardChainBlock[],
  roomTagsByPubKey: Record<string, string[]>
): Promise<void> {
  const payload: StoredChainRecord = { blocks, roomTagsByPubKey };
  writeJSON(LB_LOCAL_CHAIN_KEY, payload);

  const idb = await openLeaderboardIdb();
  if (!idb) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = idb.transaction(LB_IDB_STORE, 'readwrite');
      tx.objectStore(LB_IDB_STORE).put(payload, LB_IDB_CHAIN_KEY);
      tx.oncomplete = () => {
        idb.close();
        resolve();
      };
      tx.onerror = () => {
        idb.close();
        resolve();
      };
    } catch {
      idb.close();
      resolve();
    }
  });
}

async function readLegacyPeersFromIdb(): Promise<StoredPeerCacheEntry[]> {
  const idb = await openLeaderboardIdb();
  if (!idb) return [];
  return await new Promise((resolve) => {
    try {
      const tx = idb.transaction(LB_IDB_STORE, 'readonly');
      const req = tx.objectStore(LB_IDB_STORE).get(LB_IDB_KEY);
      req.onsuccess = () => {
        idb.close();
        const raw = req.result;
        if (!Array.isArray(raw)) {
          resolve([]);
          return;
        }
        const entries: StoredPeerCacheEntry[] = [];
        for (const item of raw) {
          if (item && typeof item === 'object' && 'packet' in item && item.packet) {
            entries.push({
              packet: item.packet as SignedLeaderboardPacket,
              roomIds: Array.isArray(item.roomIds)
                ? item.roomIds.filter((r: unknown): r is string => typeof r === 'string')
                : undefined,
            });
          } else if (item && typeof item === 'object' && 'pubKey' in item) {
            entries.push({ packet: item as SignedLeaderboardPacket });
          }
        }
        resolve(entries);
      };
      req.onerror = () => {
        idb.close();
        resolve([]);
      };
    } catch {
      idb.close();
      resolve([]);
    }
  });
}

function readNextSeq(): number {
  const prev = readJSON<number>(LB_SEQ_KEY, 0);
  const next = (Number.isInteger(prev) && prev > 0 ? prev : 0) + 1;
  writeJSON(LB_SEQ_KEY, next);
  return next;
}

function readRoomStats(): LocalStudyRoomDailyStats {
  const parsed = readJSON<LocalStudyRoomDailyStats | null>(LB_ROOM_STATS_KEY, null);
  if (parsed && parsed.byDay && typeof parsed.byDay === 'object') {
    return parsed;
  }
  return { byDay: {} };
}

function writeRoomStats(stats: LocalStudyRoomDailyStats): void {
  const keys = Object.keys(stats.byDay).sort().slice(-45);
  const pruned: Record<string, { min: number; messages: number }> = {};
  for (const k of keys) {
    pruned[k] = stats.byDay[k];
  }
  writeJSON(LB_ROOM_STATS_KEY, { byDay: pruned });
}

export interface UsePeerLeaderboardOptions {
  db: WorklogDB;
  plan: PlanConfig;
  storageMode: StorageBackendMode;
  studyRoomInRoom: boolean;
  studyRoomChatCount: number;
  displayNameFallback?: string;
}

export function usePeerLeaderboard(
  opts: UsePeerLeaderboardOptions
): PeerLeaderboardController {
  const { db, plan, storageMode, studyRoomInRoom, studyRoomChatCount, displayNameFallback } = opts;

  const [chain, setChain] = useState<LeaderboardChainBlock[]>([]);
  const [chainValid, setChainValid] = useState<boolean>(true);
  const [cachedPeers, setCachedPeers] = useState<SignedLeaderboardPacket[]>([]);
  const [selfPubKey, setSelfPubKey] = useState<string | null>(null);
  const [selfAlg, setSelfAlg] = useState<'Ed25519' | 'ECDSA-P256'>('Ed25519');
  const [activeGroupRoomId, setActiveGroupRoomId] = useState<string | null>(null);
  const [connectedPeerCount, setConnectedPeerCount] = useState(0);
  const [relayStatuses, setRelayStatuses] = useState<RelaySocketStatus[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [rejectedCount, setRejectedCount] = useState(0);
  const [roomStats, setRoomStats] = useState<LocalStudyRoomDailyStats>(() => readRoomStats());

  const roomRef = useRef<Room | null>(null);
  const bcRef = useRef<BroadcastChannel | null>(null);
  const sendPacketRef = useRef<((data: SignedLeaderboardPacket, targetPeerId?: string) => void) | null>(null);
  const sendChainRef = useRef<((data: LeaderboardChainBlock[], targetPeerId?: string) => void) | null>(null);
  const requestSyncRef = useRef<((data: { ts: number }, targetPeerId?: string) => void) | null>(null);
  const chainRef = useRef<LeaderboardChainBlock[]>([]);
  chainRef.current = chain;
  const cachedPeersRef = useRef<SignedLeaderboardPacket[]>([]);
  cachedPeersRef.current = cachedPeers;
  const peerRoomTagsRef = useRef<Record<string, string[]>>({});
  const selfPubKeyRef = useRef<string | null>(null);
  selfPubKeyRef.current = selfPubKey;
  const activeGroupRoomIdRef = useRef<string | null>(null);
  activeGroupRoomIdRef.current = activeGroupRoomId;

  const dbRef = useRef(db);
  dbRef.current = db;
  const planRef = useRef(plan);
  planRef.current = plan;
  const roomStatsRef = useRef(roomStats);
  roomStatsRef.current = roomStats;
  const prevChatCountRef = useRef(studyRoomChatCount);

  const normalizedRoomCode = normalizeLeaderboardGroupCode(db.leaderboardRoomCode);
  const trustedPeerKeys = useMemo(
    () => (Array.isArray(db.trustedPeerKeys) ? db.trustedPeerKeys : []),
    [db.trustedPeerKeys]
  );
  const trustedKeysSig = JSON.stringify(trustedPeerKeys);
  const trustedOnly = isLeaderboardTrustedOnly(db);

  const broadcastChainToTabs = useCallback((blocks: LeaderboardChainBlock[]) => {
    try {
      bcRef.current?.postMessage({ type: 'chain_update', blocks });
    } catch {
      // ignore BroadcastChannel errors
    }
  }, []);

  const persistChainState = useCallback(
    (nextChain: LeaderboardChainBlock[], nextPeers: SignedLeaderboardPacket[]) => {
      chainRef.current = nextChain;
      cachedPeersRef.current = nextPeers;
      setChain(nextChain);
      setCachedPeers(nextPeers);
      setChainValid(true);
      void writeChainToStorage(nextChain, peerRoomTagsRef.current);
      broadcastChainToTabs(nextChain);
    },
    [broadcastChainToTabs]
  );

  // Resolve local signing identity on mount
  useEffect(() => {
    let active = true;
    void getOrCreateSigningIdentity().then((id) => {
      if (!active || !id) return;
      setSelfPubKey(id.pubKeyB64);
      setSelfAlg(id.alg);
    });
    return () => {
      active = false;
    };
  }, []);

  // Derive room ID from room code (never auto-join any public room)
  useEffect(() => {
    let cancelled = false;
    if (!normalizedRoomCode) {
      setActiveGroupRoomId(null);
      return;
    }
    void deriveLeaderboardRoomId(normalizedRoomCode).then((derived) => {
      if (!cancelled) setActiveGroupRoomId(derived);
    });
    return () => {
      cancelled = true;
    };
  }, [normalizedRoomCode]);

  // Accumulate local Study Room time & message count (never shared unless toggled on)
  useEffect(() => {
    if (!studyRoomInRoom) return;
    const timer = window.setInterval(() => {
      const todayKey = getTodayKey();
      setRoomStats((prev) => {
        const cur = prev.byDay[todayKey] || { min: 0, messages: 0 };
        const next: LocalStudyRoomDailyStats = {
          byDay: {
            ...prev.byDay,
            [todayKey]: { min: cur.min + 1, messages: cur.messages },
          },
        };
        writeRoomStats(next);
        return next;
      });
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [studyRoomInRoom]);

  useEffect(() => {
    const prevCount = prevChatCountRef.current;
    prevChatCountRef.current = studyRoomChatCount;
    if (!studyRoomInRoom) return;
    const delta = studyRoomChatCount - prevCount;
    if (delta > 0 && delta <= 20) {
      const todayKey = getTodayKey();
      setRoomStats((prev) => {
        const cur = prev.byDay[todayKey] || { min: 0, messages: 0 };
        const next: LocalStudyRoomDailyStats = {
          byDay: {
            ...prev.byDay,
            [todayKey]: { min: cur.min, messages: cur.messages + delta },
          },
        };
        writeRoomStats(next);
        return next;
      });
    }
  }, [studyRoomInRoom, studyRoomChatCount]);

  // Load site-bound chain from storage (+ migrate legacy peer cache)
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const siteScope = resolveSiteScope();
      const stored = await readChainFromStorage();
      let workingChain = stored.blocks;
      peerRoomTagsRef.current = { ...peerRoomTagsRef.current, ...stored.roomTagsByPubKey };

      // One-time import of any legacy IndexedDB packets into the chain
      const legacyEntries = await readLegacyPeersFromIdb();
      for (const entry of legacyEntries) {
        const check = await verifyLeaderboardPacket(entry.packet);
        if (!check.valid || !check.packet) continue;
        if (entry.roomIds && entry.roomIds.length > 0) {
          peerRoomTagsRef.current[check.packet.pubKey] = Array.from(
            new Set([...(peerRoomTagsRef.current[check.packet.pubKey] || []), ...entry.roomIds])
          ).slice(-12);
        }
        workingChain = await appendPacketToChain(workingChain, check.packet, {
          siteScope,
          ts: check.packet.issuedAt,
        });
      }

      const verdict = await verifyLeaderboardChain(workingChain, siteScope, false);
      const curDb = dbRef.current;
      const curTrustedKeys = Array.isArray(curDb.trustedPeerKeys) ? curDb.trustedPeerKeys : [];
      const curTrustedOnly = isLeaderboardTrustedOnly(curDb);
      const curRoomId = activeGroupRoomIdRef.current;

      const latestPackets = extractLatestPacketsFromChain(workingChain);
      const authorizedPackets = latestPackets.filter((pkt) =>
        isLeaderboardPeerAuthorized({
          pubKey: pkt.pubKey,
          selfPubKey: selfPubKeyRef.current,
          trustedPeerKeys: curTrustedKeys,
          leaderboardTrustedOnly: curTrustedOnly,
          activeRoomId: curRoomId,
          packetRoomIds: peerRoomTagsRef.current[pkt.pubKey],
        })
      );

      if (!cancelled) {
        chainRef.current = workingChain;
        setChain(workingChain);
        setChainValid(verdict.valid);
        setCachedPeers(authorizedPackets);
        void writeChainToStorage(workingChain, peerRoomTagsRef.current);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeGroupRoomId, storageMode, trustedKeysSig, trustedOnly]);

  const acceptIncomingPacket = useCallback(
    async (
      raw: unknown,
      acceptOpts?: { fromPrivateRoomId?: string | null; fromSameSiteTab?: boolean }
    ): Promise<{ ok: boolean; error?: string }> => {
      const check = await verifyLeaderboardPacket(raw);
      if (!check.valid || !check.packet) {
        setRejectedCount((c) => c + 1);
        return { ok: false, error: check.reason || 'Invalid signature or metrics.' };
      }
      const pkt = check.packet;

      const curDb = dbRef.current;
      const curTrustedKeys = Array.isArray(curDb.trustedPeerKeys) ? curDb.trustedPeerKeys : [];
      const curTrustedOnly = isLeaderboardTrustedOnly(curDb);
      const curActiveRoomId = activeGroupRoomIdRef.current;
      const fromActivePrivateRoom = Boolean(
        acceptOpts?.fromPrivateRoomId &&
          curActiveRoomId &&
          acceptOpts.fromPrivateRoomId === curActiveRoomId
      );

      const authorized =
        Boolean(acceptOpts?.fromSameSiteTab) ||
        isLeaderboardPeerAuthorized({
          pubKey: pkt.pubKey,
          selfPubKey: selfPubKeyRef.current,
          trustedPeerKeys: curTrustedKeys,
          leaderboardTrustedOnly: curTrustedOnly,
          activeRoomId: curActiveRoomId,
          packetRoomIds: peerRoomTagsRef.current[pkt.pubKey],
          fromActivePrivateRoom,
        });

      if (!authorized) {
        setRejectedCount((c) => c + 1);
        return {
          ok: false,
          error: 'Entry is not in your saved friends or active room.',
        };
      }

      const existing = cachedPeersRef.current.find((p) => p.pubKey === pkt.pubKey);
      if (!isNewerLeaderboardPacket(pkt, existing)) {
        return { ok: false, error: 'Entry is older than saved rankings.' };
      }

      if (fromActivePrivateRoom && curActiveRoomId) {
        peerRoomTagsRef.current[pkt.pubKey] = Array.from(
          new Set([...(peerRoomTagsRef.current[pkt.pubKey] || []), curActiveRoomId])
        ).slice(-12);
      }

      const nextChain = await appendPacketToChain(chainRef.current, pkt, {
        siteScope: resolveSiteScope(),
        ts: pkt.issuedAt,
      });
      const nextList = mergeLeaderboardPeers(cachedPeersRef.current, [pkt]);
      setLastSyncedAt(nowMs());
      persistChainState(nextChain, nextList);
      return { ok: true };
    },
    [persistChainState]
  );

  const acceptIncomingChain = useCallback(
    async (
      rawBlocks: unknown,
      acceptOpts?: { fromPrivateRoomId?: string | null; fromSameSiteTab?: boolean }
    ): Promise<{ ok: boolean; added: number; error?: string }> => {
      const curDb = dbRef.current;
      const curTrustedKeys = Array.isArray(curDb.trustedPeerKeys) ? curDb.trustedPeerKeys : [];
      const curTrustedOnly = isLeaderboardTrustedOnly(curDb);
      const curActiveRoomId = activeGroupRoomIdRef.current;
      const fromActivePrivateRoom = Boolean(
        acceptOpts?.fromPrivateRoomId &&
          curActiveRoomId &&
          acceptOpts.fromPrivateRoomId === curActiveRoomId
      );

      const merged = await mergeLeaderboardChains(chainRef.current, rawBlocks, {
        expectedSiteScope: resolveSiteScope(),
        authorizePacket: (pkt) => {
          if (acceptOpts?.fromSameSiteTab) return true;
          return isLeaderboardPeerAuthorized({
            pubKey: pkt.pubKey,
            selfPubKey: selfPubKeyRef.current,
            trustedPeerKeys: curTrustedKeys,
            leaderboardTrustedOnly: curTrustedOnly,
            activeRoomId: curActiveRoomId,
            packetRoomIds: peerRoomTagsRef.current[pkt.pubKey],
            fromActivePrivateRoom,
          });
        },
      });

      if (merged.reason && merged.added === 0) {
        setRejectedCount((c) => c + Math.max(1, merged.rejected));
        return { ok: false, added: 0, error: merged.reason };
      }

      if (merged.rejected > 0) {
        setRejectedCount((c) => c + merged.rejected);
      }

      if (merged.added > 0) {
        const latestAll = extractLatestPacketsFromChain(merged.chain);
        if (fromActivePrivateRoom && curActiveRoomId) {
          for (const pkt of latestAll) {
            peerRoomTagsRef.current[pkt.pubKey] = Array.from(
              new Set([...(peerRoomTagsRef.current[pkt.pubKey] || []), curActiveRoomId])
            ).slice(-12);
          }
        }
        const authorizedPeers = latestAll.filter((pkt) =>
          Boolean(acceptOpts?.fromSameSiteTab) ||
          isLeaderboardPeerAuthorized({
            pubKey: pkt.pubKey,
            selfPubKey: selfPubKeyRef.current,
            trustedPeerKeys: curTrustedKeys,
            leaderboardTrustedOnly: curTrustedOnly,
            activeRoomId: curActiveRoomId,
            packetRoomIds: peerRoomTagsRef.current[pkt.pubKey],
            fromActivePrivateRoom,
          })
        );
        setLastSyncedAt(nowMs());
        persistChainState(merged.chain, authorizedPeers);
      }
      return { ok: true, added: merged.added };
    },
    [persistChainState]
  );

  // Sync automatically across all open tabs on this exact site with zero external traffic
  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    const bc = new BroadcastChannel(LB_BROADCAST_CHANNEL);
    bcRef.current = bc;
    bc.onmessage = (ev: MessageEvent) => {
      const msg = ev.data as { type?: string; blocks?: unknown } | null;
      if (msg?.type === 'chain_update' && Array.isArray(msg.blocks)) {
        void acceptIncomingChain(msg.blocks, { fromSameSiteTab: true });
      } else if (msg?.type === 'chain_request' && chainRef.current.length > 0) {
        try {
          bc.postMessage({ type: 'chain_update', blocks: chainRef.current });
        } catch {
          // ignore
        }
      }
    };
    try {
      bc.postMessage({ type: 'chain_request' });
    } catch {
      // ignore
    }
    return () => {
      bcRef.current = null;
      try {
        bc.close();
      } catch {
        // ignore
      }
    };
  }, [acceptIncomingChain]);

  const signAndPublishIfOptedIn = useCallback(
    async (targetPeerId?: string, opts?: { localOnly?: boolean }) => {
      const curActiveRoomId = activeGroupRoomIdRef.current;
      const curRoomCode = normalizeLeaderboardGroupCode(dbRef.current.leaderboardRoomCode);
      const privacy = sanitizeLeaderboardPrivacy(dbRef.current.leaderboardPrivacy);
      if (!hasAnyLeaderboardSharing(privacy)) return;

      const pkt = await buildSignedLeaderboardPacket({
        db: dbRef.current,
        plan: planRef.current,
        seq: readNextSeq(),
        fallbackDisplayName: displayNameFallback,
        roomStats: roomStatsRef.current,
      });
      if (!pkt) return;

      if (curActiveRoomId) {
        peerRoomTagsRef.current[pkt.pubKey] = Array.from(
          new Set([...(peerRoomTagsRef.current[pkt.pubKey] || []), curActiveRoomId])
        ).slice(-12);
      }

      const nextChain = await appendPacketToChain(chainRef.current, pkt, {
        siteScope: resolveSiteScope(),
        ts: pkt.issuedAt,
      });
      const mergedPeers = mergeLeaderboardPeers(cachedPeersRef.current, [pkt]);
      persistChainState(nextChain, mergedPeers);

      if (opts?.localOnly || !curActiveRoomId || !curRoomCode) return;

      if (sendPacketRef.current) {
        try {
          sendPacketRef.current(pkt, targetPeerId);
        } catch {
          // ignore transient RTC send errors
        }
      }
      if (sendChainRef.current && nextChain.length > 0 && nextChain.length <= 200) {
        try {
          sendChainRef.current(nextChain, targetPeerId);
        } catch {
          // ignore transient RTC send errors
        }
      }
    },
    [displayNameFallback, persistChainState]
  );

  // Join shared room only when a Room Code is set
  useEffect(() => {
    if (!activeGroupRoomId) {
      setConnectedPeerCount(0);
      setRelayStatuses([]);
      return;
    }
    if (typeof window === 'undefined' || typeof RTCPeerConnection === 'undefined') return;
    let disposed = false;
    let room: Room | null = null;
    try {
      room = joinRoom(
        {
          appId: LEADERBOARD_APP_ID,
          relayConfig: {
            urls: loadRelayUrls(),
            redundancy: 2,
            warnOnRelayFailure: false,
          },
        },
        activeGroupRoomId
      );
    } catch {
      return;
    }
    roomRef.current = room;

    const packetAction = room.makeAction<SignedLeaderboardPacket>('lbPkt');
    const chainAction = room.makeAction<LeaderboardChainBlock[]>('lbChain');
    const syncReqAction = room.makeAction<{ ts: number }>('lbReq');

    sendPacketRef.current = (data, targetPeerId) => {
      void packetAction.send(data, targetPeerId ? { target: targetPeerId } : undefined).catch(() => {});
    };
    sendChainRef.current = (data, targetPeerId) => {
      void chainAction.send(data, targetPeerId ? { target: targetPeerId } : undefined).catch(() => {});
    };
    requestSyncRef.current = (data, targetPeerId) => {
      void syncReqAction.send(data, targetPeerId ? { target: targetPeerId } : undefined).catch(() => {});
    };

    const unsubPacket = packetAction.onMessage((data) => {
      if (disposed) return;
      void acceptIncomingPacket(data, { fromPrivateRoomId: activeGroupRoomId });
    });

    const unsubChain = chainAction.onMessage((blocks) => {
      if (disposed) return;
      void acceptIncomingChain(blocks, { fromPrivateRoomId: activeGroupRoomId });
    });

    const unsubSyncReq = syncReqAction.onMessage((_data, ctx) => {
      if (disposed) return;
      const peerId = ctx.peerId;
      const curDb = dbRef.current;
      const curTrustedKeys = Array.isArray(curDb.trustedPeerKeys) ? curDb.trustedPeerKeys : [];
      const curTrustedOnly = isLeaderboardTrustedOnly(curDb);
      for (const pkt of cachedPeersRef.current.slice(0, 40)) {
        const okToRelay = isLeaderboardPeerAuthorized({
          pubKey: pkt.pubKey,
          selfPubKey: selfPubKeyRef.current,
          trustedPeerKeys: curTrustedKeys,
          leaderboardTrustedOnly: curTrustedOnly,
          activeRoomId: activeGroupRoomId,
          packetRoomIds: peerRoomTagsRef.current[pkt.pubKey],
        });
        if (!okToRelay) continue;
        try {
          void packetAction.send(pkt, { target: peerId }).catch(() => {});
        } catch {
          // ignore
        }
      }
      if (chainRef.current.length > 0 && chainRef.current.length <= 200) {
        try {
          void chainAction.send(chainRef.current, { target: peerId }).catch(() => {});
        } catch {
          // ignore
        }
      }
      void signAndPublishIfOptedIn(peerId);
    });

    const unsubJoin = room.onPeerJoin((ctx) => {
      if (disposed) return;
      const peerId = ctx.peerId;
      setConnectedPeerCount(Object.keys(room?.getPeers() || {}).length);
      try {
        void syncReqAction.send({ ts: nowMs() }, { target: peerId }).catch(() => {});
      } catch {
        // ignore
      }
      void signAndPublishIfOptedIn(peerId);
    });

    const unsubLeave = room.onPeerLeave(() => {
      if (disposed) return;
      setConnectedPeerCount(Object.keys(room?.getPeers() || {}).length);
    });

    const relayTimer = window.setInterval(() => {
      if (disposed) return;
      try {
        const sockets = getRelaySockets();
        const statuses: RelaySocketStatus[] = Object.entries(sockets).map(([url, ws]) => {
          const rs = (ws as WebSocket | undefined)?.readyState ?? 3;
          const label =
            rs === 0 ? 'connecting' : rs === 1 ? 'open' : rs === 2 ? 'closing' : 'closed';
          return { url, readyState: rs, label };
        });
        setRelayStatuses(statuses);
        setConnectedPeerCount(Object.keys(room?.getPeers() || {}).length);
      } catch {
        // ignore
      }
    }, 3000);

    return () => {
      disposed = true;
      window.clearInterval(relayTimer);
      unsubPacket();
      unsubChain();
      unsubSyncReq();
      unsubJoin();
      unsubLeave();
      sendPacketRef.current = null;
      sendChainRef.current = null;
      requestSyncRef.current = null;
      roomRef.current = null;
      setConnectedPeerCount(0);
      setRelayStatuses([]);
      try {
        void room?.leave();
      } catch {
        // ignore
      }
    };
  }, [acceptIncomingChain, acceptIncomingPacket, activeGroupRoomId, signAndPublishIfOptedIn]);

  // Update local record whenever sharing switches change
  const privacyKey = JSON.stringify(sanitizeLeaderboardPrivacy(db.leaderboardPrivacy));
  useEffect(() => {
    const privacy = sanitizeLeaderboardPrivacy(dbRef.current.leaderboardPrivacy);
    if (!hasAnyLeaderboardSharing(privacy)) return;
    void signAndPublishIfOptedIn(undefined, { localOnly: !activeGroupRoomId });
  }, [activeGroupRoomId, privacyKey, signAndPublishIfOptedIn]);

  const syncNow = useCallback(async () => {
    setSyncing(true);
    setLastError(null);
    try {
      await signAndPublishIfOptedIn(undefined, { localOnly: !activeGroupRoomIdRef.current });
      try {
        bcRef.current?.postMessage({ type: 'chain_request' });
      } catch {
        // ignore
      }
      if (activeGroupRoomIdRef.current && requestSyncRef.current) {
        try {
          requestSyncRef.current({ ts: nowMs() });
        } catch {
          // ignore
        }
      }
      setLastSyncedAt(nowMs());
    } finally {
      setSyncing(false);
    }
  }, [signAndPublishIfOptedIn]);

  const importPeerPacketJson = useCallback(
    async (raw: unknown): Promise<{ ok: boolean; error?: string }> => {
      const parsedChain = parseLeaderboardChainJson(raw);
      if (parsedChain) {
        const res = await acceptIncomingChain(parsedChain.blocks, { fromSameSiteTab: false });
        if (!res.ok) return { ok: false, error: res.error || 'Could not import rankings file.' };
        return res.added > 0
          ? { ok: true }
          : { ok: false, error: 'No newer authorized entries found in file.' };
      }

      if (Array.isArray(raw)) {
        let accepted = 0;
        let lastErr: string | undefined;
        for (const item of raw.slice(0, 100)) {
          const r = await acceptIncomingPacket(item);
          if (r.ok) accepted++;
          else lastErr = r.error;
        }
        return accepted > 0
          ? { ok: true }
          : { ok: false, error: lastErr || 'No valid authorized entries found in file.' };
      }
      return await acceptIncomingPacket(raw);
    },
    [acceptIncomingChain, acceptIncomingPacket]
  );

  const exportMyPacketJson = useCallback(async (): Promise<string | null> => {
    const pkt = await buildSignedLeaderboardPacket({
      db: dbRef.current,
      plan: planRef.current,
      seq: readNextSeq(),
      fallbackDisplayName: displayNameFallback,
      roomStats: roomStatsRef.current,
    });
    if (!pkt) return null;
    const nextChain = await appendPacketToChain(chainRef.current, pkt, {
      siteScope: resolveSiteScope(),
      ts: pkt.issuedAt,
    });
    persistChainState(nextChain, mergeLeaderboardPeers(cachedPeersRef.current, [pkt]));
    return exportLeaderboardChainJson(nextChain);
  }, [displayNameFallback, persistChainState]);

  const exportChainJson = useCallback(async (): Promise<string | null> => {
    if (chainRef.current.length === 0) {
      const genesis = await createGenesisBlock(resolveSiteScope());
      return exportLeaderboardChainJson([genesis]);
    }
    return exportLeaderboardChainJson(chainRef.current);
  }, []);

  const clearCachedPeers = useCallback(async () => {
    const freshGenesis = await createGenesisBlock(resolveSiteScope());
    peerRoomTagsRef.current = {};
    persistChainState([freshGenesis], []);
  }, [persistChainState]);

  const entries: LeaderboardPeerEntry[] = useMemo(() => {
    const privacy = sanitizeLeaderboardPrivacy(db.leaderboardPrivacy);
    const localBuckets = computeLocalLeaderboardBuckets(db, plan, getTodayKey(), roomStats);
    const localName =
      (db.userProfile?.displayName || displayNameFallback || 'Scholar').trim().slice(0, 40) ||
      'Scholar';
    const localEntry: LeaderboardPeerEntry = {
      pubKey: selfPubKey || 'local-self',
      alg: selfAlg,
      seq: 0,
      issuedAt: nowMs(),
      displayName: localName,
      avatarDataUrl: db.userProfile?.avatarDataUrl,
      trackNote: db.userProfile?.targetTrackNote || db.academicProfile?.streamOrProgram,
      isSelf: true,
      verifiedSignature: Boolean(selfPubKey),
      privacy,
      buckets: localBuckets,
    };

    const peerRows: LeaderboardPeerEntry[] = cachedPeers
      .filter((p) => {
        if (selfPubKey && p.pubKey === selfPubKey) return false;
        return isLeaderboardPeerAuthorized({
          pubKey: p.pubKey,
          selfPubKey,
          trustedPeerKeys,
          leaderboardTrustedOnly: trustedOnly,
          activeRoomId: activeGroupRoomId,
          packetRoomIds: peerRoomTagsRef.current[p.pubKey],
        });
      })
      .map((p) => ({
        pubKey: p.pubKey,
        alg: p.alg,
        seq: p.seq,
        issuedAt: p.issuedAt,
        displayName: p.displayName,
        avatarDataUrl: p.avatarDataUrl,
        trackNote: p.trackNote,
        isSelf: false,
        verifiedSignature: true,
        privacy: p.privacy,
        buckets: p.buckets,
      }));

    return [localEntry, ...peerRows];
  }, [
    activeGroupRoomId,
    cachedPeers,
    db,
    displayNameFallback,
    plan,
    roomStats,
    selfAlg,
    selfPubKey,
    trustedOnly,
    trustedPeerKeys,
  ]);

  return {
    entries,
    selfPubKey,
    activeGroupRoomId,
    connectedPeerCount,
    relayStatuses,
    syncing,
    lastSyncedAt,
    lastError,
    rejectedCount,
    chainLength: chain.length,
    chainValid,
    syncNow,
    importPeerPacketJson,
    exportMyPacketJson,
    exportChainJson,
    clearCachedPeers,
  };
}
