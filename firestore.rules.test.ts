import test from 'node:test';
import assert from 'node:assert/strict';

interface AuthContext {
  uid: string;
  emailVerified: boolean;
  provider: 'google.com' | 'password' | 'anonymous' | 'custom';
}

const REQUEST_TIME_MS = 1_766_470_000_000;
const REQUEST_TIMESTAMP = 'SERVER_TIME';

function isValidId(id: unknown): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_\-]+$/.test(id);
}

function isCredentialAuthenticated(auth: AuthContext | null): boolean {
  if (!auth) return false;
  return (
    typeof auth.uid === 'string' &&
    auth.uid.length >= 1 &&
    auth.uid.length <= 128 &&
    auth.emailVerified === true &&
    (auth.provider === 'google.com' || auth.provider === 'password')
  );
}

function isOwner(auth: AuthContext | null, userId: string): boolean {
  return isCredentialAuthenticated(auth) && auth!.uid === userId;
}

function isValidDisplayName(name: unknown): boolean {
  return typeof name === 'string' && name.length >= 1 && name.length <= 60 && /^[a-zA-Z0-9_ .-]+$/.test(name);
}

function isIntInRange(val: unknown, min: number, max: number): boolean {
  return typeof val === 'number' && Number.isInteger(val) && val >= min && val <= max;
}

function hasExactKeys(data: Record<string, unknown>, allowed: string[]): boolean {
  const keys = Object.keys(data);
  return allowed.every((k) => keys.includes(k)) && keys.every((k) => allowed.includes(k));
}

const PROFILE_KEYS = [
  'uid',
  'displayName',
  'cashBalanceCents',
  'fictiveCoins',
  'totalSpins',
  'totalWinsCents',
  'biggestWinCents',
  'bonusTickets',
  'freeSpinsRemaining',
  'lastHourlyClaimMs',
  'theme',
  'createdAt',
  'updatedAt',
];

const SPIN_KEYS = [
  'uid',
  'timestampMs',
  'walletMode',
  'activeLines',
  'betLevel',
  'totalBetCents',
  'totalWinCents',
  'tier',
  'isFreeSpin',
  'lineWinCount',
  'freeSpinsAwarded',
  'bonusTicketsAwarded',
  'createdAt',
];

const LEADERBOARD_KEYS = ['uid', 'displayName', 'biggestWinCents', 'totalSpins', 'updatedAt'];

function allowMemberProfileCreate(
  auth: AuthContext | null,
  userId: string,
  data: Record<string, unknown>
): boolean {
  if (!isOwner(auth, userId) || !isValidId(userId)) return false;
  if (!hasExactKeys(data, PROFILE_KEYS)) return false;
  return (
    isValidId(data.uid) &&
    data.uid === userId &&
    data.uid === auth!.uid &&
    isValidDisplayName(data.displayName) &&
    isIntInRange(data.cashBalanceCents, 0, 1_000_000_000_000) &&
    isIntInRange(data.fictiveCoins, 0, 1_000_000_000_000) &&
    isIntInRange(data.totalSpins, 0, 100_000_000) &&
    isIntInRange(data.totalWinsCents, 0, 10_000_000_000_000) &&
    isIntInRange(data.biggestWinCents, 0, 1_000_000_000_000) &&
    isIntInRange(data.bonusTickets, 0, 100_000) &&
    isIntInRange(data.freeSpinsRemaining, 0, 100_000) &&
    isIntInRange(data.lastHourlyClaimMs, 0, REQUEST_TIME_MS + 300_000) &&
    (data.theme === 'dark' || data.theme === 'light') &&
    data.createdAt === REQUEST_TIMESTAMP &&
    data.updatedAt === REQUEST_TIMESTAMP
  );
}

function allowMemberProfileUpdate(
  auth: AuthContext | null,
  userId: string,
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>
): boolean {
  if (!isOwner(auth, userId) || !isValidId(userId)) return false;
  if (!hasExactKeys(incoming, PROFILE_KEYS)) return false;
  return (
    isValidId(incoming.uid) &&
    incoming.uid === existing.uid &&
    incoming.uid === userId &&
    incoming.createdAt === existing.createdAt &&
    incoming.updatedAt === REQUEST_TIMESTAMP &&
    isValidDisplayName(incoming.displayName) &&
    isIntInRange(incoming.cashBalanceCents, 0, 1_000_000_000_000) &&
    isIntInRange(incoming.fictiveCoins, 0, 1_000_000_000_000) &&
    isIntInRange(incoming.totalSpins, existing.totalSpins as number, 100_000_000) &&
    isIntInRange(incoming.totalWinsCents, existing.totalWinsCents as number, 10_000_000_000_000) &&
    isIntInRange(incoming.biggestWinCents, existing.biggestWinCents as number, 1_000_000_000_000) &&
    isIntInRange(incoming.bonusTickets, 0, 100_000) &&
    isIntInRange(incoming.freeSpinsRemaining, 0, 100_000) &&
    isIntInRange(incoming.lastHourlyClaimMs, existing.lastHourlyClaimMs as number, REQUEST_TIME_MS + 300_000) &&
    (incoming.theme === 'dark' || incoming.theme === 'light')
  );
}

function allowSpinCreate(
  auth: AuthContext | null,
  userId: string,
  spinId: string,
  parentExists: boolean,
  data: Record<string, unknown>
): boolean {
  if (!isOwner(auth, userId) || !isValidId(userId) || !isValidId(spinId)) return false;
  if (!parentExists) return false;
  if (!hasExactKeys(data, SPIN_KEYS)) return false;
  return (
    data.uid === userId &&
    data.uid === auth!.uid &&
    isIntInRange(data.timestampMs, 0, REQUEST_TIME_MS + 300_000) &&
    (data.walletMode === 'cash' || data.walletMode === 'coins') &&
    isIntInRange(data.activeLines, 1, 100) &&
    isIntInRange(data.betLevel, 1, 25) &&
    isIntInRange(data.totalBetCents, 0, 100_000) &&
    isIntInRange(data.totalWinCents, 0, 1_000_000_000_000) &&
    ['none', 'small', 'big', 'mega', 'jackpot'].includes(String(data.tier)) &&
    typeof data.isFreeSpin === 'boolean' &&
    isIntInRange(data.lineWinCount, 0, 100) &&
    isIntInRange(data.freeSpinsAwarded, 0, 100) &&
    isIntInRange(data.bonusTicketsAwarded, 0, 10) &&
    data.createdAt === REQUEST_TIMESTAMP
  );
}

function allowLeaderboardUpdate(
  auth: AuthContext | null,
  userId: string,
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>
): boolean {
  if (!isOwner(auth, userId) || !isValidId(userId)) return false;
  if (!hasExactKeys(incoming, LEADERBOARD_KEYS)) return false;
  return (
    incoming.uid === existing.uid &&
    incoming.uid === userId &&
    isValidDisplayName(incoming.displayName) &&
    isIntInRange(incoming.biggestWinCents, existing.biggestWinCents as number, 1_000_000_000_000) &&
    isIntInRange(incoming.totalSpins, existing.totalSpins as number, 100_000_000) &&
    incoming.updatedAt === REQUEST_TIMESTAMP
  );
}

const VALID_AUTH: AuthContext = { uid: 'alice123', emailVerified: true, provider: 'google.com' };

const BASE_PROFILE: Record<string, unknown> = {
  uid: 'alice123',
  displayName: 'Alice Royal',
  cashBalanceCents: 500_000,
  fictiveCoins: 10_000,
  totalSpins: 5,
  totalWinsCents: 2_500,
  biggestWinCents: 1_000,
  bonusTickets: 2,
  freeSpinsRemaining: 0,
  lastHourlyClaimMs: REQUEST_TIME_MS - 3_600_000,
  theme: 'dark',
  createdAt: REQUEST_TIMESTAMP,
  updatedAt: REQUEST_TIMESTAMP,
};

const BASE_SPIN: Record<string, unknown> = {
  uid: 'alice123',
  timestampMs: REQUEST_TIME_MS - 1_000,
  walletMode: 'cash',
  activeLines: 100,
  betLevel: 1,
  totalBetCents: 1_000,
  totalWinCents: 2_500,
  tier: 'small',
  isFreeSpin: false,
  lineWinCount: 2,
  freeSpinsAwarded: 0,
  bonusTicketsAwarded: 0,
  createdAt: REQUEST_TIMESTAMP,
};

test('valid credential-verified member profile create & update succeed', () => {
  assert.equal(allowMemberProfileCreate(VALID_AUTH, 'alice123', BASE_PROFILE), true);
  assert.equal(
    allowMemberProfileUpdate(VALID_AUTH, 'alice123', BASE_PROFILE, {
      ...BASE_PROFILE,
      totalSpins: 6,
      totalWinsCents: 3_500,
      lastHourlyClaimMs: REQUEST_TIME_MS,
    }),
    true
  );
});

test('Dirty Dozen: unauthenticated, anonymous, unverified, and cross-user access denied', () => {
  assert.equal(allowMemberProfileCreate(null, 'alice123', BASE_PROFILE), false);
  assert.equal(
    allowMemberProfileCreate({ uid: 'alice123', emailVerified: true, provider: 'anonymous' }, 'alice123', BASE_PROFILE),
    false
  );
  assert.equal(
    allowMemberProfileCreate({ uid: 'alice123', emailVerified: false, provider: 'password' }, 'alice123', BASE_PROFILE),
    false
  );
  assert.equal(
    allowMemberProfileUpdate({ uid: 'bob456', emailVerified: true, provider: 'google.com' }, 'alice123', BASE_PROFILE, BASE_PROFILE),
    false
  );
});

test('Dirty Dozen: shadow/PII fields, ID poisoning, clock rewind, bad timestamps, and value poisoning denied', () => {
  assert.equal(allowMemberProfileCreate(VALID_AUTH, 'alice123', { ...BASE_PROFILE, isAdmin: true }), false);
  assert.equal(allowMemberProfileCreate(VALID_AUTH, 'alice123', { ...BASE_PROFILE, email: 'a@b.com' }), false);
  assert.equal(allowMemberProfileCreate(VALID_AUTH, 'a'.repeat(129), { ...BASE_PROFILE, uid: 'a'.repeat(129) }), false);
  assert.equal(
    allowMemberProfileUpdate(VALID_AUTH, 'alice123', BASE_PROFILE, { ...BASE_PROFILE, lastHourlyClaimMs: 0 }),
    false
  );
  assert.equal(
    allowMemberProfileCreate(VALID_AUTH, 'alice123', { ...BASE_PROFILE, createdAt: '2099-01-01T00:00:00Z' }),
    false
  );
  assert.equal(
    allowMemberProfileUpdate(VALID_AUTH, 'alice123', BASE_PROFILE, { ...BASE_PROFILE, cashBalanceCents: -100 }),
    false
  );
  assert.equal(
    allowMemberProfileUpdate(VALID_AUTH, 'alice123', BASE_PROFILE, { ...BASE_PROFILE, cashBalanceCents: 12.5 }),
    false
  );
  assert.equal(
    allowMemberProfileUpdate(VALID_AUTH, 'alice123', BASE_PROFILE, {
      ...BASE_PROFILE,
      cashBalanceCents: 999_999_999_999_999,
    }),
    false
  );
});

test('Dirty Dozen: orphaned spin write rejected; valid spin succeeds; leaderboard regression & scraping blocked', () => {
  assert.equal(allowSpinCreate(VALID_AUTH, 'alice123', 'sp_1', false, BASE_SPIN), false);
  assert.equal(allowSpinCreate(VALID_AUTH, 'alice123', 'sp_1', true, BASE_SPIN), true);
  assert.equal(isCredentialAuthenticated(null), false);
  assert.equal(
    allowLeaderboardUpdate(
      VALID_AUTH,
      'alice123',
      { uid: 'alice123', displayName: 'Alice', biggestWinCents: 5000, totalSpins: 10, updatedAt: REQUEST_TIMESTAMP },
      { uid: 'alice123', displayName: 'Alice', biggestWinCents: 100, totalSpins: 10, updatedAt: REQUEST_TIMESTAMP }
    ),
    false
  );
});

const POLICY_ACCEPTANCE_KEYS = [
  'uid',
  'policyVersion',
  'acceptedTerms',
  'acceptedPrivacy',
  'acceptedVirtualOnly',
  'acceptedAt',
];

function allowPolicyAcceptanceCreate(
  auth: AuthContext | null,
  userId: string,
  acceptanceId: string,
  parentExists: boolean,
  data: Record<string, unknown>
): boolean {
  if (!isOwner(auth, userId) || !isValidId(userId) || !isValidId(acceptanceId)) return false;
  if (!parentExists) return false;
  if (!hasExactKeys(data, POLICY_ACCEPTANCE_KEYS)) return false;
  return (
    data.uid === userId &&
    data.uid === auth!.uid &&
    typeof data.policyVersion === 'string' &&
    /^[a-zA-Z0-9._-]{1,32}$/.test(data.policyVersion) &&
    data.acceptedTerms === true &&
    data.acceptedPrivacy === true &&
    data.acceptedVirtualOnly === true &&
    data.acceptedAt === REQUEST_TIMESTAMP
  );
}

test('legal policy acceptances require verified owner, parent profile, all checkboxes true, and server timestamp', () => {
  const validPayload: Record<string, unknown> = {
    uid: 'alice123',
    policyVersion: '1.0.0',
    acceptedTerms: true,
    acceptedPrivacy: true,
    acceptedVirtualOnly: true,
    acceptedAt: REQUEST_TIMESTAMP,
  };
  assert.equal(allowPolicyAcceptanceCreate(VALID_AUTH, 'alice123', 'pa_1_0_0_1', true, validPayload), true);
  assert.equal(allowPolicyAcceptanceCreate(null, 'alice123', 'pa_1_0_0_1', true, validPayload), false);
  assert.equal(allowPolicyAcceptanceCreate(VALID_AUTH, 'alice123', 'pa_1_0_0_1', false, validPayload), false);
  assert.equal(
    allowPolicyAcceptanceCreate(VALID_AUTH, 'alice123', 'pa_1_0_0_1', true, {
      ...validPayload,
      acceptedVirtualOnly: false,
    }),
    false
  );
  assert.equal(
    allowPolicyAcceptanceCreate(VALID_AUTH, 'alice123', 'pa_1_0_0_1', true, {
      ...validPayload,
      email: 'alice@example.com',
    }),
    false
  );
});

