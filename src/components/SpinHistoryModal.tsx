import React, { useMemo, useState } from 'react';
import { History, X } from 'lucide-react';
import { formatAmountForWallet, type SpinHistoryRecord } from '../game/engine';

interface SpinHistoryModalProps {
  open: boolean;
  records: SpinHistoryRecord[];
  onClose: () => void;
}

type HistoryFilter = 'all' | 'wins' | 'big' | 'free';

export const SpinHistoryModal: React.FC<SpinHistoryModalProps> = ({ open, records, onClose }) => {
  const [filter, setFilter] = useState<HistoryFilter>('all');

  const filtered = useMemo(() => {
    if (filter === 'wins') return records.filter((r) => r.totalWinCents > 0);
    if (filter === 'big') {
      return records.filter((r) => r.tier === 'big' || r.tier === 'mega' || r.tier === 'jackpot');
    }
    if (filter === 'free') return records.filter((r) => r.isFreeSpin || r.freeSpinsAwarded > 0);
    return records;
  }, [records, filter]);

  const stats = useMemo(() => {
    const total = records.length;
    const wins = records.filter((r) => r.totalWinCents > 0).length;
    const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
    return { total, wins, winRate };
  }, [records]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Personal Spin History"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
    >
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl border border-zinc-300 dark:border-amber-500/35 bg-white dark:bg-[#12151d] text-zinc-900 dark:text-zinc-100 shadow-2xl overflow-hidden">
        <div className="p-5 border-b border-zinc-200 dark:border-white/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <History className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <div>
              <h2 className="font-display text-xl font-bold text-amber-700 dark:text-amber-300">
                Spin History
              </h2>
              <p className="text-xs font-mono-num text-zinc-600 dark:text-zinc-400">
                {stats.total} spins · {stats.wins} wins ({stats.winRate}% hit rate)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Spin History"
            className="p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Segmented Control */}
        <div className="px-5 pt-4">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-black/40">
            {(
              [
                ['all', 'All'],
                ['wins', 'Wins'],
                ['big', 'Big Wins'],
                ['free', 'Free Spins'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  filter === key
                    ? 'bg-white dark:bg-amber-500 text-zinc-900 dark:text-zinc-950 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
              No spins recorded for this filter yet. Spin the reels to populate your log.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 dark:divide-white/10 border-t border-b border-zinc-200 dark:border-white/10">
              {filtered.map((row) => {
                const time = new Date(row.timestampMs).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                });
                const isWin = row.totalWinCents > 0;
                return (
                  <div
                    key={row.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-[11px] text-zinc-500 dark:text-zinc-400">
                          {time}
                        </span>
                        <span className="font-semibold">
                          {row.activeLines} Lines · Bet {row.betLevel}
                        </span>
                        {row.isFreeSpin && (
                          <span className="text-[11px] font-semibold text-purple-700 dark:text-purple-300">
                            Free Spin
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                        Wager {formatAmountForWallet(row.totalBetCents, row.walletMode)}
                        {row.lineWinCount > 0 ? ` · ${row.lineWinCount} winning lines` : ''}
                        {row.tier === 'jackpot' ? ' · GRAND JACKPOT' : ''}
                      </div>
                    </div>
                    <div
                      className={`font-mono-num font-bold shrink-0 ${
                        row.tier === 'jackpot'
                          ? 'text-amber-600 dark:text-amber-300'
                          : isWin
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-zinc-500 dark:text-zinc-500'
                      }`}
                    >
                      {isWin
                        ? `+${formatAmountForWallet(row.totalWinCents, row.walletMode)}`
                        : '—'}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
