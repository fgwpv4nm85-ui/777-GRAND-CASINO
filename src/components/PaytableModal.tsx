import React, { useState } from 'react';
import { X } from 'lucide-react';
import { SYMBOL_LIST } from '../game/symbols';
import { getPaylineColor, PAYLINES, REEL_COUNT, ROW_COUNT } from '../game/paylines';
import { SlotSymbolArt } from './SlotSymbolArt';
import { calculateLineBetCents, formatCurrencyCents } from '../game/engine';

interface PaytableModalProps {
  open: boolean;
  betLevel: number;
  activeLines: number;
  onClose: () => void;
  onPreviewLine: (lineNumber: number) => void;
}

export const PaytableModal: React.FC<PaytableModalProps> = ({
  open,
  betLevel,
  activeLines,
  onClose,
  onPreviewLine,
}) => {
  const [tab, setTab] = useState<'symbols' | 'paylines'>('symbols');

  if (!open) return null;

  const lineBetCents = calculateLineBetCents(betLevel);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Paytable and 100 Paylines"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border border-zinc-300 dark:border-amber-500/35 bg-white dark:bg-[#12151d] text-zinc-900 dark:text-zinc-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-zinc-200 dark:border-white/10 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-amber-700 dark:text-amber-300">
              Paytable &amp; 100 Lines
            </h2>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 font-mono-num">
              Bet Level {betLevel} ({formatCurrencyCents(lineBetCents)}/line) · {activeLines} Active Lines
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-black/40">
              <button
                type="button"
                onClick={() => setTab('symbols')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === 'symbols'
                    ? 'bg-white dark:bg-amber-500 text-zinc-900 dark:text-zinc-950 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                Symbols
              </button>
              <button
                type="button"
                onClick={() => setTab('paylines')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  tab === 'paylines'
                    ? 'bg-white dark:bg-amber-500 text-zinc-900 dark:text-zinc-950 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                100 Paylines
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Paytable"
              className="p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1">
          {tab === 'symbols' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {SYMBOL_LIST.map((sym) => (
                <div
                  key={sym.id}
                  className="p-3.5 rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50/80 dark:bg-[#181c26] flex items-center gap-3"
                >
                  <div className="w-20 h-16 shrink-0 flex items-center justify-center rounded-lg bg-white dark:bg-[#0d0f14] p-1 border border-black/5 dark:border-white/5">
                    <SlotSymbolArt id={sym.id} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm truncate text-zinc-900 dark:text-amber-200">
                      {sym.name}
                    </div>
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400 line-clamp-2 mt-0.5">
                      {sym.description}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2 font-mono-num text-[11px] text-zinc-800 dark:text-zinc-200">
                      <span>5x: {sym.isJackpot ? 'JACKPOT' : `${sym.payouts[5]}x`}</span>
                      <span aria-hidden="true">·</span>
                      <span>4x: {sym.payouts[4]}x</span>
                      <span aria-hidden="true">·</span>
                      <span>3x: {sym.payouts[3]}x</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Click any payline pattern (1 to 100) to preview it live on the slot reels.
              </p>
              <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-10 gap-2">
                {PAYLINES.map((line, idx) => {
                  const lineNum = idx + 1;
                  const isActive = lineNum <= activeLines;
                  const color = getPaylineColor(lineNum);

                  return (
                    <button
                      key={lineNum}
                      type="button"
                      onClick={() => {
                        onPreviewLine(lineNum);
                        onClose();
                      }}
                      className={`p-1.5 rounded-lg border text-center transition-colors ${
                        isActive
                          ? 'border-amber-500/45 bg-amber-50/70 dark:bg-amber-500/10 hover:border-amber-400'
                          : 'border-zinc-200 dark:border-white/10 opacity-50 hover:opacity-100'
                      }`}
                    >
                      <div className="font-mono-num text-[10px] font-bold mb-1">
                        #{lineNum}
                      </div>
                      <div className="grid grid-cols-5 gap-[2px]">
                        {Array.from({ length: ROW_COUNT }).map((__, r) =>
                          Array.from({ length: REEL_COUNT }).map((___, c) => {
                            const hit = line[c] === r;
                            return (
                              <span
                                key={`${r}-${c}`}
                                className="block w-full aspect-square rounded-[1px]"
                                style={{
                                  backgroundColor: hit ? color : 'rgba(128,128,128,0.2)',
                                }}
                              />
                            );
                          })
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
