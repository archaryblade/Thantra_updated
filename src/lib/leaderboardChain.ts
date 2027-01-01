import type { SignedLeaderboardPacket } from './leaderboard.ts';
import { isNewerLeaderboardPacket, verifyLeaderboardPacket } from './leaderboard.ts';
import { nowMs as clockNowMs } from './time.ts';

export const LEADERBOARD_CHAIN_FORMAT = 'thantra-nous-rankings-v1';
export const GENESIS_PREV_HASH = '0'.repeat(64);
export const MAX_CHAIN_BLOCKS = 600;

export type LeaderboardChainPayload =
  | { kind: 'genesis'; format: typeof LEADERBOARD_CHAIN_FORMAT }
  | { kind: 'entry'; packet: SignedLeaderboardPacket };

export interface LeaderboardChainBlock {
  index: number;
  prevHash: string;
  ts: number;
  siteScope: string;
  payload: LeaderboardChainPayload;
  hash: string;
}

export interface LeaderboardChainVerifyResult {
  valid: boolean;
  length: number;
  headHash: string | null;
  brokenAtIndex: number | null;
  reason?: string;
}

export interface LeaderboardChainMergeResult {
  chain: LeaderboardChainBlock[];
  added: number;
  rejected: number;
  reason?: string;
}

export function resolveSiteScope(override?: string | null): string {
  const cleanOverride = typeof override === 'string' ? override.trim().toLowerCase() : '';
  if (cleanOverride) return cleanOverride.slice(0, 128);
  try {
    if (typeof window !== 'undefined' && window.location?.origin) {
      const origin = String(window.location.origin).trim().toLowerCase();
      if (origin && origin !== 'null') return origin.slice(0, 128);
    }
  } catch {
    // ignore
  }
  return 'thantra-nous-local';
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function fallbackDigestHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  let h3 = 0x9e3779b9;
  let h4 = 0x85ebca6b;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + (i & 255)), 0x85ebca6b);
    h3 = Math.imul(h3 ^ (ch * 31 + i), 0xc2b2ae35);
    h4 = Math.imul(h4 ^ ((ch << 5) ^ i), 0x27d4eb2f);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0') +
    (h3 >>> 0).toString(16).padStart(8, '0') +
    (h4 >>> 0).toString(16).padStart(8, '0')
  ).repeat(2);
}

export async function hashBlockContent(
  block: Omit<LeaderboardChainBlock, 'hash'>
): Promise<string> {
  const canonical = canonicalBlockPayload(block);
  try {
    const subtle = globalThis.crypto?.subtle;
    if (subtle) {
      const digest = await subtle.digest('SHA-256', new TextEncoder().encode(canonical));
      return bytesToHex(new Uint8Array(digest));
    }
  } catch {
    // fallback below
  }
  return fallbackDigestHex(canonical);
}

export function canonicalBlockPayload(
  block: Omit<LeaderboardChainBlock, 'hash'>
): string {
  return JSON.stringify([
    block.index,
    block.prevHash,
    block.ts,
    block.siteScope,
    block.payload.kind === 'genesis'
      ? ['genesis', block.payload.format]
      : ['entry', block.payload.packet],
  ]);
}

export async function createGenesisBlock(
  siteScope?: string | null,
  ts = 1700000000000
): Promise<LeaderboardChainBlock> {
  const scope = resolveSiteScope(siteScope);
  const unsigned: Omit<LeaderboardChainBlock, 'hash'> = {
    index: 0,
    prevHash: GENESIS_PREV_HASH,
    ts: Math.round(ts),
    siteScope: scope,
    payload: { kind: 'genesis', format: LEADERBOARD_CHAIN_FORMAT },
  };
  return {
    ...unsigned,
    hash: await hashBlockContent(unsigned),
  };
}

export async function ensureLeaderboardChain(
  raw: unknown,
  siteScope?: string | null
): Promise<LeaderboardChainBlock[]> {
  const scope = resolveSiteScope(siteScope);
  if (Array.isArray(raw) && raw.length > 0) {
    const verdict = await verifyLeaderboardChain(raw as LeaderboardChainBlock[], scope);
    if (verdict.valid) {
      return raw as LeaderboardChainBlock[];
    }
  }
  return [await createGenesisBlock(scope)];
}

export async function appendPacketToChain(
  chain: readonly LeaderboardChainBlock[],
  packet: SignedLeaderboardPacket,
  opts?: { siteScope?: string | null; ts?: number }
): Promise<LeaderboardChainBlock[]> {
  const scope = resolveSiteScope(opts?.siteScope ?? chain[0]?.siteScope);
  const base =
    chain.length > 0 ? [...chain] : [await createGenesisBlock(scope)];

  // Skip append if an equal or newer snapshot for this key is already present
  const latestMap = extractLatestPacketsMap(base);
  const existing = latestMap.get(packet.pubKey);
  if (existing && !isNewerLeaderboardPacket(packet, existing)) {
    return base;
  }

  const prev = base[base.length - 1];
  const unsigned: Omit<LeaderboardChainBlock, 'hash'> = {
    index: prev.index + 1,
    prevHash: prev.hash,
    ts: Math.max(prev.ts, Math.round(opts?.ts ?? clockNowMs())),
    siteScope: scope,
    payload: { kind: 'entry', packet },
  };
  const nextBlock: LeaderboardChainBlock = {
    ...unsigned,
    hash: await hashBlockContent(unsigned),
  };

  const next = [...base, nextBlock];
  if (next.length > MAX_CHAIN_BLOCKS) {
    return compactChainKeepLatest(next, scope);
  }
  return next;
}

function isValidBlockShape(raw: unknown): raw is LeaderboardChainBlock {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const b = raw as Partial<LeaderboardChainBlock>;
  if (typeof b.index !== 'number' || !Number.isInteger(b.index) || b.index < 0) return false;
  if (typeof b.prevHash !== 'string' || b.prevHash.length < 32 || b.prevHash.length > 128) {
    return false;
  }
  if (typeof b.hash !== 'string' || b.hash.length < 32 || b.hash.length > 128) {
    return false;
  }
  if (typeof b.ts !== 'number' || !Number.isFinite(b.ts) || b.ts < 0) return false;
  if (typeof b.siteScope !== 'string' || !b.siteScope.trim() || b.siteScope.length > 128) {
    return false;
  }
  if (!b.payload || typeof b.payload !== 'object') return false;
  if (b.payload.kind === 'genesis') {
    return b.payload.format === LEADERBOARD_CHAIN_FORMAT;
  }
  if (b.payload.kind === 'entry') {
    return Boolean(b.payload.packet && typeof b.payload.packet === 'object');
  }
  return false;
}

export async function verifyLeaderboardChain(
  chain: unknown,
  expectedSiteScope?: string | null,
  verifySignatures = false
): Promise<LeaderboardChainVerifyResult> {
  if (!Array.isArray(chain) || chain.length === 0) {
    return {
      valid: false,
      length: 0,
      headHash: null,
      brokenAtIndex: 0,
      reason: 'Empty chain.',
    };
  }
  const expectedScope = expectedSiteScope ? resolveSiteScope(expectedSiteScope) : null;

  for (let i = 0; i < chain.length; i++) {
    const rawBlock = chain[i];
    if (!isValidBlockShape(rawBlock)) {
      return {
        valid: false,
        length: chain.length,
        headHash: null,
        brokenAtIndex: i,
        reason: `Malformed block at index ${i}.`,
      };
    }

    if (expectedScope && rawBlock.siteScope !== expectedScope) {
      return {
        valid: false,
        length: chain.length,
        headHash: null,
        brokenAtIndex: i,
        reason: 'Chain belongs to a different site.',
      };
    }

    if (i === 0) {
      if (
        rawBlock.index !== 0 ||
        rawBlock.prevHash !== GENESIS_PREV_HASH ||
        rawBlock.payload.kind !== 'genesis'
      ) {
        return {
          valid: false,
          length: chain.length,
          headHash: null,
          brokenAtIndex: 0,
          reason: 'Invalid genesis block.',
        };
      }
    } else {
      const prev = chain[i - 1] as LeaderboardChainBlock;
      if (rawBlock.index !== prev.index + 1) {
        return {
          valid: false,
          length: chain.length,
          headHash: null,
          brokenAtIndex: i,
          reason: `Index mismatch at ${i}.`,
        };
      }
      if (rawBlock.prevHash !== prev.hash) {
        return {
          valid: false,
          length: chain.length,
          headHash: null,
          brokenAtIndex: i,
          reason: `Previous hash mismatch at ${i}.`,
        };
      }
      if (rawBlock.payload.kind !== 'entry') {
        return {
          valid: false,
          length: chain.length,
          headHash: null,
          brokenAtIndex: i,
          reason: `Unexpected genesis block at ${i}.`,
        };
      }
    }

    const { hash, ...unsigned } = rawBlock;
    const expectedHash = await hashBlockContent(unsigned);
    if (hash !== expectedHash) {
      return {
        valid: false,
        length: chain.length,
        headHash: null,
        brokenAtIndex: i,
        reason: `Hash mismatch at index ${i}.`,
      };
    }

    if (verifySignatures && rawBlock.payload.kind === 'entry') {
      const pktCheck = await verifyLeaderboardPacket(rawBlock.payload.packet);
      if (!pktCheck.valid) {
        return {
          valid: false,
          length: chain.length,
          headHash: null,
          brokenAtIndex: i,
          reason: pktCheck.reason || `Invalid packet signature at ${i}.`,
        };
      }
    }
  }

  const head = chain[chain.length - 1] as LeaderboardChainBlock;
  return {
    valid: true,
    length: chain.length,
    headHash: head.hash,
    brokenAtIndex: null,
  };
}

function extractLatestPacketsMap(
  chain: readonly LeaderboardChainBlock[]
): Map<string, SignedLeaderboardPacket> {
  const byKey = new Map<string, SignedLeaderboardPacket>();
  for (const block of chain) {
    if (block.payload.kind !== 'entry') continue;
    const pkt = block.payload.packet;
    if (!pkt?.pubKey) continue;
    const prev = byKey.get(pkt.pubKey);
    if (isNewerLeaderboardPacket(pkt, prev)) {
      byKey.set(pkt.pubKey, pkt);
    }
  }
  return byKey;
}

export function extractLatestPacketsFromChain(
  chain: readonly LeaderboardChainBlock[]
): SignedLeaderboardPacket[] {
  return Array.from(extractLatestPacketsMap(chain).values()).sort(
    (a, b) => b.issuedAt - a.issuedAt
  );
}

async function compactChainKeepLatest(
  chain: readonly LeaderboardChainBlock[],
  siteScope: string
): Promise<LeaderboardChainBlock[]> {
  const genesis = await createGenesisBlock(siteScope, chain[0]?.ts);
  const latest = extractLatestPacketsFromChain(chain).slice(0, MAX_CHAIN_BLOCKS - 2);
  let rebuilt: LeaderboardChainBlock[] = [genesis];
  for (const pkt of latest.sort((a, b) => a.issuedAt - b.issuedAt)) {
    const prev = rebuilt[rebuilt.length - 1];
    const unsigned: Omit<LeaderboardChainBlock, 'hash'> = {
      index: prev.index + 1,
      prevHash: prev.hash,
      ts: Math.max(prev.ts, Math.round(pkt.issuedAt)),
      siteScope,
      payload: { kind: 'entry', packet: pkt },
    };
    rebuilt = [
      ...rebuilt,
      {
        ...unsigned,
        hash: await hashBlockContent(unsigned),
      },
    ];
  }
  return rebuilt;
}

export async function mergeLeaderboardChains(
  localChainRaw: readonly LeaderboardChainBlock[],
  incomingChainRaw: unknown,
  opts?: {
    expectedSiteScope?: string | null;
    authorizePacket?: (pkt: SignedLeaderboardPacket) => boolean;
  }
): Promise<LeaderboardChainMergeResult> {
  const scope = resolveSiteScope(opts?.expectedSiteScope ?? localChainRaw[0]?.siteScope);
  const localValid = await verifyLeaderboardChain(localChainRaw, scope, false);
  let nextChain: LeaderboardChainBlock[] = localValid.valid
    ? [...localChainRaw]
    : [await createGenesisBlock(scope)];

  const incomingVerdict = await verifyLeaderboardChain(incomingChainRaw, scope, true);
  if (!incomingVerdict.valid) {
    return {
      chain: nextChain,
      added: 0,
      rejected: Array.isArray(incomingChainRaw) ? Math.max(1, incomingChainRaw.length - 1) : 1,
      reason: incomingVerdict.reason || 'Invalid incoming records.',
    };
  }

  const incomingPackets = extractLatestPacketsFromChain(
    incomingChainRaw as LeaderboardChainBlock[]
  );
  let added = 0;
  let rejected = 0;
  const localLatest = extractLatestPacketsMap(nextChain);

  for (const pkt of incomingPackets.sort((a, b) => a.issuedAt - b.issuedAt)) {
    if (opts?.authorizePacket && !opts.authorizePacket(pkt)) {
      rejected++;
      continue;
    }
    const existing = localLatest.get(pkt.pubKey);
    if (!isNewerLeaderboardPacket(pkt, existing)) {
      continue;
    }
    nextChain = await appendPacketToChain(nextChain, pkt, { siteScope: scope, ts: pkt.issuedAt });
    localLatest.set(pkt.pubKey, pkt);
    added++;
  }

  return { chain: nextChain, added, rejected };
}

export function exportLeaderboardChainJson(
  chain: readonly LeaderboardChainBlock[]
): string {
  return JSON.stringify(
    {
      format: LEADERBOARD_CHAIN_FORMAT,
      siteScope: chain[0]?.siteScope || resolveSiteScope(),
      blocks: chain,
    },
    null,
    2
  );
}

export function parseLeaderboardChainJson(
  raw: unknown
): { blocks: LeaderboardChainBlock[] } | null {
  if (!raw || typeof raw !== 'object') return null;
  if (Array.isArray(raw)) {
    return raw.length > 0 && isValidBlockShape(raw[0])
      ? { blocks: raw as LeaderboardChainBlock[] }
      : null;
  }
  const obj = raw as { format?: unknown; blocks?: unknown };
  if (obj.format === LEADERBOARD_CHAIN_FORMAT && Array.isArray(obj.blocks)) {
    return { blocks: obj.blocks as LeaderboardChainBlock[] };
  }
  return null;
}
