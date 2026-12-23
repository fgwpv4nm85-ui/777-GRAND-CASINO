import React, { useState } from 'react';
import { Lock, Gift, X, Ticket } from 'lucide-react';
import {
  formatCoins,
  formatCurrencyCents,
  generateVaultBoard,
  type VaultBoxReward,
} from '../game/engine';
import { audioEngine } from '../utils/sound';

interface VaultBonusModalProps {
  open: boolean;
  bonusTickets: number;
  onClose: () => void;
  onConsumeTicket: () => boolean;
  onAwardVaultTotals: (totals: { coins: number; cashCents: number; spins: number }) => void;
}

const VAULT_BG = '/src/assets/images/vault_bonus_bg_1798014048802.jpg';

export const VaultBonusModal: React.FC<VaultBonusModalProps> = ({
  open,
  bonusTickets,
  onClose,
  onConsumeTicket,
  onAwardVaultTotals,
}) => {
  const [active, setActive] = useState(false);
  const [board, setBoard] = useState<VaultBoxReward[]>(() => generateVaultBoard());
  const [opened, setOpened] = useState<Set<number>>(new Set());
  const [ended, setEnded] = useState(false);
  const [totals, setTotals] = useState({ coins: 0, cashCents: 0, spins: 0 });

  if (!open) return null;

  const startRound = () => {
    if (!onConsumeTicket()) return;
    audioEngine.playBonusTrigger();
    setBoard(generateVaultBoard());
    setOpened(new Set());
    setEnded(false);
    setTotals({ coins: 0, cashCents: 0, spins: 0 });
    setActive(true);
  };

  const handlePickBox = (box: VaultBoxReward) => {
    if (!active || ended || opened.has(box.index)) return;
    const nextOpened = new Set(opened);
    nextOpened.add(box.index);
    setOpened(nextOpened);

    if (box.type === 'lock') {
      audioEngine.playVaultOpen(true);
      setEnded(true);
      setActive(false);
      if (totals.coins > 0 || totals.cashCents > 0 || totals.spins > 0) {
        onAwardVaultTotals(totals);
      }
      return;
    }

    audioEngine.playVaultOpen(false);
    const nextTotals = {
      coins: totals.coins + (box.type === 'coins' ? box.value : 0),
      cashCents: totals.cashCents + (box.type === 'cash' ? box.value : 0),
      spins: totals.spins + (box.type === 'spins' ? box.value : 0),
    };
    setTotals(nextTotals);

    // Check if all 7 reward boxes have been found
    const rewardCount = board.filter((b) => b.type !== 'lock').length;
    const openedRewards = [...nextOpened].filter((i) => board[i].type !== 'lock').length;
    if (openedRewards >= rewardCount) {
      audioEngine.playJackpotFanfare();
      setEnded(true);
      setActive(false);
      onAwardVaultTotals(nextTotals);
    }
  };

  const handleClose = () => {
    if (active && !ended && (totals.coins > 0 || totals.cashCents > 0 || totals.spins > 0)) {
      onAwardVaultTotals(totals);
    }
    setActive(false);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Vault Pick-a-Box Mini-Game"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
    >
      <div className="relative w-full max-w-xl rounded-2xl overflow-hidden border border-amber-500/40 bg-[#101217] text-zinc-100 shadow-2xl">
        <img
          src={VAULT_BG}
          alt=""
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/75 via-black/60 to-black/90" />

        <div className="relative p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-amber-300 tracking-wide">
                Vault Pick-a-Box
              </h2>
              <p className="text-xs text-zinc-300 mt-1 flex items-center gap-1.5">
                <Ticket className="w-3.5 h-3.5 text-amber-400" />
                <span className="font-mono-num">{bonusTickets}</span> Bonus {bonusTickets === 1 ? 'Ticket' : 'Tickets'} available · Keep opening boxes until a Lock appears
              </p>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close Vault Pick-a-Box"
              className="p-2 rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Running prize haul */}
          <div className="grid grid-cols-3 gap-2 text-center py-2.5 px-3 rounded-xl bg-black/50 border border-amber-500/25">
            <div>
              <div className="text-[11px] text-zinc-400">Coins Won</div>
              <div className="font-mono-num text-base font-bold text-amber-300">{formatCoins(totals.coins)}</div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-400">Demo Cash</div>
              <div className="font-mono-num text-base font-bold text-emerald-400">{formatCurrencyCents(totals.cashCents)}</div>
            </div>
            <div>
              <div className="text-[11px] text-zinc-400">Free Spins</div>
              <div className="font-mono-num text-base font-bold text-purple-300">{totals.spins}</div>
            </div>
          </div>

          {/* 3x3 Safe Deposit Box Grid */}
          <div className="grid grid-cols-3 gap-2.5">
            {board.map((box) => {
              const isOpen = opened.has(box.index) || ended;
              const isPicked = opened.has(box.index);

              return (
                <button
                  key={box.index}
                  type="button"
                  disabled={!active || ended || isPicked}
                  onClick={() => handlePickBox(box)}
                  className={`h-24 rounded-xl border flex flex-col items-center justify-center p-2 transition-transform duration-150 ${
                    isOpen
                      ? box.type === 'lock'
                        ? 'bg-rose-950/85 border-rose-500/60 text-rose-200'
                        : 'bg-emerald-950/80 border-amber-400/70 text-amber-200'
                      : active
                      ? 'bg-[#1f232e]/90 border-amber-500/50 hover:scale-[1.03] hover:border-amber-300 text-amber-300 cursor-pointer'
                      : 'bg-[#181b24]/75 border-white/10 text-zinc-500 cursor-not-allowed'
                  } ${isPicked ? 'ring-2 ring-amber-400/60' : ''}`}
                >
                  {isOpen ? (
                    <>
                      {box.type === 'lock' ? (
                        <Lock className="w-5 h-5 text-rose-400 mb-1" />
                      ) : (
                        <Gift className="w-5 h-5 text-amber-300 mb-1" />
                      )}
                      <span className="text-xs font-bold leading-tight text-center">{box.label}</span>
                    </>
                  ) : (
                    <>
                      <span className="font-display text-lg font-bold">#{box.index + 1}</span>
                      <span className="text-[11px] text-zinc-400">Open Vault</span>
                    </>
                  )}
                </button>
              );
            })}
          </div>

          {ended && (
            <p className="text-center text-sm font-medium text-amber-200">
              Vault round complete! All collected prizes have been added to your wallet.
            </p>
          )}

          <div className="flex items-center justify-center gap-3">
            {!active && (
              <button
                type="button"
                onClick={startRound}
                disabled={bonusTickets <= 0}
                className="flex-1 py-3 px-5 rounded-xl font-bold text-sm bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-700 disabled:text-zinc-400 text-zinc-950 transition-colors whitespace-nowrap"
              >
                {bonusTickets > 0 ? (ended ? 'Play Again (1 Ticket)' : 'Unlock Vault (1 Ticket)') : 'No Tickets Left'}
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              className="py-3 px-5 rounded-xl font-semibold text-sm border border-white/15 hover:bg-white/10 text-zinc-200 transition-colors whitespace-nowrap"
            >
              {active ? 'Cash Out & Exit' : 'Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
