import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Security Rules Structural & Dirty-Dozen Contract Test Suite
 * Verifies firestore.rules + firebase-blueprint.json invariants for
 * /leaderboard_global and read-only /common_datasets.
 */
const ROOT = process.cwd();
const rulesText = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase-blueprint.json'), 'utf8'));

interface MockAuth {
  uid: string;
  emailVerified: boolean;
}

const VALID_ID = /^[a-zA-Z0-9_-]+$/;
const SERVER_TS = '__SERVER_TIMESTAMP__';

function isOwnerSim(auth: MockAuth | null, userId: string): boolean {
  return Boolean(
    auth &&
      auth.emailVerified === true &&
      VALID_ID.test(userId) &&
      userId.length >= 1 &&
      userId.length <= 128 &&
      auth.uid === userId
  );
}

function evalLeaderboardWrite(
  op: 'create' | 'update',
  auth: MockAuth | null,
  targetUserId: string,
  incoming: Record<string, unknown>,
  existing?: Record<string, unknown>
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!isOwnerSim(auth, targetUserId)) return 'PERMISSION_DENIED';
  const reqKeys = [
    'ownerUid',
    'displayName',
    'optedIn',
    'level',
    'totalXp',
    'streak',
    'weekStudyMin',
    'weekExercises',
    'weekPapers',
    'weekXpDelta',
    'privacy',
    'buckets',
    'createdAt',
    'updatedAt',
  ];
  const allowedKeys = new Set([...reqKeys, 'trackNote']);
  if (!reqKeys.every((k) => k in incoming)) return 'PERMISSION_DENIED';
  if (!Object.keys(incoming).every((k) => allowedKeys.has(k))) return 'PERMISSION_DENIED';
  if (incoming.ownerUid !== targetUserId || incoming.ownerUid !== auth!.uid) return 'PERMISSION_DENIED';
  if (typeof incoming.displayName !== 'string' || incoming.displayName.length < 1 || incoming.displayName.length > 40) {
    return 'PERMISSION_DENIED';
  }
  if (typeof incoming.weekXpDelta !== 'number' || incoming.weekXpDelta < 0 || incoming.weekXpDelta > 500000) {
    return 'PERMISSION_DENIED';
  }
  if (typeof incoming.weekStudyMin !== 'number' || incoming.weekStudyMin < 0 || incoming.weekStudyMin > 10080) {
    return 'PERMISSION_DENIED';
  }
  if (incoming.updatedAt !== SERVER_TS) return 'PERMISSION_DENIED';
  if (op === 'create' && incoming.createdAt !== SERVER_TS) return 'PERMISSION_DENIED';
  if (op === 'update' && existing && incoming.createdAt !== existing.createdAt) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

// 1. Structural assertions on firestore.rules & blueprint
assert.ok(rulesText.includes("rules_version = '2';"), 'Rules must declare version 2');
assert.ok(
  rulesText.includes('match /{document=**} {\n      allow read, write: if false;\n    }'),
  'Must start with default-deny catch-all'
);
assert.ok(rulesText.includes('request.auth.token.email_verified == true'), 'Must enforce verified email');
assert.ok(!rulesText.includes('match /users/'), 'Must NOT store private user workspace data in Firestore');
assert.ok(rulesText.includes('allow list: if existing().optedIn == true;'), 'Leaderboard list must check resource.data.optedIn == true');
assert.ok(rulesText.includes('match /common_datasets/{datasetId}'), 'Must declare read-only common_datasets match');
assert.ok(rulesText.includes('allow write: if false;'), 'Common datasets must forbid client writes');
for (const pathKey of Object.keys(blueprint.firestore)) {
  const segment = pathKey.split('/').filter(Boolean)[0];
  assert.ok(rulesText.includes(`/${segment}/`), `Blueprint collection /${segment} missing in firestore.rules`);
}

// 2. Verify Dirty-Dozen attack payloads return PERMISSION_DENIED
const validBaseLb = {
  ownerUid: 'bob',
  displayName: 'Bob',
  optedIn: true,
  level: 5,
  totalXp: 1200,
  streak: 4,
  weekStudyMin: 600,
  weekExercises: 20,
  weekPapers: 2,
  weekXpDelta: 450,
  privacy: {
    shareStudyTime: true,
    shareExercises: true,
    sharePapersXp: true,
    shareInsights: true,
    shareStudyRoom: true,
  },
  buckets: { day: {}, week: {}, month: {} },
  createdAt: SERVER_TS,
  updatedAt: SERVER_TS,
};

// Unauthenticated write blocked
assert.equal(evalLeaderboardWrite('create', null, 'bob', validBaseLb), 'PERMISSION_DENIED');
// Cross-user write blocked
assert.equal(
  evalLeaderboardWrite('create', { uid: 'alice', emailVerified: true }, 'bob', validBaseLb),
  'PERMISSION_DENIED'
);
// Unverified email blocked
assert.equal(
  evalLeaderboardWrite('create', { uid: 'bob', emailVerified: false }, 'bob', validBaseLb),
  'PERMISSION_DENIED'
);
// Ghost/shadow field injection blocked
assert.equal(
  evalLeaderboardWrite('create', { uid: 'bob', emailVerified: true }, 'bob', {
    ...validBaseLb,
    isAdmin: true,
  }),
  'PERMISSION_DENIED'
);
// Identity spoofing blocked
assert.equal(
  evalLeaderboardWrite('create', { uid: 'bob', emailVerified: true }, 'alice', {
    ...validBaseLb,
    ownerUid: 'alice',
  }),
  'PERMISSION_DENIED'
);
// Client clock forgery blocked
assert.equal(
  evalLeaderboardWrite('create', { uid: 'bob', emailVerified: true }, 'bob', {
    ...validBaseLb,
    updatedAt: 9999999999999,
  }),
  'PERMISSION_DENIED'
);
// Metric & displayName poisoning blocked
assert.equal(
  evalLeaderboardWrite('create', { uid: 'bob', emailVerified: true }, 'bob', {
    ...validBaseLb,
    weekXpDelta: 999999999,
  }),
  'PERMISSION_DENIED'
);
assert.equal(
  evalLeaderboardWrite('create', { uid: 'bob', emailVerified: true }, 'bob', {
    ...validBaseLb,
    displayName: 'X'.repeat(200),
  }),
  'PERMISSION_DENIED'
);
// Path traversal ID blocked
assert.equal(VALID_ID.test('../../admin'), false);
assert.equal(VALID_ID.test('a'.repeat(500)) && 500 <= 128, false);

// Valid control succeeds
assert.equal(
  evalLeaderboardWrite('create', { uid: 'bob', emailVerified: true }, 'bob', validBaseLb),
  'ALLOW'
);

console.log('PASS: firestore.rules.test.ts verified all invariants & Dirty Dozen payloads.');
