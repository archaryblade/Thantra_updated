# Firestore Security Specification (Phase 0)

## 1. Data Invariants

1. **Identity & Email Verification**: All user-owned writes and private reads require an authenticated Firebase session with `request.auth.token.email_verified == true` and `request.auth.uid == userId`.
2. **PII Isolation & Zero User Enumeration**: `/users/{userId}` and its subcollections (`workspace`, `days`) never permit reads or list queries by any other user. `allow list` on `/users` is strictly disabled (`if false`).
3. **One-Time Easter Egg Lock**: `users/{userId}.easterEggSeen` can transition `false -> true`, and once `true` can NEVER revert to `false`.
4. **Master Gate on Subcollections**: `/users/{userId}/workspace/{docId}` and `/users/{userId}/days/{dateKey}` require the parent `/users/{userId}` document to exist (or be created atomically in the same batch via `getAfter`) with matching `ownerUid == request.auth.uid`.
5. **Partition & Key Integrity**:
   - `/users/{userId}/workspace/{docId}` permits only `docId in ['core', 'plan', 'syllabus']` and requires `docKind == docId`.
   - `/users/{userId}/days/{dateKey}` requires `dateKey` to match `^[0-9]{4}-[0-9]{2}-[0-9]{2}$` and `incoming().dateKey == dateKey`.
6. **Public Leaderboard Zero-PII & Opt-In Gate**: `/leaderboard_global/{userId}` enforces strict key allowlisting (`hasOnly`), forbidding `email`, `phone`, `notes`, or raw schedule data; `list`/`get` of non-owned entries requires `resource.data.optedIn == true`; numeric metrics are bounded to realistic physical limits; `ownerUid == request.auth.uid == userId`.
7. **Temporal & Ownership Immutability**: `ownerUid` and `createdAt` (`== request.time` on create) are strictly immutable on update, and `updatedAt` must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)

1. **Unauthenticated Private Read**: Anonymous read of `/users/alice/workspace/core`.
2. **Cross-User Private Read/Write**: Signed-in `bob` attempting to read or write `/users/alice` or `/users/alice/days/2026-12-07`.
3. **User Enumeration Query**: Signed-in user issuing `list` on `/users`.
4. **Unverified Email Spoof**: Signed-in user with `email_verified: false` attempting `create` on `/users/alice`.
5. **Ghost / Shadow Field Injection**: Owner writing `{ ..., isAdmin: true, verifiedPro: true }` to `/users/alice` or `/leaderboard_global/alice`.
6. **Easter Egg Flag Tamper**: Owner attempting `update` setting `easterEggSeen: false` when `existing().easterEggSeen == true`.
7. **Path ID Poisoning**: Creating `/users/alice/workspace/../../admin` or a 500-char ID or unknown partition `/users/alice/workspace/evil_partition`.
8. **Malformed Day Key**: Writing `/users/alice/days/not-a-date` or mismatched `dateKey: "2020-01-01"` under `/days/2026-12-07`.
9. **Client Clock / Timestamp Forgery**: Sending `updatedAt: 9999999999999` or modifying immutable `createdAt` during `update`.
10. **Leaderboard Identity Spoofing**: Signed-in `bob` creating `/leaderboard_global/alice` or setting `ownerUid: "alice"` inside `/leaderboard_global/bob`.
11. **Leaderboard Metric Poisoning**: Setting `weekXpDelta: 999999999`, `weekStudyMin: 99999`, or `displayName: "<2000-char-string>"` on `/leaderboard_global/bob`.
12. **Global Leaderboard Scraping of Private/Opted-Out Doc**: Querying `collection('leaderboard_global')` without `where('optedIn', '==', true)` or reading another user's doc where `optedIn == false`.
