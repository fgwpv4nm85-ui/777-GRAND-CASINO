import React, { useMemo } from 'react';
import { getPaylineColor, PAYLINES, paylineToSvgPoints, REEL_COUNT, ROW_COUNT } from '../game/paylines';
import { SYMBOL_ORDER, type SymbolId } from '../game/symbols';
import type { LineWin, ReelGrid } from '../game/engine';
import { SlotSymbolArt } from './SlotSymbolArt';

interface SlotReelBoardProps {
  grid: ReelGrid;
  spinningReels: boolean[];
  settledReels: boolean[];
  lineWins: LineWin[];
  activeLines: number;
  previewLineNumber: number | null;
  highlightWinningCycleIndex: number;
  isFreeSpins: boolean;
  nearMissReelActive?: boolean;
  floatingWinText?: string | null;
}

export const SlotReelBoard: React.FC<SlotReelBoardProps> = ({
  grid,
  spinningReels,
  settledReels,
  lineWins,
  activeLines,
  previewLineNumber,
  highlightWinningCycleIndex,
  isFreeSpins,
  nearMissReelActive = false,
  floatingWinText = null,
}) => {
  // Build fast lookup for highlighted winning cell positions
  const winningCells = useMemo(() => {
    const map = new Map<string, string>();
    if (previewLineNumber !== null) return map;
    if (lineWins.length === 0) return map;

    for (const lw of lineWins) {
      const color = lw.isJackpot ? '#FDE047' : getPaylineColor(lw.lineNumber);
      for (const pos of lw.positions) {
        map.set(`${pos.reel}-${pos.row}`, color);
      }
    }
    return map;
  }, [lineWins, previewLineNumber]);

  const displayedLines = useMemo(() => {
    if (previewLineNumber !== null && previewLineNumber >= 1 && previewLineNumber <= PAYLINES.length) {
      return [
        {
          lineNumber: previewLineNumber,
          color: getPaylineColor(previewLineNumber),
          points: paylineToSvgPoints(PAYLINES[previewLineNumber - 1]),
          emphasize: true,
        },
      ];
    }

    if (lineWins.length === 0 || spinningReels.some(Boolean)) return [];

    // Show currently cycled line emphasized, plus subtle traces for up to 10 winning lines
    const cycleIdx = highlightWinningCycleIndex % lineWins.length;
    const cap = lineWins.slice(0, 12);
    return cap.map((lw, i) => ({
      lineNumber: lw.lineNumber,
      color: lw.isJackpot ? '#FDE047' : getPaylineColor(lw.lineNumber),
      points: paylineToSvgPoints(PAYLINES[lw.lineNumber - 1]),
      emphasize: i === cycleIdx || lw.isJackpot,
    }));
  }, [lineWins, previewLineNumber, highlightWinningCycleIndex, spinningReels]);

  // Fast repeating symbol strip used visually while a reel is actively spinning
  const reelStripSymbols = useMemo<SymbolId[]>(() => {
    return [...SYMBOL_ORDER.slice(0, 6), ...SYMBOL_ORDER.slice(6), ...SYMBOL_ORDER.slice(0, 4)];
  }, []);

  const anySpinning = spinningReels.some(Boolean);

  return (
    <div
      data-testid="slot-reel-board"
      aria-busy={anySpinning}
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className={`relative select-none rounded-2xl p-2 sm:p-3 border transition-colors duration-200 ${
        isFreeSpins
          ? 'border-purple-400/70 dark:border-purple-400/60 bg-gradient-to-b from-purple-950/90 via-[#140e24] to-purple-950/90'
          : anySpinning
          ? 'border-amber-400/70 dark:border-amber-400/65 bg-[#e6dfd1] dark:bg-[#0d0f14]'
          : 'border-amber-700/25 dark:border-amber-500/35 bg-[#e6dfd1] dark:bg-[#0d0f14]'
      }`}
    >
      {/* Left/Right compact 100-line rails */}
      <div className="flex items-stretch gap-1.5 sm:gap-2">
        <div
          aria-hidden="true"
          className="hidden sm:flex flex-col justify-between py-3 px-1 text-[10px] font-mono-num font-semibold text-amber-900/70 dark:text-amber-300/60 select-none"
        >
          <span>1</span>
          <span>25</span>
          <span>50</span>
          <span>75</span>
          <span>100</span>
        </div>

        {/* 5x4 Reel Grid Viewport */}
        <div className="relative flex-1 grid grid-cols-5 gap-1.5 sm:gap-2 overflow-hidden rounded-xl p-1.5 sm:p-2 bg-[#d7cebc] dark:bg-[#07080b] border border-black/10 dark:border-white/5">
          {Array.from({ length: REEL_COUNT }).map((_, reelIdx) => {
            const isSpinning = spinningReels[reelIdx];
            const isSettled = settledReels[reelIdx];
            const colSymbols = grid[reelIdx] || [];
            const isTensionReel = nearMissReelActive && isSpinning && reelIdx === REEL_COUNT - 1;

            return (
              <div
                key={reelIdx}
                data-reel-locked={isSpinning ? 'true' : 'false'}
                className={`relative h-[298px] sm:h-[378px] lg:h-[442px] overflow-hidden rounded-lg bg-[#f8f5ee] dark:bg-[#13161e] border transition-colors ${
                  isTensionReel
                    ? 'border-amber-400 ring-2 ring-amber-400/70'
                    : isSpinning
                    ? 'border-amber-500/35 dark:border-amber-400/30 pointer-events-none'
                    : 'border-black/8 dark:border-amber-500/12'
                }`}
              >
                {isSpinning ? (
                  <div
                    aria-hidden="true"
                    className="reel-spinning-strip flex flex-col gap-1.5 p-1 opacity-85 pointer-events-none select-none"
                  >
                    {Array.from({ length: ROW_COUNT + 2 }).map((__, idx) => {
                      const fakeSym = reelStripSymbols[(reelIdx * 3 + idx * 2) % reelStripSymbols.length];
                      return (
                        <div
                          key={idx}
                          className="h-[68px] sm:h-[88px] lg:h-[104px] shrink-0 flex items-center justify-center rounded-md bg-black/5 dark:bg-white/5 p-0.5 blur-[0.8px] overflow-hidden"
                        >
                          <SlotSymbolArt id={fakeSym} className="w-full h-full max-w-[138px] pointer-events-none" />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className={`grid grid-rows-4 gap-1.5 p-1 h-full ${isSettled ? 'reel-settle' : ''}`}>
                    {Array.from({ length: ROW_COUNT }).map((__, rowIdx) => {
                      const symId = colSymbols[rowIdx] || 'SPADE';
                      const winColor = winningCells.get(`${reelIdx}-${rowIdx}`);
                      const isJackpotCell = symId === 'SEVEN_JACKPOT' && Boolean(winColor);

                      return (
                        <div
                          key={rowIdx}
                          className={`relative h-[68px] sm:h-[88px] lg:h-[104px] flex items-center justify-center rounded-md p-1 overflow-hidden transition-transform duration-150 ${
                            winColor
                              ? 'bg-amber-500/15 dark:bg-amber-400/15'
                              : 'bg-white/75 dark:bg-[#191d28]'
                          }`}
                          style={
                            winColor
                              ? {
                                  boxShadow: `inset 0 0 0 2px ${winColor}`,
                                }
                              : undefined
                          }
                        >
                          <div
                            className={`w-full h-full flex items-center justify-center pointer-events-none ${
                              winColor ? 'win-symbol-active' : ''
                            } ${isJackpotCell ? 'scale-105' : ''}`}
                          >
                            <SlotSymbolArt id={symId} className="w-full h-full max-w-[138px] pointer-events-none" />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Subtle top/bottom cabinet depth shadow on each reel */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-5 bg-gradient-to-b from-black/15 dark:from-black/45 to-transparent"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-black/15 dark:from-black/45 to-transparent"
                />
              </div>
            );
          })}

          {/* SVG 100-Payline Overlay */}
          {displayedLines.length > 0 && (
            <svg
              viewBox="0 0 1000 600"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full z-10"
            >
              {displayedLines.map((line) => (
                <polyline
                  key={line.lineNumber}
                  points={line.points}
                  fill="none"
                  stroke={line.color}
                  strokeWidth={line.emphasize ? 9 : 4.5}
                  strokeOpacity={line.emphasize ? 0.95 : 0.42}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={line.emphasize ? 'payline-animated' : ''}
                />
              ))}
            </svg>
          )}

          {/* Floating Win Popup over center reels */}
          {floatingWinText && !spinningReels.some(Boolean) && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
            >
              <div className="celebration-pop px-5 py-2 rounded-2xl bg-black/80 border-2 border-amber-400 shadow-2xl">
                <span className="font-display text-2xl sm:text-3xl font-black text-amber-300 tracking-wide">
                  {floatingWinText}
                </span>
              </div>
            </div>
          )}
        </div>

        <div
          aria-hidden="true"
          className="hidden sm:flex flex-col justify-between py-3 px-1 text-[10px] font-mono-num font-semibold text-amber-900/70 dark:text-amber-300/60 select-none"
        >
          <span>{activeLines >= 1 ? 'L1' : '-'}</span>
          <span>{activeLines >= 25 ? 'L25' : '-'}</span>
          <span>{activeLines >= 50 ? 'L50' : '-'}</span>
          <span>{activeLines >= 75 ? 'L75' : '-'}</span>
          <span>{activeLines}</span>
        </div>
      </div>
    </div>
  );
};
