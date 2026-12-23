export type SymbolId =
  | 'SEVEN_JACKPOT'
  | 'TRIPLE_7'
  | 'WILD'
  | 'BONUS_SCATTER'
  | 'WHEEL_TRIGGER'
  | 'DIAMOND'
  | 'CROWN'
  | 'EMERALD'
  | 'BELL'
  | 'STAR'
  | 'CHERRY'
  | 'SPADE';

export interface SlotSymbolDef {
  id: SymbolId;
  name: string;
  shortLabel: string;
  accentHex: string;
  weight: number;
  isWild?: boolean;
  isScatter?: boolean;
  isWheel?: boolean;
  isJackpot?: boolean;
  /** Payout multipliers applied to line bet (e.g. $0.10 * betLevel) for 3, 4, 5 matching symbols */
  payouts: {
    3: number;
    4: number;
    5: number;
  };
  description: string;
}

export const SYMBOLS: Record<SymbolId, SlotSymbolDef> = {
  SEVEN_JACKPOT: {
    id: 'SEVEN_JACKPOT',
    name: '777777777 Super Seven',
    shortLabel: '777777777',
    accentHex: '#F43F5E',
    weight: 4,
    isJackpot: true,
    payouts: { 3: 50, 4: 250, 5: 5000 },
    description: 'Land 5 on any active line to win the Grand Progressive Jackpot ($555,555,555+).',
  },
  WILD: {
    id: 'WILD',
    name: 'Royal Wild',
    shortLabel: 'WILD',
    accentHex: '#F59E0B',
    weight: 6,
    isWild: true,
    payouts: { 3: 40, 4: 180, 5: 1000 },
    description: 'Substitutes for all standard symbols except Scatter and Wheel triggers.',
  },
  TRIPLE_7: {
    id: 'TRIPLE_7',
    name: 'Crimson 777',
    shortLabel: '777',
    accentHex: '#EF4444',
    weight: 8,
    payouts: { 3: 25, 4: 120, 5: 600 },
    description: 'Classic high-paying triple seven symbol.',
  },
  DIAMOND: {
    id: 'DIAMOND',
    name: 'Blue Diamond',
    shortLabel: 'GEM',
    accentHex: '#38BDF8',
    weight: 10,
    payouts: { 3: 18, 4: 80, 5: 400 },
    description: 'Brilliant cut sapphire diamond for strong line wins.',
  },
  CROWN: {
    id: 'CROWN',
    name: 'Imperial Crown',
    shortLabel: 'CROWN',
    accentHex: '#FACC15',
    weight: 11,
    payouts: { 3: 14, 4: 60, 5: 300 },
    description: 'Gilded sovereign crown symbol.',
  },
  BONUS_SCATTER: {
    id: 'BONUS_SCATTER',
    name: 'Vault Free Spins',
    shortLabel: 'BONUS',
    accentHex: '#A855F7',
    weight: 6,
    isScatter: true,
    payouts: { 3: 10, 4: 50, 5: 250 },
    description: '3+ anywhere awards 8 to 20 Free Spins with 2x-3x win multiplier.',
  },
  WHEEL_TRIGGER: {
    id: 'WHEEL_TRIGGER',
    name: 'Lucky Wheel',
    shortLabel: 'WHEEL',
    accentHex: '#10B981',
    weight: 5,
    isWheel: true,
    payouts: { 3: 8, 4: 40, 5: 200 },
    description: '3+ anywhere unlocks a Bonus Ticket for the Lucky Wheel or Vault mini-game.',
  },
  EMERALD: {
    id: 'EMERALD',
    name: 'Emerald Bar',
    shortLabel: 'EMRLD',
    accentHex: '#10B981',
    weight: 13,
    payouts: { 3: 10, 4: 40, 5: 180 },
    description: 'Lush emerald bullion bar.',
  },
  BELL: {
    id: 'BELL',
    name: 'Liberty Bell',
    shortLabel: 'BELL',
    accentHex: '#FB923C',
    weight: 14,
    payouts: { 3: 8, 4: 32, 5: 140 },
    description: 'Golden casino chime bell.',
  },
  STAR: {
    id: 'STAR',
    name: 'Neon Star',
    shortLabel: 'STAR',
    accentHex: '#EC4899',
    weight: 15,
    payouts: { 3: 6, 4: 24, 5: 100 },
    description: 'Radiant rose-gold star.',
  },
  CHERRY: {
    id: 'CHERRY',
    name: 'Ruby Cherries',
    shortLabel: 'CHERRY',
    accentHex: '#DC2626',
    weight: 17,
    payouts: { 3: 5, 4: 18, 5: 75 },
    description: 'Sweet double ruby cherries.',
  },
  SPADE: {
    id: 'SPADE',
    name: 'Royal Spade',
    shortLabel: 'SPADE',
    accentHex: '#6366F1',
    weight: 18,
    payouts: { 3: 4, 4: 14, 5: 50 },
    description: 'Velvet indigo royal spade.',
  },
};

export const SYMBOL_LIST: SlotSymbolDef[] = Object.values(SYMBOLS);

export const SYMBOL_ORDER: SymbolId[] = SYMBOL_LIST.map((s) => s.id);

export const TOTAL_SYMBOL_WEIGHT: number = SYMBOL_LIST.reduce((acc, s) => acc + s.weight, 0);

/** Weighted deterministic picker supporting injectable RNG for unit tests */
export function pickWeightedSymbol(rng: () => number = Math.random): SymbolId {
  let target = rng() * TOTAL_SYMBOL_WEIGHT;
  for (const sym of SYMBOL_LIST) {
    target -= sym.weight;
    if (target <= 0) {
      return sym.id;
    }
  }
  return 'SPADE';
}
