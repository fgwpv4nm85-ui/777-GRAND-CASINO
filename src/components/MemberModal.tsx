import React, { useEffect, useState } from 'react';
import { LogIn, LogOut, Trophy, User, X, RefreshCw } from 'lucide-react';
import { fetchLeaderboard, type LeaderboardEntry, type MemberProfileState } from '../firebase/store';
import { formatCoins, formatCurrencyCents, INITIAL_CASH_CENTS } from '../game/engine';

interface MemberModalProps {
  open: boolean;
  isSignedIn: boolean;
  userEmail: string | null;
  profile: MemberProfileState;
  authError: string | null;
  authLoading: boolean;
  onClose: () => void;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onResetDemoCash: () => void;
}

export const MemberModal: React.FC<MemberModalProps> = ({
  open,
  isSignedIn,
  userEmail,
  profile,
  authError,
  authLoading,
  onClose,
  onSignInGoogle,
  onSignOut,
  onResetDemoCash,
}) => {
  const [tab, setTab] = useState<'account' | 'leaderboard'>('account');
  const [leaders, setLeaders] = useState<LeaderboardEntry[]>([]);
  const [loadingLeaders, setLoadingLeaders] = useState(false);

  useEffect(() => {
    if (!open || tab !== 'leaderboard' || !isSignedIn) return;
    let cancelled = false;
    setLoadingLeaders(true);
    fetchLeaderboard()
      .then((rows) => {
        if (!cancelled) setLeaders(rows);
      })
      .catch(() => {
        if (!cancelled) setLeaders([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingLeaders(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, tab, isSignedIn]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Member Account and Leaderboard"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
    >
      <div className="w-full max-w-lg rounded-2xl border border-zinc-300 dark:border-amber-500/35 bg-white dark:bg-[#12151d] text-zinc-900 dark:text-zinc-100 shadow-2xl overflow-hidden">
        <div className="p-5 border-b border-zinc-200 dark:border-white/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <User className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <h2 className="font-display text-xl font-bold text-amber-700 dark:text-amber-300">
              Member Club
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Member Account"
            className="p-2 rounded-lg text-zinc-500 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-4 flex items-center gap-1">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-black/40">
            <button
              type="button"
              onClick={() => setTab('account')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'account'
                  ? 'bg-white dark:bg-amber-500 text-zinc-900 dark:text-zinc-950 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Account &amp; Wallets
            </button>
            <button
              type="button"
              onClick={() => setTab('leaderboard')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'leaderboard'
                  ? 'bg-white dark:bg-amber-500 text-zinc-900 dark:text-zinc-950 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Leaderboard
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {tab === 'account' ? (
            <>
              {isSignedIn ? (
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-zinc-200 dark:border-white/10">
                  <div className="min-w-0">
                    <div className="font-semibold text-base truncate">{profile.displayName}</div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      {userEmail || 'Verified Member · Synced to cloud'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-zinc-300 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-500/35 space-y-3">
                  <div>
                    <div className="font-semibold text-sm text-zinc-900 dark:text-amber-200">
                      Sign in to save your member progress
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 mt-1">
                      Guest play saves automatically on this device. Sign in with Google to sync both wallets, hourly refill timers, and leaderboard scores across sessions.
                    </p>
                  </div>
                  {authError && (
                    <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{authError}</p>
                  )}
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={onSignInGoogle}
                    className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl font-bold text-sm bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-zinc-950 transition-colors"
                  >
                    <LogIn className="w-4 h-4" />
                    {authLoading ? 'Signing In...' : 'Sign In with Google'}
                  </button>
                </div>
              )}

              {/* Wallet Summary */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#181c26] border border-zinc-200 dark:border-white/10">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Virtual Cash Wallet
                  </div>
                  <div className="font-mono-num text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {formatCurrencyCents(profile.cashBalanceCents)}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                    Simulated · No real money
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-[#181c26] border border-zinc-200 dark:border-white/10">
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Fictive Coins Wallet
                  </div>
                  <div className="font-mono-num text-lg font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                    {formatCoins(profile.fictiveCoins)}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                    Refilled free every hour
                  </div>
                </div>
              </div>

              {/* Member Stats */}
              <div className="grid grid-cols-3 gap-2 text-center py-3 px-2 rounded-xl bg-zinc-100/80 dark:bg-black/30">
                <div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Total Spins</div>
                  <div className="font-mono-num text-sm font-bold">{profile.totalSpins}</div>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Biggest Win</div>
                  <div className="font-mono-num text-sm font-bold text-amber-700 dark:text-amber-300">
                    {formatCurrencyCents(profile.biggestWinCents)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Bonus Tickets</div>
                  <div className="font-mono-num text-sm font-bold">{profile.bonusTickets}</div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-200 dark:border-white/10">
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  For entertainment only. Virtual Cash carries zero real-world monetary value.
                </p>
                <button
                  type="button"
                  onClick={onResetDemoCash}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-zinc-300 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10 whitespace-nowrap shrink-0 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Top Up {formatCurrencyCents(INITIAL_CASH_CENTS, false)}
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-3 min-h-[220px]">
              {!isSignedIn ? (
                <div className="py-10 text-center space-y-2">
                  <Trophy className="w-8 h-8 text-amber-500 mx-auto" />
                  <p className="text-sm font-semibold">Sign in to view the Member Leaderboard</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Only signed-in members appear on the global high-win table.
                  </p>
                </div>
              ) : loadingLeaders ? (
                <p className="py-10 text-center text-xs text-zinc-500">Loading leaderboard...</p>
              ) : leaders.length === 0 ? (
                <p className="py-10 text-center text-xs text-zinc-500">
                  Spin to set the first member high score.
                </p>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-white/10">
                  {leaders.map((entry, idx) => (
                    <div key={entry.uid} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 text-center font-mono-num text-xs font-bold text-amber-600 dark:text-amber-400">
                          {idx + 1}
                        </span>
                        <span className="text-sm font-medium truncate">{entry.displayName}</span>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-num text-sm font-bold text-emerald-700 dark:text-emerald-400">
                          {formatCurrencyCents(entry.biggestWinCents)}
                        </div>
                        <div className="font-mono-num text-[11px] text-zinc-500 dark:text-zinc-400">
                          {entry.totalSpins} spins
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
