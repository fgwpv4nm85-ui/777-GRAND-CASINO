import test from 'node:test';
import assert from 'node:assert/strict';
import { PAYLINES, REEL_COUNT, ROW_COUNT, TOTAL_PAYLINES } from './paylines';
import {
  INITIAL_JACKPOT_CENTS,
  HOURLY_REFILL_INTERVAL_MS,
  calculateLineBetCents,
  calculateTotalBetCents,
  classifyWinTier,
  evaluateSpin,
  formatCurrencyCents,
  getHourlyRefillStatus,
  generateVaultBoard,
  type ReelGrid,
} from './engine';
import type { SymbolId } from './symbols';

function makeGrid(fill: SymbolId): ReelGrid {
  return Array.from({ length: REEL_COUNT }, () => Array.from({ length: ROW_COUNT }, () => fill));
}

test('generates exactly 100 unique valid 5x4 paylines', () => {
  assert.equal(PAYLINES.length, TOTAL_PAYLINES);
  assert.equal(PAYLINES.length, 100);
  const unique = new Set(PAYLINES.map((line) => line.join('-')));
  assert.equal(unique.size, 100);
  for (const line of PAYLINES) {
    assert.equal(line.length, REEL_COUNT);
    for (const row of line) {
      assert.ok(row >= 0 && row < ROW_COUNT);
    }
  }
});

test('bet level multiplies exactly by $0.10 per active line with zero float drift', () => {
  assert.equal(calculateLineBetCents(1), 10);
  assert.equal(calculateLineBetCents(3), 30);
  assert.equal(calculateTotalBetCents(100, 1), 1000);
  assert.equal(formatCurrencyCents(calculateTotalBetCents(100, 1)), '$10.00');
  assert.equal(calculateTotalBetCents(100, 2), 2000);
  assert.equal(formatCurrencyCents(calculateTotalBetCents(100, 2)), '$20.00');
  assert.equal(calculateTotalBetCents(25, 3), 750);
  assert.equal(formatCurrencyCents(calculateTotalBetCents(25, 3)), '$7.50');
  assert.equal(formatCurrencyCents(INITIAL_JACKPOT_CENTS, false), '$555,555,555');
});

test('5x 777777777 on an active payline triggers the $555,555,555 Grand Jackpot', () => {
  const grid = makeGrid('SPADE');
  // Payline 1 is row 1 across all 5 reels
  for (let r = 0; r < REEL_COUNT; r++) {
    grid[r][1] = 'SEVEN_JACKPOT';
  }
  const result = evaluateSpin(grid, 10, 1, INITIAL_JACKPOT_CENTS);
  assert.equal(result.jackpotHit, true);
  assert.equal(result.tier, 'jackpot');
  assert.ok(result.totalWinCents >= INITIAL_JACKPOT_CENTS);
  assert.ok(result.lineWins.some((lw) => lw.isJackpot && lw.symbolId === 'SEVEN_JACKPOT'));
});

test('WILD substitutes seamlessly for standard symbols left-to-right', () => {
  const grid = makeGrid('SPADE');
  grid[0][1] = 'DIAMOND';
  grid[1][1] = 'WILD';
  grid[2][1] = 'DIAMOND';
  grid[3][1] = 'CHERRY';
  const result = evaluateSpin(grid, 1, 2, INITIAL_JACKPOT_CENTS);
  assert.equal(result.lineWins.length, 1);
  assert.equal(result.lineWins[0].symbolId, 'DIAMOND');
  assert.equal(result.lineWins[0].count, 3);
  assert.equal(result.lineWins[0].winCents, 18 * 20);
});

test('3+ BONUS_SCATTER awards free spins and 3+ WHEEL_TRIGGER awards bonus tickets', () => {
  const grid = makeGrid('CHERRY');
  grid[0][0] = 'BONUS_SCATTER';
  grid[2][2] = 'BONUS_SCATTER';
  grid[4][1] = 'BONUS_SCATTER';
  grid[1][0] = 'WHEEL_TRIGGER';
  grid[3][3] = 'WHEEL_TRIGGER';
  grid[4][3] = 'WHEEL_TRIGGER';
  const result = evaluateSpin(grid, 10, 1, INITIAL_JACKPOT_CENTS);
  assert.equal(result.scatterCount, 3);
  assert.equal(result.freeSpinsAwarded, 8);
  assert.equal(result.wheelCount, 3);
  assert.equal(result.bonusTicketsAwarded, 1);
});

test('win tier classifier labels small, big, mega, and jackpot tiers', () => {
  assert.equal(classifyWinTier(0, 1000, false), 'none');
  assert.equal(classifyWinTier(500, 1000, false), 'small');
  assert.equal(classifyWinTier(4500, 1000, false), 'big');
  assert.equal(classifyWinTier(25000, 1000, false), 'mega');
  assert.equal(classifyWinTier(INITIAL_JACKPOT_CENTS, 1000, true), 'jackpot');
});

test('hourly coin refill task enforces 60-minute cooldown accurately', () => {
  const readyFirst = getHourlyRefillStatus(0, 1000000);
  assert.equal(readyFirst.canClaim, true);
  assert.equal(readyFirst.formattedCountdown, 'Ready');

  const halfway = getHourlyRefillStatus(1000000, 1000000 + HOURLY_REFILL_INTERVAL_MS / 2);
  assert.equal(halfway.canClaim, false);
  assert.equal(halfway.formattedCountdown, '30:00');

  const readyAgain = getHourlyRefillStatus(1000000, 1000000 + HOURLY_REFILL_INTERVAL_MS);
  assert.equal(readyAgain.canClaim, true);
});

test('vault board always contains 9 boxes with 2 locks and 7 rewards', () => {
  const board = generateVaultBoard(() => 0.42);
  assert.equal(board.length, 9);
  const locks = board.filter((b) => b.type === 'lock');
  assert.equal(locks.length, 2);
  const prizes = board.filter((b) => b.type !== 'lock');
  assert.equal(prizes.length, 7);
});

test('4-tier progressive jackpots grow proportionally on every spin', async () => {
  const { computeTierContributions } = await import('./engine');
  const contrib = computeTierContributions(1000);
  assert.equal(contrib.mini, 20);
  assert.equal(contrib.minor, 30);
  assert.equal(contrib.major, 50);
  assert.equal(contrib.grand, 80);
});

test('near-miss tension triggers when early reels hold 2+ scatters or 3+ jackpot sevens', async () => {
  const { detectNearMiss } = await import('./engine');
  const calmGrid = makeGrid('CHERRY');
  assert.equal(detectNearMiss(calmGrid), null);

  const bonusNearMiss = makeGrid('CHERRY');
  bonusNearMiss[0][1] = 'BONUS_SCATTER';
  bonusNearMiss[2][2] = 'BONUS_SCATTER';
  assert.equal(detectNearMiss(bonusNearMiss), 'bonus');

  const jackpotNearMiss = makeGrid('CHERRY');
  jackpotNearMiss[0][0] = 'SEVEN_JACKPOT';
  jackpotNearMiss[1][1] = 'SEVEN_JACKPOT';
  jackpotNearMiss[2][2] = 'SEVEN_JACKPOT';
  assert.equal(detectNearMiss(jackpotNearMiss), 'jackpot');
});

test('double-or-nothing card gamble doubles on match and zeroes on miss', async () => {
  const { resolveGambleGuess } = await import('./engine');
  const redCard = { rank: 'K' as const, suit: 'hearts' as const, color: 'red' as const };
  assert.deepEqual(resolveGambleGuess('red', redCard, 500), { won: true, nextAmount: 1000 });
  assert.deepEqual(resolveGambleGuess('black', redCard, 500), { won: false, nextAmount: 0 });
});

test('progressive jackpot integrity envelope rejects tampering, floats, and out-of-range values', async () => {
  const {
    INITIAL_JACKPOT_TIERS,
    MAX_JACKPOT_TIERS,
    createJackpotEnvelope,
    verifyJackpotEnvelope,
    sanitizeJackpotTiers,
  } = await import('./engine');

  const validEnv = createJackpotEnvelope(
    {
      mini: INITIAL_JACKPOT_TIERS.mini + 20,
      minor: INITIAL_JACKPOT_TIERS.minor + 30,
      major: INITIAL_JACKPOT_TIERS.major + 50,
      grand: INITIAL_JACKPOT_TIERS.grand + 80,
    },
    1_766_470_000_000
  );
  assert.deepEqual(verifyJackpotEnvelope(validEnv), validEnv.tiers);

  // Tampered Grand amount without updating checksum fails verification
  assert.equal(
    verifyJackpotEnvelope({
      ...validEnv,
      tiers: { ...validEnv.tiers, grand: validEnv.tiers.grand + 999_999 },
    }),
    null
  );
  // Missing checksum fails verification
  assert.equal(verifyJackpotEnvelope({ tiers: validEnv.tiers, updatedAtMs: validEnv.updatedAtMs }), null);
  // Below-seed values are clamped safely by createJackpotEnvelope, and raw out-of-range envelopes are rejected
  const clampedEnv = createJackpotEnvelope({ ...INITIAL_JACKPOT_TIERS, grand: 100 }, 1_766_470_000_000);
  assert.equal(clampedEnv.tiers.grand, INITIAL_JACKPOT_TIERS.grand);
  assert.equal(
    verifyJackpotEnvelope({
      tiers: { ...INITIAL_JACKPOT_TIERS, grand: 100 },
      updatedAtMs: 1_766_470_000_000,
      checksum: validEnv.checksum,
    }),
    null
  );
  const sanitized = sanitizeJackpotTiers({
    mini: -50,
    minor: 12.5,
    major: MAX_JACKPOT_TIERS.major + 500,
    grand: NaN,
  });
  assert.equal(sanitized.mini, INITIAL_JACKPOT_TIERS.mini);
  assert.equal(sanitized.minor, INITIAL_JACKPOT_TIERS.minor);
  assert.equal(sanitized.major, MAX_JACKPOT_TIERS.major);
  assert.equal(sanitized.grand, INITIAL_JACKPOT_TIERS.grand);
});

test('progressive jackpot advances once per paid spin, ignores free spins, and clamps oversized wagers', async () => {
  const { INITIAL_JACKPOT_TIERS, MAX_VALID_WAGER_CENTS, applySpinJackpotContribution, computeTierContributions } =
    await import('./engine');

  const afterFreeSpin = applySpinJackpotContribution(INITIAL_JACKPOT_TIERS, 1000, true);
  assert.deepEqual(afterFreeSpin, INITIAL_JACKPOT_TIERS);

  const afterPaidSpin = applySpinJackpotContribution(INITIAL_JACKPOT_TIERS, 1000, false);
  assert.equal(afterPaidSpin.mini, INITIAL_JACKPOT_TIERS.mini + 20);
  assert.equal(afterPaidSpin.minor, INITIAL_JACKPOT_TIERS.minor + 30);
  assert.equal(afterPaidSpin.major, INITIAL_JACKPOT_TIERS.major + 50);
  assert.equal(afterPaidSpin.grand, INITIAL_JACKPOT_TIERS.grand + 80);

  // Oversized wager contribution is strictly capped to max valid wager
  assert.deepEqual(
    computeTierContributions(MAX_VALID_WAGER_CENTS * 100),
    computeTierContributions(MAX_VALID_WAGER_CENTS)
  );
});

test('auto-collect triggers strictly for Mega Win when enabled and never for Grand Jackpot', async () => {
  const { shouldAutoCollectWin } = await import('./engine');
  assert.equal(shouldAutoCollectWin('mega', true), true);
  assert.equal(shouldAutoCollectWin('mega', false), false);
  assert.equal(shouldAutoCollectWin('jackpot', true), false);
  assert.equal(shouldAutoCollectWin('big', true), false);
  assert.equal(shouldAutoCollectWin('small', true), false);
  assert.equal(shouldAutoCollectWin('none', true), false);
});

test('legal policy sanitizer accepts published docs and rejects drafts or invalid versions', async () => {
  const { sanitizePolicyDoc, isPolicyAcceptanceCurrent } = await import('./legal');
  const validDoc = sanitizePolicyDoc('terms', {
    slug: 'terms',
    title: 'Terms of Service',
    version: '2.0.0',
    effectiveDate: '2026-12-23',
    summary: 'Updated terms.',
    status: 'published',
    sections: [{ heading: '1. Scope', body: 'Entertainment only.' }],
  });
  assert.ok(validDoc);
  assert.equal(validDoc!.version, '2.0.0');

  assert.equal(
    sanitizePolicyDoc('terms', {
      slug: 'terms',
      title: 'Draft',
      version: '2.0.0',
      effectiveDate: '2026-12-23',
      summary: 'Not live.',
      status: 'draft',
      sections: [{ heading: '1', body: 'x' }],
    }),
    null
  );

  assert.equal(
    isPolicyAcceptanceCurrent(
      {
        id: 'pa_1',
        policyVersion: '2.0.0',
        acceptedTerms: true,
        acceptedPrivacy: true,
        acceptedVirtualOnly: true,
        acceptedAtMs: 1,
      },
      '2.0.0'
    ),
    true
  );
  assert.equal(
    isPolicyAcceptanceCurrent(
      {
        id: 'pa_1',
        policyVersion: '1.0.0',
        acceptedTerms: true,
        acceptedPrivacy: true,
        acceptedVirtualOnly: true,
        acceptedAtMs: 1,
      },
      '2.0.0'
    ),
    false
  );
});



