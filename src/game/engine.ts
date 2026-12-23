import { PAYLINES, REEL_COUNT, ROW_COUNT, TOTAL_PAYLINES } from './paylines';
import { SYMBOLS, pickWeightedSymbol, type SymbolId } from './symbols';

export type WalletMode = 'cash' | 'coins';
export type WinTier = 'none' | 'small' | 'big' | 'mega' | 'jackpot';

/** 1 bet level unit = $0.10 = 10 cents per active payline */
export const BET_UNIT_CENTS = 10;
export const MIN_BET_LEVEL = 1;
export const MAX_BET_LEVEL = 25;
export const LINE_PRESETS = [10, 25, 50, 75, 100] as const;

/** Initial progressive jackpot tiers (in cents) */
export const INITIAL_JACKPOT_CENTS = 55555555500; // Grand: $555,555,555.00
export const INITIAL_JACKPOT_TIERS = {
  mini: 125000, // $1,250.00
  minor: 1250000, // $12,500.00
  major: 25000000, // $250,000.00
  grand: INITIAL_JACKPOT_CENTS, // $555,555,555.00
} as const;

export interface JackpotTiers {
  mini: number;
  minor: number;
  major: number;
  grand: number;
}

export interface SpinHistoryRecord {
  id: string;
  timestampMs: number;
  walletMode: WalletMode;
  activeLines: number;
  betLevel: number;
  totalBetCents: number;
  totalWinCents: number;
  tier: WinTier;
  isFreeSpin: boolean;
  lineWinCount: number;
  freeSpinsAwarded: number;
  bonusTicketsAwarded: number;
}

export interface GambleCard {
  rank: 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';
  suit: 'hearts' | 'diamonds' | 'clubs' | 'spades';
  color: 'red' | 'black';
}

export const INITIAL_CASH_CENTS = 500000; // $5,000.00 simulated virtual cash
export const INITIAL_FICTIVE_COINS = 25000; // 25,000 free fictive coins
export const INITIAL_BONUS_TICKETS = 2; // Starter tickets so players can try mini-games right away

/** Hourly free coin refill task constants */
export const HOURLY_REFILL_INTERVAL_MS = 60 * 60 * 1000;
export const HOURLY_REFILL_COINS = 5000;

/** 5 reels x 4 rows grid: grid[reel][row] */
export type ReelGrid = SymbolId[][];

export interface LineWin {
  lineNumber: number; // 1..100
  symbolId: SymbolId;
  count: 3 | 4 | 5;
  multiplier: number;
  winCents: number;
  positions: Array<{ reel: number; row: number }>;
  isJackpot: boolean;
}

export interface SpinEvaluation {
  grid: ReelGrid;
  activeLines: number;
  betLevel: number;
  lineBetCents: number;
  totalBetCents: number;
  lineWins: LineWin[];
  scatterCount: number;
  wheelCount: number;
  freeSpinsAwarded: number;
  bonusTicketsAwarded: number;
  jackpotHit: boolean;
  totalWinCents: number;
  winMultiplierOfTotalBet: number;
  tier: WinTier;
}

export function clampBetLevel(level: number): number {
  return Math.max(MIN_BET_LEVEL, Math.min(MAX_BET_LEVEL, Math.round(level)));
}

export function clampActiveLines(lines: number): number {
  return Math.max(1, Math.min(TOTAL_PAYLINES, Math.round(lines)));
}

/** Exact integer cents calculation: betLevel * $0.10 per line */
export function calculateLineBetCents(betLevel: number): number {
  return clampBetLevel(betLevel) * BET_UNIT_CENTS;
}

export function calculateTotalBetCents(activeLines: number, betLevel: number): number {
  return clampActiveLines(activeLines) * calculateLineBetCents(betLevel);
}

/** Format cents cleanly as currency (e.g. 1000 -> "$10.00", 55555555500 -> "$555,555,555.00") */
export function formatCurrencyCents(cents: number, includeDecimals = true): string {
  const safe = Math.max(0, Math.round(cents));
  const dollars = safe / 100;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: includeDecimals ? 2 : 0,
    maximumFractionDigits: includeDecimals ? 2 : 0,
  }).format(dollars);
}

/** Format fictive coin counts consistently */
export function formatCoins(amount: number): string {
  return `${Math.max(0, Math.round(amount)).toLocaleString('en-US')}`;
}

/** Converts a cent-equivalent wager into fictive coin units (10 cents = 10 coins) */
export function centsToCoins(cents: number): number {
  return Math.max(0, Math.round(cents));
}

export function formatAmountForWallet(centsOrCoins: number, mode: WalletMode): string {
  if (mode === 'cash') {
    return formatCurrencyCents(centsOrCoins, true);
  }
  return `${formatCoins(centsOrCoins)} Coins`;
}

export function generateReelGrid(rng: () => number = Math.random): ReelGrid {
  const grid: ReelGrid = [];
  for (let reel = 0; reel < REEL_COUNT; reel++) {
    const column: SymbolId[] = [];
    for (let row = 0; row < ROW_COUNT; row++) {
      column.push(pickWeightedSymbol(rng));
    }
    grid.push(column);
  }
  return grid;
}

export const MEGA_WIN_AUTO_COLLECT_MS = 3000;

export function shouldAutoCollectWin(tier: WinTier, autoCollectMegaEnabled: boolean): boolean {
  return tier === 'mega' && autoCollectMegaEnabled;
}

export function classifyWinTier(totalWinCents: number, totalBetCents: number, jackpotHit: boolean): WinTier {
  if (jackpotHit) return 'jackpot';
  if (totalWinCents <= 0) return 'none';
  const ratio = totalBetCents > 0 ? totalWinCents / totalBetCents : 0;
  if (ratio >= 15 || totalWinCents >= 20000) return 'mega';
  if (ratio >= 4 || totalWinCents >= 4000) return 'big';
  return 'small';
}

export const MAX_VALID_WAGER_CENTS = TOTAL_PAYLINES * MAX_BET_LEVEL * BET_UNIT_CENTS; // $250.00 max spin wager

export const MAX_JACKPOT_TIERS: JackpotTiers = {
  mini: 50_000_000, // $500,000.00 cap
  minor: 250_000_000, // $2,500,000.00 cap
  major: 2_500_000_000, // $25,000,000.00 cap
  grand: 1_000_000_000_000, // $10,000,000,000.00 cap
};

export interface JackpotEnvelope {
  tiers: JackpotTiers;
  updatedAtMs: number;
  checksum: string;
}

function clampJackpotValue(value: unknown, min: number, max: number): number {
  const num = Number(value);
  if (!Number.isFinite(num) || !Number.isInteger(num)) return min;
  return Math.min(max, Math.max(min, num));
}

export function sanitizeJackpotTiers(input: Partial<JackpotTiers> | null | undefined): JackpotTiers {
  return {
    mini: clampJackpotValue(input?.mini, INITIAL_JACKPOT_TIERS.mini, MAX_JACKPOT_TIERS.mini),
    minor: clampJackpotValue(input?.minor, INITIAL_JACKPOT_TIERS.minor, MAX_JACKPOT_TIERS.minor),
    major: clampJackpotValue(input?.major, INITIAL_JACKPOT_TIERS.major, MAX_JACKPOT_TIERS.major),
    grand: clampJackpotValue(input?.grand, INITIAL_JACKPOT_TIERS.grand, MAX_JACKPOT_TIERS.grand),
  };
}

/** Deterministic FNV-1a integrity checksum for tamper detection on cached progressive amounts */
export function computeJackpotChecksum(tiers: JackpotTiers, updatedAtMs: number): string {
  const payload = `r777|v1|${tiers.mini}|${tiers.minor}|${tiers.major}|${tiers.grand}|${updatedAtMs}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function createJackpotEnvelope(tiers: JackpotTiers, updatedAtMs: number = Date.now()): JackpotEnvelope {
  const cleanTiers = sanitizeJackpotTiers(tiers);
  const cleanTime = Number.isFinite(updatedAtMs) ? Math.max(0, Math.round(updatedAtMs)) : 0;
  return {
    tiers: cleanTiers,
    updatedAtMs: cleanTime,
    checksum: computeJackpotChecksum(cleanTiers, cleanTime),
  };
}

export function verifyJackpotEnvelope(raw: unknown): JackpotTiers | null {
  if (!raw || typeof raw !== 'object') return null;
  const env = raw as Partial<JackpotEnvelope>;
  if (!env.tiers || typeof env.tiers !== 'object') return null;
  if (typeof env.updatedAtMs !== 'number' || !Number.isInteger(env.updatedAtMs) || env.updatedAtMs < 0) {
    return null;
  }
  if (typeof env.checksum !== 'string' || !/^[0-9a-f]{8}$/.test(env.checksum)) {
    return null;
  }
  const t = env.tiers as Partial<JackpotTiers>;
  const keys: Array<keyof JackpotTiers> = ['mini', 'minor', 'major', 'grand'];
  for (const key of keys) {
    const val = t[key];
    if (typeof val !== 'number' || !Number.isInteger(val)) return null;
    if (val < INITIAL_JACKPOT_TIERS[key] || val > MAX_JACKPOT_TIERS[key]) return null;
  }
  const verified: JackpotTiers = {
    mini: t.mini as number,
    minor: t.minor as number,
    major: t.major as number,
    grand: t.grand as number,
  };
  return computeJackpotChecksum(verified, env.updatedAtMs) === env.checksum ? verified : null;
}

export function computeJackpotContribution(totalBetCents: number): number {
  const safeWager = Math.min(MAX_VALID_WAGER_CENTS, Math.max(0, Math.round(totalBetCents)));
  if (safeWager <= 0) return 0;
  return Math.max(10, Math.round(safeWager * 0.08));
}

export function computeTierContributions(totalBetCents: number): JackpotTiers {
  const safeWager = Math.min(MAX_VALID_WAGER_CENTS, Math.max(0, Math.round(totalBetCents)));
  if (safeWager <= 0) {
    return { mini: 0, minor: 0, major: 0, grand: 0 };
  }
  return {
    mini: Math.max(2, Math.round(safeWager * 0.02)),
    minor: Math.max(4, Math.round(safeWager * 0.03)),
    major: Math.max(6, Math.round(safeWager * 0.05)),
    grand: computeJackpotContribution(safeWager),
  };
}

/** Advances progressive jackpot tiers safely once per paid spin (free spins do not inflate pools) */
export function applySpinJackpotContribution(
  current: JackpotTiers,
  totalBetCents: number,
  isFreeSpin: boolean
): JackpotTiers {
  const clean = sanitizeJackpotTiers(current);
  if (isFreeSpin) return clean;
  const delta = computeTierContributions(totalBetCents);
  return sanitizeJackpotTiers({
    mini: clean.mini + delta.mini,
    minor: clean.minor + delta.minor,
    major: clean.major + delta.major,
    grand: clean.grand + delta.grand,
  });
}

/**
 * Checks whether the first 4 reels set up a near-miss anticipation for reel 5
 * (2+ Scatters, 2+ Wheel Triggers, or 3+ 777777777 Super Sevens across reels 0..3).
 */
export function detectNearMiss(grid: ReelGrid): 'jackpot' | 'bonus' | 'wheel' | null {
  let scatters = 0;
  let wheels = 0;
  let sevens = 0;
  for (let reel = 0; reel < REEL_COUNT - 1; reel++) {
    const col = grid[reel];
    if (!col) continue;
    for (let row = 0; row < ROW_COUNT; row++) {
      const sym = col[row];
      if (SYMBOLS[sym].isScatter) scatters++;
      if (SYMBOLS[sym].isWheel) wheels++;
      if (SYMBOLS[sym].isJackpot) sevens++;
    }
  }
  if (sevens >= 3) return 'jackpot';
  if (scatters >= 2) return 'bonus';
  if (wheels >= 2) return 'wheel';
  return null;
}

const GAMBLE_RANKS: readonly GambleCard['rank'][] = [
  'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K',
];
const GAMBLE_SUITS: readonly GambleCard['suit'][] = ['hearts', 'diamonds', 'clubs', 'spades'];

export function drawGambleCard(rng: () => number = Math.random): GambleCard {
  const rank = GAMBLE_RANKS[Math.floor(rng() * GAMBLE_RANKS.length)];
  const suit = GAMBLE_SUITS[Math.floor(rng() * GAMBLE_SUITS.length)];
  const color: 'red' | 'black' = suit === 'hearts' || suit === 'diamonds' ? 'red' : 'black';
  return { rank, suit, color };
}

export function resolveGambleGuess(guess: 'red' | 'black', card: GambleCard, currentAmount: number): {
  won: boolean;
  nextAmount: number;
} {
  const won = guess === card.color;
  return {
    won,
    nextAmount: won ? Math.round(currentAmount * 2) : 0,
  };
}

export function evaluateSpin(
  grid: ReelGrid,
  activeLinesInput: number,
  betLevelInput: number,
  currentJackpotCents: number,
  winMultiplierBonus = 1
): SpinEvaluation {
  const activeLines = clampActiveLines(activeLinesInput);
  const betLevel = clampBetLevel(betLevelInput);
  const lineBetCents = calculateLineBetCents(betLevel);
  const totalBetCents = calculateTotalBetCents(activeLines, betLevel);
  const lineWins: LineWin[] = [];
  let jackpotHit = false;

  for (let i = 0; i < activeLines; i++) {
    const payline = PAYLINES[i];
    const lineSymbols = payline.map((row, reel) => grid[reel][row]);

    // Determine target matching symbol (first non-Wild symbol)
    let targetSymbol: SymbolId | null = null;
    for (const sym of lineSymbols) {
      const def = SYMBOLS[sym];
      if (def.isScatter || def.isWheel) {
        targetSymbol = null;
        break;
      }
      if (!def.isWild) {
        targetSymbol = sym;
        break;
      }
    }

    // All 5 wilds (or leading wilds followed by scatter)
    if (!targetSymbol) {
      let wildCount = 0;
      for (const sym of lineSymbols) {
        if (SYMBOLS[sym].isWild) wildCount++;
        else break;
      }
      if (wildCount >= 3) {
        const clampedCount = wildCount as 3 | 4 | 5;
        const mult = SYMBOLS.WILD.payouts[clampedCount];
        const winCents = mult * lineBetCents * winMultiplierBonus;
        lineWins.push({
          lineNumber: i + 1,
          symbolId: 'WILD',
          count: clampedCount,
          multiplier: mult * winMultiplierBonus,
          winCents,
          positions: payline.slice(0, clampedCount).map((row, reel) => ({ reel, row })),
          isJackpot: false,
        });
      }
      continue;
    }

    let matchCount = 0;
    for (const sym of lineSymbols) {
      if (sym === targetSymbol || SYMBOLS[sym].isWild) {
        matchCount++;
      } else {
        break;
      }
    }

    if (matchCount >= 3) {
      const clampedCount = Math.min(5, matchCount) as 3 | 4 | 5;
      const def = SYMBOLS[targetSymbol];
      const isLineJackpot = Boolean(def.isJackpot && clampedCount === 5);
      if (isLineJackpot) {
        jackpotHit = true;
      }
      const mult = def.payouts[clampedCount];
      const winCents = isLineJackpot
        ? currentJackpotCents
        : mult * lineBetCents * winMultiplierBonus;
      lineWins.push({
        lineNumber: i + 1,
        symbolId: targetSymbol,
        count: clampedCount,
        multiplier: mult * winMultiplierBonus,
        winCents,
        positions: payline.slice(0, clampedCount).map((row, reel) => ({ reel, row })),
        isJackpot: isLineJackpot,
      });
    }
  }

  // Count scatters and wheel triggers across entire 5x4 grid
  let scatterCount = 0;
  let wheelCount = 0;
  for (let reel = 0; reel < REEL_COUNT; reel++) {
    for (let row = 0; row < ROW_COUNT; row++) {
      const sym = grid[reel][row];
      if (SYMBOLS[sym].isScatter) scatterCount++;
      if (SYMBOLS[sym].isWheel) wheelCount++;
    }
  }

  let freeSpinsAwarded = 0;
  let scatterBonusCents = 0;
  if (scatterCount >= 3) {
    freeSpinsAwarded = scatterCount === 3 ? 8 : scatterCount === 4 ? 12 : 20;
    scatterBonusCents =
      SYMBOLS.BONUS_SCATTER.payouts[Math.min(5, scatterCount) as 3 | 4 | 5] * lineBetCents;
  }

  let bonusTicketsAwarded = 0;
  if (wheelCount >= 3) {
    bonusTicketsAwarded = wheelCount >= 5 ? 3 : wheelCount === 4 ? 2 : 1;
  }

  const linesTotal = lineWins.reduce((sum, lw) => sum + lw.winCents, 0);
  const totalWinCents = jackpotHit
    ? Math.max(currentJackpotCents, linesTotal + scatterBonusCents)
    : linesTotal + scatterBonusCents;

  const winMultiplierOfTotalBet = totalBetCents > 0 ? totalWinCents / totalBetCents : 0;
  const tier = classifyWinTier(totalWinCents, totalBetCents, jackpotHit);

  return {
    grid,
    activeLines,
    betLevel,
    lineBetCents,
    totalBetCents,
    lineWins,
    scatterCount,
    wheelCount,
    freeSpinsAwarded,
    bonusTicketsAwarded,
    jackpotHit,
    totalWinCents,
    winMultiplierOfTotalBet,
    tier,
  };
}

/** Hourly refill status helper */
export interface HourlyRefillStatus {
  canClaim: boolean;
  remainingMs: number;
  formattedCountdown: string;
}

export function getHourlyRefillStatus(lastClaimMs: number, nowMs: number): HourlyRefillStatus {
  if (lastClaimMs <= 0) {
    return { canClaim: true, remainingMs: 0, formattedCountdown: 'Ready' };
  }
  const elapsed = nowMs - lastClaimMs;
  const remainingMs = Math.max(0, HOURLY_REFILL_INTERVAL_MS - elapsed);
  if (remainingMs === 0) {
    return { canClaim: true, remainingMs: 0, formattedCountdown: 'Ready' };
  }
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return {
    canClaim: false,
    remainingMs,
    formattedCountdown: `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
  };
}

export interface RewardTaskDef {
  id: 'spin_5' | 'win_3' | 'mini_game_1';
  title: string;
  description: string;
  goal: number;
  rewardCoins: number;
  rewardTickets: number;
}

export const REWARD_TASKS: readonly RewardTaskDef[] = [
  {
    id: 'spin_5',
    title: 'Warm-Up Spins',
    description: 'Complete 5 spins on any bet level',
    goal: 5,
    rewardCoins: 1500,
    rewardTickets: 0,
  },
  {
    id: 'win_3',
    title: 'Lucky Streak',
    description: 'Hit 3 winning spins',
    goal: 3,
    rewardCoins: 3000,
    rewardTickets: 1,
  },
  {
    id: 'mini_game_1',
    title: 'Bonus Explorer',
    description: 'Play a Lucky Wheel or Vault mini-game',
    goal: 1,
    rewardCoins: 5000,
    rewardTickets: 1,
  },
];

export interface WheelSlice {
  id: string;
  label: string;
  sublabel: string;
  color: string;
  type: 'coins' | 'cash' | 'spins' | 'ticket';
  value: number;
}

export const LUCKY_WHEEL_SLICES: readonly WheelSlice[] = [
  { id: 's1', label: '1,000', sublabel: 'COINS', color: '#1E293B', type: 'coins', value: 1000 },
  { id: 's2', label: '$25', sublabel: 'CASH', color: '#065F46', type: 'cash', value: 2500 },
  { id: 's3', label: '5 SPINS', sublabel: 'FREE', color: '#581C87', type: 'spins', value: 5 },
  { id: 's4', label: '2,500', sublabel: 'COINS', color: '#1E293B', type: 'coins', value: 2500 },
  { id: 's5', label: '$100', sublabel: 'CASH', color: '#991B1B', type: 'cash', value: 10000 },
  { id: 's6', label: '5,000', sublabel: 'COINS', color: '#1E293B', type: 'coins', value: 5000 },
  { id: 's7', label: '10 SPINS', sublabel: 'FREE', color: '#0F766E', type: 'spins', value: 10 },
  { id: 's8', label: '$250', sublabel: 'GRAND', color: '#B45309', type: 'cash', value: 25000 },
];

export interface VaultBoxReward {
  index: number;
  type: 'coins' | 'cash' | 'spins' | 'lock';
  label: string;
  value: number;
}

export function generateVaultBoard(rng: () => number = Math.random): VaultBoxReward[] {
  const pool: Array<Omit<VaultBoxReward, 'index'>> = [
    { type: 'coins', label: '+1,500 Coins', value: 1500 },
    { type: 'coins', label: '+3,000 Coins', value: 3000 },
    { type: 'cash', label: '+$20.00', value: 2000 },
    { type: 'cash', label: '+$50.00', value: 5000 },
    { type: 'cash', label: '+$125.00', value: 12500 },
    { type: 'spins', label: '+5 Free Spins', value: 5 },
    { type: 'coins', label: '+5,000 Coins', value: 5000 },
    { type: 'lock', label: 'Vault Sealed', value: 0 },
    { type: 'lock', label: 'Vault Sealed', value: 0 },
  ];

  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  return pool.map((item, index) => ({ ...item, index }));
}
