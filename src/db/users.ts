import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  legalPolicies,
  memberProfiles,
  policyAcceptances,
  spinRecords,
  users,
} from './schema.ts';

const DB_ERROR_MESSAGE = 'Database query failed. Please try again later.';

export interface MemberProfileInput {
  displayName?: string;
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

export interface SpinRecordInput {
  id: string;
  timestampMs: number;
  walletMode: 'cash' | 'coins';
  activeLines: number;
  betLevel: number;
  totalBetCents: number;
  totalWinCents: number;
  tier: 'none' | 'small' | 'big' | 'mega' | 'jackpot';
  isFreeSpin: boolean;
  lineWinCount: number;
  freeSpinsAwarded: number;
  bonusTicketsAwarded: number;
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  const safeDisplayName = sanitizeName(displayName);
  try {
    const [user] = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: safeDisplayName,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();

    await db
      .insert(memberProfiles)
      .values({ userId: user.id })
      .onConflictDoNothing({ target: memberProfiles.userId });

    return user;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error(DB_ERROR_MESSAGE, { cause: error });
  }
}

export async function getMemberProfileByUid(uid: string) {
  try {
    const [row] = await db
      .select({
        uid: users.uid,
        displayName: users.displayName,
        cashBalanceCents: memberProfiles.cashBalanceCents,
        fictiveCoins: memberProfiles.fictiveCoins,
        totalSpins: memberProfiles.totalSpins,
        totalWinsCents: memberProfiles.totalWinsCents,
        biggestWinCents: memberProfiles.biggestWinCents,
        bonusTickets: memberProfiles.bonusTickets,
        freeSpinsRemaining: memberProfiles.freeSpinsRemaining,
        lastHourlyClaimMs: memberProfiles.lastHourlyClaimMs,
        theme: memberProfiles.theme,
        updatedAt: memberProfiles.updatedAt,
      })
      .from(memberProfiles)
      .innerJoin(users, eq(memberProfiles.userId, users.id))
      .where(eq(users.uid, uid));
    return row ?? null;
  } catch (error) {
    console.error('Database profile fetch failed:', error);
    throw new Error(DB_ERROR_MESSAGE, { cause: error });
  }
}

export async function updateMemberProfileByUid(
  uid: string,
  email: string,
  input: MemberProfileInput
) {
  const user = await getOrCreateUser(uid, email, input.displayName);
  try {
    const safeDisplayName = input.displayName ? sanitizeName(input.displayName) : user.displayName;
    if (safeDisplayName !== user.displayName) {
      await db
        .update(users)
        .set({ displayName: safeDisplayName, updatedAt: new Date() })
        .where(eq(users.id, user.id));
    }

    const [existing] = await db
      .select()
      .from(memberProfiles)
      .where(eq(memberProfiles.userId, user.id));

    const nextTotalSpins = Math.max(existing?.totalSpins ?? 0, input.totalSpins);
    const nextTotalWins = Math.max(existing?.totalWinsCents ?? 0, input.totalWinsCents);
    const nextBiggestWin = Math.max(existing?.biggestWinCents ?? 0, input.biggestWinCents);
    const nextLastClaim = Math.max(existing?.lastHourlyClaimMs ?? 0, input.lastHourlyClaimMs);

    const [updated] = await db
      .insert(memberProfiles)
      .values({
        userId: user.id,
        cashBalanceCents: input.cashBalanceCents,
        fictiveCoins: input.fictiveCoins,
        totalSpins: nextTotalSpins,
        totalWinsCents: nextTotalWins,
        biggestWinCents: nextBiggestWin,
        bonusTickets: input.bonusTickets,
        freeSpinsRemaining: input.freeSpinsRemaining,
        lastHourlyClaimMs: nextLastClaim,
        theme: input.theme,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: memberProfiles.userId,
        set: {
          cashBalanceCents: input.cashBalanceCents,
          fictiveCoins: input.fictiveCoins,
          totalSpins: nextTotalSpins,
          totalWinsCents: nextTotalWins,
          biggestWinCents: nextBiggestWin,
          bonusTickets: input.bonusTickets,
          freeSpinsRemaining: input.freeSpinsRemaining,
          lastHourlyClaimMs: nextLastClaim,
          theme: input.theme,
          updatedAt: new Date(),
        },
      })
      .returning();

    return {
      uid: user.uid,
      displayName: safeDisplayName,
      cashBalanceCents: updated.cashBalanceCents,
      fictiveCoins: updated.fictiveCoins,
      totalSpins: updated.totalSpins,
      totalWinsCents: updated.totalWinsCents,
      biggestWinCents: updated.biggestWinCents,
      bonusTickets: updated.bonusTickets,
      freeSpinsRemaining: updated.freeSpinsRemaining,
      lastHourlyClaimMs: updated.lastHourlyClaimMs,
      theme: updated.theme,
      updatedAt: updated.updatedAt,
    };
  } catch (error) {
    console.error('Database profile update failed:', error);
    throw new Error(DB_ERROR_MESSAGE, { cause: error });
  }
}

export async function getSpinRecordsForUid(uid: string) {
  try {
    return await db
      .select({
        id: spinRecords.id,
        timestampMs: spinRecords.timestampMs,
        walletMode: spinRecords.walletMode,
        activeLines: spinRecords.activeLines,
        betLevel: spinRecords.betLevel,
        totalBetCents: spinRecords.totalBetCents,
        totalWinCents: spinRecords.totalWinCents,
        tier: spinRecords.tier,
        isFreeSpin: spinRecords.isFreeSpin,
        lineWinCount: spinRecords.lineWinCount,
        freeSpinsAwarded: spinRecords.freeSpinsAwarded,
        bonusTicketsAwarded: spinRecords.bonusTicketsAwarded,
      })
      .from(spinRecords)
      .innerJoin(users, eq(spinRecords.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(spinRecords.timestampMs))
      .limit(40);
  } catch (error) {
    console.error('Database spin history fetch failed:', error);
    throw new Error(DB_ERROR_MESSAGE, { cause: error });
  }
}

export async function insertSpinRecordForUid(uid: string, email: string, record: SpinRecordInput) {
  const user = await getOrCreateUser(uid, email);
  try {
    const [inserted] = await db
      .insert(spinRecords)
      .values({
        id: record.id,
        userId: user.id,
        timestampMs: record.timestampMs,
        walletMode: record.walletMode,
        activeLines: record.activeLines,
        betLevel: record.betLevel,
        totalBetCents: record.totalBetCents,
        totalWinCents: record.totalWinCents,
        tier: record.tier,
        isFreeSpin: record.isFreeSpin,
        lineWinCount: record.lineWinCount,
        freeSpinsAwarded: record.freeSpinsAwarded,
        bonusTicketsAwarded: record.bonusTicketsAwarded,
      })
      .onConflictDoNothing({ target: spinRecords.id })
      .returning();
    return inserted ?? null;
  } catch (error) {
    console.error('Database spin record insert failed:', error);
    throw new Error(DB_ERROR_MESSAGE, { cause: error });
  }
}

export async function getPublishedLegalPolicies() {
  try {
    return await db
      .select({
        id: legalPolicies.id,
        slug: legalPolicies.slug,
        title: legalPolicies.title,
        version: legalPolicies.version,
        effectiveDate: legalPolicies.effectiveDate,
        summary: legalPolicies.summary,
        sections: legalPolicies.sections,
        status: legalPolicies.status,
      })
      .from(legalPolicies)
      .where(eq(legalPolicies.status, 'published'))
      .limit(10);
  } catch (error) {
    console.error('Database legal policy fetch failed:', error);
    throw new Error(DB_ERROR_MESSAGE, { cause: error });
  }
}

export async function getPolicyAcceptancesForUid(uid: string) {
  try {
    return await db
      .select({
        id: policyAcceptances.id,
        policyVersion: policyAcceptances.policyVersion,
        acceptedTerms: policyAcceptances.acceptedTerms,
        acceptedPrivacy: policyAcceptances.acceptedPrivacy,
        acceptedVirtualOnly: policyAcceptances.acceptedVirtualOnly,
        acceptedAt: policyAcceptances.acceptedAt,
      })
      .from(policyAcceptances)
      .innerJoin(users, eq(policyAcceptances.userId, users.id))
      .where(and(eq(users.uid, uid), eq(policyAcceptances.acceptedTerms, true)))
      .orderBy(desc(policyAcceptances.acceptedAt))
      .limit(10);
  } catch (error) {
    console.error('Database policy acceptance fetch failed:', error);
    throw new Error(DB_ERROR_MESSAGE, { cause: error });
  }
}

export async function insertPolicyAcceptanceForUid(
  uid: string,
  email: string,
  id: string,
  policyVersion: string
) {
  const user = await getOrCreateUser(uid, email);
  try {
    const [inserted] = await db
      .insert(policyAcceptances)
      .values({
        id,
        userId: user.id,
        policyVersion,
        acceptedTerms: true,
        acceptedPrivacy: true,
        acceptedVirtualOnly: true,
      })
      .onConflictDoNothing({ target: policyAcceptances.id })
      .returning();
    return inserted ?? null;
  } catch (error) {
    console.error('Database policy acceptance insert failed:', error);
    throw new Error(DB_ERROR_MESSAGE, { cause: error });
  }
}

function sanitizeName(raw: string | undefined): string {
  const cleaned = (raw || 'Royal Player')
    .replace(/[^\w .-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return cleaned.length > 0 ? cleaned : 'Royal Player';
}
