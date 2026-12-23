import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './config';
import {
  createJackpotEnvelope,
  INITIAL_BONUS_TICKETS,
  INITIAL_CASH_CENTS,
  INITIAL_FICTIVE_COINS,
  INITIAL_JACKPOT_TIERS,
  sanitizeJackpotTiers,
  verifyJackpotEnvelope,
  type JackpotTiers,
  type SpinHistoryRecord,
} from '../game/engine';
import {
  DEFAULT_LEGAL_POLICIES,
  sanitizePolicyDoc,
  type LegalPolicyDoc,
  type PolicyAcceptanceRecord,
} from '../game/legal';

export interface MemberProfileState {
  uid: string;
  displayName: string;
  cashBalanceCents: number;
  fictiveCoins: number;
  totalSpins: number;
  totalWinsCents: number;
  biggestWinCents: number;
  bonusTickets: number;
  freeSpinsRemaining: number;
  lastHourlyClaimMs: number;
  theme: 'dark' | 'light';
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  biggestWinCents: number;
  totalSpins: number;
}

const GUEST_STORAGE_KEY = 'royal777_guest_state_v1';
const JACKPOT_STORAGE_KEY = 'royal777_jackpot_v1';
const JACKPOT_TIERS_STORAGE_KEY = 'royal777_jackpot_tiers_v1';
const SPIN_HISTORY_STORAGE_KEY = 'royal777_spin_history_v1';

const MAX_BALANCE_CENTS = 1_000_000_000_000;
const MAX_WINS_CENTS = 10_000_000_000_000;
const MAX_SPINS = 100_000_000;
const MAX_TICKETS = 100_000;

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function isCredentialUserReady(expectedUid?: string): boolean {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  if (expectedUid && user.uid !== expectedUid) return false;
  return true;
}

export function sanitizeDisplayName(raw: string | null | undefined): string {
  const cleaned = (raw || 'Royal Player')
    .replace(/[^\w .-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return cleaned.length > 0 ? cleaned : 'Royal Player';
}

export function createDefaultGuestState(): MemberProfileState {
  return {
    uid: 'guest',
    displayName: 'Guest Player',
    cashBalanceCents: INITIAL_CASH_CENTS,
    fictiveCoins: INITIAL_FICTIVE_COINS,
    totalSpins: 0,
    totalWinsCents: 0,
    biggestWinCents: 0,
    bonusTickets: INITIAL_BONUS_TICKETS,
    freeSpinsRemaining: 0,
    lastHourlyClaimMs: 0,
    theme: 'dark',
  };
}

export function loadGuestState(): MemberProfileState {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return createDefaultGuestState();
    const parsed = JSON.parse(raw) as Partial<MemberProfileState>;
    return {
      ...createDefaultGuestState(),
      ...parsed,
      uid: 'guest',
      displayName: sanitizeDisplayName(parsed.displayName || 'Guest Player'),
      cashBalanceCents: Number.isFinite(parsed.cashBalanceCents) ? Math.max(0, Math.round(parsed.cashBalanceCents!)) : INITIAL_CASH_CENTS,
      fictiveCoins: Number.isFinite(parsed.fictiveCoins) ? Math.max(0, Math.round(parsed.fictiveCoins!)) : INITIAL_FICTIVE_COINS,
      totalSpins: Number.isFinite(parsed.totalSpins) ? Math.max(0, Math.round(parsed.totalSpins!)) : 0,
      totalWinsCents: Number.isFinite(parsed.totalWinsCents) ? Math.max(0, Math.round(parsed.totalWinsCents!)) : 0,
      biggestWinCents: Number.isFinite(parsed.biggestWinCents) ? Math.max(0, Math.round(parsed.biggestWinCents!)) : 0,
      bonusTickets: Number.isFinite(parsed.bonusTickets) ? Math.max(0, Math.round(parsed.bonusTickets!)) : INITIAL_BONUS_TICKETS,
      freeSpinsRemaining: Number.isFinite(parsed.freeSpinsRemaining) ? Math.max(0, Math.round(parsed.freeSpinsRemaining!)) : 0,
      lastHourlyClaimMs: Number.isFinite(parsed.lastHourlyClaimMs) ? Math.max(0, Math.round(parsed.lastHourlyClaimMs!)) : 0,
      theme: parsed.theme === 'light' ? 'light' : 'dark',
    };
  } catch {
    return createDefaultGuestState();
  }
}

export function saveGuestState(state: MemberProfileState) {
  try {
    localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors in private browsing
  }
}

export function loadLocalJackpotTiers(): JackpotTiers {
  try {
    const raw = localStorage.getItem(JACKPOT_TIERS_STORAGE_KEY);
    if (!raw) return { ...INITIAL_JACKPOT_TIERS };
    const parsed = JSON.parse(raw);
    const verified = verifyJackpotEnvelope(parsed);
    if (verified) return verified;
    // Tampered, legacy unsigned, or corrupted state -> reset cleanly to seed floor
    const seed = { ...INITIAL_JACKPOT_TIERS };
    saveLocalJackpotTiers(seed);
    return seed;
  } catch {
    return { ...INITIAL_JACKPOT_TIERS };
  }
}

export function saveLocalJackpotTiers(tiers: JackpotTiers) {
  try {
    const clean = sanitizeJackpotTiers(tiers);
    const envelope = createJackpotEnvelope(clean, Date.now());
    localStorage.setItem(JACKPOT_TIERS_STORAGE_KEY, JSON.stringify(envelope));
    // Remove legacy split key so Grand jackpot can never desync
    localStorage.removeItem(JACKPOT_STORAGE_KEY);
  } catch {
    // ignore quota errors in private browsing
  }
}

export function loadLocalSpinHistory(): SpinHistoryRecord[] {
  try {
    const raw = localStorage.getItem(SPIN_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SpinHistoryRecord[];
    return Array.isArray(parsed) ? parsed.slice(0, 60) : [];
  } catch {
    return [];
  }
}

export function saveLocalSpinHistory(records: SpinHistoryRecord[]) {
  try {
    localStorage.setItem(SPIN_HISTORY_STORAGE_KEY, JSON.stringify(records.slice(0, 60)));
  } catch {
    // ignore
  }
}

export async function loadOrCreateMemberProfile(
  uid: string,
  displayNameRaw: string | null | undefined,
  seedFromGuest?: MemberProfileState
): Promise<MemberProfileState> {
  const path = `memberProfiles/${uid}`;
  const ref = doc(db, 'memberProfiles', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid,
        displayName: sanitizeDisplayName(typeof data.displayName === 'string' ? data.displayName : displayNameRaw),
        cashBalanceCents: Math.max(0, Math.round(Number(data.cashBalanceCents) || INITIAL_CASH_CENTS)),
        fictiveCoins: Math.max(0, Math.round(Number(data.fictiveCoins) || INITIAL_FICTIVE_COINS)),
        totalSpins: Math.max(0, Math.round(Number(data.totalSpins) || 0)),
        totalWinsCents: Math.max(0, Math.round(Number(data.totalWinsCents) || 0)),
        biggestWinCents: Math.max(0, Math.round(Number(data.biggestWinCents) || 0)),
        bonusTickets: Math.max(0, Math.round(Number(data.bonusTickets) || INITIAL_BONUS_TICKETS)),
        freeSpinsRemaining: Math.max(0, Math.round(Number(data.freeSpinsRemaining) || 0)),
        lastHourlyClaimMs: Math.max(0, Math.round(Number(data.lastHourlyClaimMs) || 0)),
        theme: data.theme === 'light' ? 'light' : 'dark',
      };
    }

    const base = seedFromGuest ?? createDefaultGuestState();
    const initial: MemberProfileState = {
      uid,
      displayName: sanitizeDisplayName(displayNameRaw),
      cashBalanceCents: clampInt(base.cashBalanceCents, 0, MAX_BALANCE_CENTS),
      fictiveCoins: clampInt(base.fictiveCoins, 0, MAX_BALANCE_CENTS),
      totalSpins: clampInt(base.totalSpins, 0, MAX_SPINS),
      totalWinsCents: clampInt(base.totalWinsCents, 0, MAX_WINS_CENTS),
      biggestWinCents: clampInt(base.biggestWinCents, 0, MAX_BALANCE_CENTS),
      bonusTickets: clampInt(base.bonusTickets, 0, MAX_TICKETS),
      freeSpinsRemaining: clampInt(base.freeSpinsRemaining, 0, MAX_TICKETS),
      lastHourlyClaimMs: clampInt(base.lastHourlyClaimMs, 0, Date.now()),
      theme: base.theme === 'light' ? 'light' : 'dark',
    };

    await setDoc(ref, {
      ...initial,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return initial;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMemberProfile(profile: MemberProfileState): Promise<void> {
  if (!isCredentialUserReady(profile.uid)) return;
  const path = `memberProfiles/${profile.uid}`;
  const ref = doc(db, 'memberProfiles', profile.uid);
  try {
    await updateDoc(ref, {
      displayName: sanitizeDisplayName(profile.displayName),
      cashBalanceCents: clampInt(profile.cashBalanceCents, 0, MAX_BALANCE_CENTS),
      fictiveCoins: clampInt(profile.fictiveCoins, 0, MAX_BALANCE_CENTS),
      totalSpins: clampInt(profile.totalSpins, 0, MAX_SPINS),
      totalWinsCents: clampInt(profile.totalWinsCents, 0, MAX_WINS_CENTS),
      biggestWinCents: clampInt(profile.biggestWinCents, 0, MAX_BALANCE_CENTS),
      bonusTickets: clampInt(profile.bonusTickets, 0, MAX_TICKETS),
      freeSpinsRemaining: clampInt(profile.freeSpinsRemaining, 0, MAX_TICKETS),
      lastHourlyClaimMs: clampInt(profile.lastHourlyClaimMs, 0, Date.now()),
      theme: profile.theme === 'light' ? 'light' : 'dark',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function upsertLeaderboardEntry(profile: MemberProfileState): Promise<void> {
  if (!isCredentialUserReady(profile.uid)) return;
  const path = `leaderboard/${profile.uid}`;
  const ref = doc(db, 'leaderboard', profile.uid);
  try {
    await setDoc(ref, {
      uid: profile.uid,
      displayName: sanitizeDisplayName(profile.displayName),
      biggestWinCents: clampInt(profile.biggestWinCents, 0, MAX_BALANCE_CENTS),
      totalSpins: clampInt(profile.totalSpins, 0, MAX_SPINS),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  if (!isCredentialUserReady()) return [];
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, path),
      where('biggestWinCents', '>=', 0),
      orderBy('biggestWinCents', 'desc'),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        displayName: sanitizeDisplayName(typeof data.displayName === 'string' ? data.displayName : 'Player'),
        biggestWinCents: Math.max(0, Math.round(Number(data.biggestWinCents) || 0)),
        totalSpins: Math.max(0, Math.round(Number(data.totalSpins) || 0)),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveMemberSpinRecord(uid: string, record: SpinHistoryRecord): Promise<void> {
  if (!isCredentialUserReady(uid)) return;
  const path = `memberProfiles/${uid}/spins/${record.id}`;
  const ref = doc(db, 'memberProfiles', uid, 'spins', record.id);
  try {
    await setDoc(ref, {
      uid,
      timestampMs: clampInt(record.timestampMs, 0, Date.now()),
      walletMode: record.walletMode === 'coins' ? 'coins' : 'cash',
      activeLines: clampInt(record.activeLines, 1, 100),
      betLevel: clampInt(record.betLevel, 1, 25),
      totalBetCents: clampInt(record.totalBetCents, 0, 100_000),
      totalWinCents: clampInt(record.totalWinCents, 0, MAX_BALANCE_CENTS),
      tier:
        record.tier === 'jackpot' ||
        record.tier === 'mega' ||
        record.tier === 'big' ||
        record.tier === 'small'
          ? record.tier
          : 'none',
      isFreeSpin: Boolean(record.isFreeSpin),
      lineWinCount: clampInt(record.lineWinCount, 0, 100),
      freeSpinsAwarded: clampInt(record.freeSpinsAwarded, 0, 100),
      bonusTicketsAwarded: clampInt(record.bonusTicketsAwarded, 0, 10),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadMemberSpinHistory(uid: string): Promise<SpinHistoryRecord[]> {
  if (!isCredentialUserReady(uid)) return [];
  const path = `memberProfiles/${uid}/spins`;
  try {
    const q = query(
      collection(db, 'memberProfiles', uid, 'spins'),
      orderBy('timestampMs', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        timestampMs: Math.round(Number(data.timestampMs) || Date.now()),
        walletMode: data.walletMode === 'coins' ? 'coins' : 'cash',
        activeLines: Math.round(Number(data.activeLines) || 100),
        betLevel: Math.round(Number(data.betLevel) || 1),
        totalBetCents: Math.round(Number(data.totalBetCents) || 0),
        totalWinCents: Math.round(Number(data.totalWinCents) || 0),
        tier:
          data.tier === 'jackpot' || data.tier === 'mega' || data.tier === 'big' || data.tier === 'small'
            ? data.tier
            : 'none',
        isFreeSpin: Boolean(data.isFreeSpin),
        lineWinCount: Math.round(Number(data.lineWinCount) || 0),
        freeSpinsAwarded: Math.round(Number(data.freeSpinsAwarded) || 0),
        bonusTicketsAwarded: Math.round(Number(data.bonusTicketsAwarded) || 0),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

const LEGAL_ACCEPTANCE_STORAGE_KEY = 'royal777_legal_acceptance_v1';

export function loadLocalPolicyAcceptance(): PolicyAcceptanceRecord | null {
  try {
    const raw = localStorage.getItem(LEGAL_ACCEPTANCE_STORAGE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<PolicyAcceptanceRecord>;
    if (
      typeof p.policyVersion !== 'string' ||
      p.acceptedTerms !== true ||
      p.acceptedPrivacy !== true ||
      p.acceptedVirtualOnly !== true
    ) {
      return null;
    }
    return {
      id: typeof p.id === 'string' ? p.id : 'local',
      policyVersion: p.policyVersion,
      acceptedTerms: true,
      acceptedPrivacy: true,
      acceptedVirtualOnly: true,
      acceptedAtMs: Number.isFinite(p.acceptedAtMs) ? Math.round(p.acceptedAtMs!) : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveLocalPolicyAcceptance(record: PolicyAcceptanceRecord) {
  try {
    localStorage.setItem(LEGAL_ACCEPTANCE_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // ignore quota errors
  }
}

/** Reads published legal policies from Firestore, seamlessly keeping defaults if none are published yet */
export async function fetchLegalPolicies(): Promise<LegalPolicyDoc[]> {
  try {
    const q = query(
      collection(db, 'legalPolicies'),
      where('status', '==', 'published'),
      limit(10)
    );
    const snap = await getDocs(q);
    if (snap.empty) return [...DEFAULT_LEGAL_POLICIES];

    const bySlug = new Map<string, LegalPolicyDoc>();
    for (const def of DEFAULT_LEGAL_POLICIES) {
      bySlug.set(def.slug, def);
    }
    for (const d of snap.docs) {
      const parsed = sanitizePolicyDoc(d.id, d.data() as Record<string, unknown>);
      if (parsed) bySlug.set(parsed.slug, parsed);
    }
    return ['terms', 'privacy', 'responsible_play']
      .map((slug) => bySlug.get(slug))
      .filter((docItem): docItem is LegalPolicyDoc => Boolean(docItem));
  } catch {
    return [...DEFAULT_LEGAL_POLICIES];
  }
}

export async function loadMemberPolicyAcceptances(uid: string): Promise<PolicyAcceptanceRecord[]> {
  if (!isCredentialUserReady(uid)) return [];
  const path = `memberProfiles/${uid}/policyAcceptances`;
  try {
    const q = query(
      collection(db, 'memberProfiles', uid, 'policyAcceptances'),
      orderBy('acceptedAt', 'desc'),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.acceptedAt as { toMillis?: () => number } | undefined;
      return {
        id: d.id,
        policyVersion: typeof data.policyVersion === 'string' ? data.policyVersion : '1.0.0',
        acceptedTerms: data.acceptedTerms === true,
        acceptedPrivacy: data.acceptedPrivacy === true,
        acceptedVirtualOnly: data.acceptedVirtualOnly === true,
        acceptedAtMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordMemberPolicyAcceptance(
  uid: string,
  policyVersion: string
): Promise<PolicyAcceptanceRecord | null> {
  if (!isCredentialUserReady(uid)) return null;
  const safeVersion = policyVersion.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 32) || '1.0.0';
  const id = `pa_${safeVersion.replace(/\./g, '_')}_${Date.now()}`;
  const path = `memberProfiles/${uid}/policyAcceptances/${id}`;
  const ref = doc(db, 'memberProfiles', uid, 'policyAcceptances', id);
  try {
    await setDoc(ref, {
      uid,
      policyVersion: safeVersion,
      acceptedTerms: true,
      acceptedPrivacy: true,
      acceptedVirtualOnly: true,
      acceptedAt: serverTimestamp(),
    });
    return {
      id,
      policyVersion: safeVersion,
      acceptedTerms: true,
      acceptedPrivacy: true,
      acceptedVirtualOnly: true,
      acceptedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
