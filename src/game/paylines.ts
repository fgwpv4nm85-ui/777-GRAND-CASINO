export const REEL_COUNT = 5;
export const ROW_COUNT = 4;
export const TOTAL_PAYLINES = 100;

/** Each payline maps reel index [0..4] to row index [0..3] */
export type Payline = readonly [number, number, number, number, number];

export const PAYLINE_COLORS = [
  '#F59E0B',
  '#F43F5E',
  '#10B981',
  '#38BDF8',
  '#A855F7',
  '#FB923C',
  '#EC4899',
  '#FACC15',
  '#2DD4BF',
  '#818CF8',
] as const;

export function getPaylineColor(lineNumber: number): string {
  return PAYLINE_COLORS[(lineNumber - 1) % PAYLINE_COLORS.length];
}

/**
 * Generates 100 unique, geometrically diverse paylines on a 5x4 slot grid.
 * Lines 1-4 are the straight horizontals, followed by V's, inverted V's,
 * diagonals, zig-zags, waves, crowns, steps, and symmetrical sweeps.
 */
function buildPaylines(): Payline[] {
  const seen = new Set<string>();
  const lines: Payline[] = [];

  const pushUnique = (candidate: Payline) => {
    if (lines.length >= TOTAL_PAYLINES) return;
    if (candidate.some((r) => r < 0 || r >= ROW_COUNT)) return;
    const key = candidate.join('-');
    if (!seen.has(key)) {
      seen.add(key);
      lines.push(candidate);
    }
  };

  // 1-4: Straight horizontals
  pushUnique([1, 1, 1, 1, 1]);
  pushUnique([2, 2, 2, 2, 2]);
  pushUnique([0, 0, 0, 0, 0]);
  pushUnique([3, 3, 3, 3, 3]);

  // 5-16: Classic V, inverted V, shallow waves
  const curated: Payline[] = [
    [0, 1, 2, 1, 0],
    [3, 2, 1, 2, 3],
    [1, 2, 3, 2, 1],
    [2, 1, 0, 1, 2],
    [0, 1, 3, 1, 0],
    [3, 2, 0, 2, 3],
    [0, 0, 1, 2, 3],
    [3, 3, 2, 1, 0],
    [0, 1, 2, 3, 2],
    [3, 2, 1, 0, 1],
    [0, 2, 0, 2, 0],
    [3, 1, 3, 1, 3],
    [1, 3, 1, 3, 1],
    [2, 0, 2, 0, 2],
    [0, 2, 3, 2, 0],
    [3, 1, 0, 1, 3],
    [1, 0, 0, 0, 1],
    [2, 3, 3, 3, 2],
    [0, 1, 1, 1, 0],
    [3, 2, 2, 2, 3],
    [1, 2, 2, 2, 1],
    [2, 1, 1, 1, 2],
    [0, 3, 0, 3, 0],
    [3, 0, 3, 0, 3],
    [0, 0, 2, 0, 0],
    [3, 3, 1, 3, 3],
    [1, 1, 3, 1, 1],
    [2, 2, 0, 2, 2],
    [0, 0, 3, 0, 0],
    [3, 3, 0, 3, 3],
    [0, 1, 0, 1, 0],
    [1, 2, 1, 2, 1],
    [2, 3, 2, 3, 2],
    [3, 2, 3, 2, 3],
    [2, 1, 2, 1, 2],
    [1, 0, 1, 0, 1],
  ];
  curated.forEach(pushUnique);

  // Fill remaining lines deterministically across symmetrical & stepped waves
  const offsets: number[][] = [
    [0, 1, 2, 2, 1],
    [0, 0, 1, 1, 0],
    [0, 1, 1, 0, 0],
    [0, 2, 1, 2, 0],
    [0, 1, 2, 0, 1],
    [0, 2, 2, 1, 0],
    [0, 0, 2, 1, 0],
    [0, 1, 0, 2, 0],
    [0, 2, 0, 1, 0],
    [0, 1, 2, 1, 2],
    [0, 2, 1, 0, 2],
    [0, 0, 1, 2, 1],
    [0, 1, 1, 2, 2],
    [0, 2, 2, 2, 0],
    [0, 3, 2, 1, 0],
    [0, 0, 3, 3, 0],
  ];

  for (const base of offsets) {
    for (let shift = 0; shift < ROW_COUNT; shift++) {
      const shifted = base.map((r) => (r + shift) % ROW_COUNT) as unknown as Payline;
      pushUnique(shifted);
      const flipped = shifted.map((r) => ROW_COUNT - 1 - r) as unknown as Payline;
      pushUnique(flipped);
      if (lines.length >= TOTAL_PAYLINES) break;
    }
    if (lines.length >= TOTAL_PAYLINES) break;
  }

  // Final deterministic sweep guarantees exactly 100 unique paylines
  for (let a = 0; a < ROW_COUNT && lines.length < TOTAL_PAYLINES; a++) {
    for (let b = 0; b < ROW_COUNT && lines.length < TOTAL_PAYLINES; b++) {
      for (let c = 0; c < ROW_COUNT && lines.length < TOTAL_PAYLINES; c++) {
        for (let d = 0; d < ROW_COUNT && lines.length < TOTAL_PAYLINES; d++) {
          for (let e = 0; e < ROW_COUNT && lines.length < TOTAL_PAYLINES; e++) {
            pushUnique([a, b, c, d, e]);
          }
        }
      }
    }
  }

  return lines;
}

export const PAYLINES: readonly Payline[] = buildPaylines();

/** Normalized SVG coordinate center for a cell inside a 1000 x 600 grid overlay */
export function getCellCenter(reel: number, row: number, width = 1000, height = 600): { x: number; y: number } {
  const cellW = width / REEL_COUNT;
  const cellH = height / ROW_COUNT;
  return {
    x: reel * cellW + cellW / 2,
    y: row * cellH + cellH / 2,
  };
}

export function paylineToSvgPoints(payline: Payline, width = 1000, height = 600): string {
  return payline
    .map((row, reel) => {
      const { x, y } = getCellCenter(reel, row, width, height);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}
