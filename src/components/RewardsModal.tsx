import React from 'react';
import { Clock, Gift, Ticket, X, CheckCircle2 } from 'lucide-react';
import {
  formatCoins,
  HOURLY_REFILL_COINS,
  REWARD_TASKS,
  type HourlyRefillStatus,
} from '../game/engine';

export interface TaskProgressMap {
  spin_5: number;
  win_3: number;
  mini_game_1: number;
}

interface RewardsModalProps {
  open: boolean;
  refillStatus: HourlyRefillStatus;
  taskProgress: TaskProgressMap;
  claimedTasks: Set<string>;
  bonusTickets: number;
  onClose: () => void;
  onClaimHourly: () => void;
  onClaimTask: (taskId: 'spin_5' | 'win_3' | 'mini_game_1') => void;
  onOpenWheel: () => void;
  onOpenVault: () => void;
}

export const RewardsModal: React.FC<RewardsModalProps> = ({
  open,
  refillStatus,
  taskProgress,
  claimedTasks,
  bonusTickets,
  onClose,
  onClaimHourly,
  onClaimTask,
  onOpenWheel,
  onOpenVault,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hourly Coin Refill and Tasks"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
    >
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-zinc-300 dark:border-amber-500/35 bg-white dark:bg-[#12151d] text-zinc-900 dark:text-zinc-100 shadow-2xl">
        <div className="p-6 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-amber-700 dark:text-amber-300">
                Rewards &amp; Hourly Refill
              </h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                Collect free fictive coins every hour and complete tasks for bonus tickets.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Rewards"
              className="p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Hourly Free Coin Refill Card */}
          <div className="rounded-xl p-4 border border-amber-500/40 bg-amber-50/70 dark:bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300 shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-semibold text-sm text-zinc-900 dark:text-amber-200">
                  Hourly Free Coin Refill
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-0.5">
                  +{formatCoins(HOURLY_REFILL_COINS)} Fictive Coins &amp; +1 Bonus Ticket every 60 minutes.
                </p>
                <p className="font-mono-num text-xs font-semibold text-amber-800 dark:text-amber-300 mt-1.5">
                  {refillStatus.canClaim
                    ? 'Status: Ready to claim now'
                    : `Next refill in ${refillStatus.formattedCountdown}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={!refillStatus.canClaim}
              onClick={onClaimHourly}
              className="px-4 py-2.5 rounded-xl font-bold text-xs whitespace-nowrap shrink-0 bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-500 dark:disabled:text-zinc-500 text-zinc-950 transition-colors"
            >
              {refillStatus.canClaim ? 'Claim Free Coins' : refillStatus.formattedCountdown}
            </button>
          </div>

          {/* Mini-Game Tickets Launcher */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Bonus Mini-Games
              </h3>
              <span className="text-xs font-mono-num text-amber-700 dark:text-amber-300 flex items-center gap-1">
                <Ticket className="w-3.5 h-3.5" />
                {bonusTickets} {bonusTickets === 1 ? 'Ticket' : 'Tickets'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onOpenWheel}
                className="text-left p-3.5 rounded-xl border border-zinc-200 dark:border-white/10 hover:border-amber-500/60 bg-zinc-50 dark:bg-[#191d27] transition-colors"
              >
                <div className="font-semibold text-sm text-zinc-900 dark:text-amber-200">
                  Lucky Prize Wheel
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                  Spin for coins, demo cash up to $250, or free spins.
                </p>
              </button>
              <button
                type="button"
                onClick={onOpenVault}
                className="text-left p-3.5 rounded-xl border border-zinc-200 dark:border-white/10 hover:border-amber-500/60 bg-zinc-50 dark:bg-[#191d27] transition-colors"
              >
                <div className="font-semibold text-sm text-zinc-900 dark:text-amber-200">
                  Vault Pick-a-Box
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                  Open golden safe boxes to stack cash, coins &amp; spins.
                </p>
              </button>
            </div>
          </div>

          {/* Bonus Tasks List */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Session Tasks
            </h3>
            <div className="divide-y divide-zinc-200 dark:divide-white/10 border-t border-b border-zinc-200 dark:border-white/10">
              {REWARD_TASKS.map((task) => {
                const progress = Math.min(task.goal, taskProgress[task.id]);
                const pct = Math.round((progress / task.goal) * 100);
                const isClaimed = claimedTasks.has(task.id);
                const canClaim = !isClaimed && progress >= task.goal;

                return (
                  <div key={task.id} className="py-3.5 flex items-center justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <Gift className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <span className="font-semibold text-sm truncate">{task.title}</span>
                        <span className="text-[11px] font-mono-num text-zinc-500 dark:text-zinc-400">
                          {progress}/{task.goal}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                        {task.description} · +{formatCoins(task.rewardCoins)} coins
                        {task.rewardTickets > 0 ? ` · +${task.rewardTickets} ticket` : ''}
                      </p>
                      <div className="mt-2 h-1.5 w-full rounded-full bg-zinc-200 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-amber-500 transition-transform duration-200 origin-left"
                          style={{ transform: `scaleX(${pct / 100})` }}
                        />
                      </div>
                    </div>

                    <div className="shrink-0">
                      {isClaimed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-4 h-4" />
                          Claimed
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canClaim}
                          onClick={() => onClaimTask(task.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 transition-colors"
                        >
                          {canClaim ? 'Claim' : 'Locked'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
