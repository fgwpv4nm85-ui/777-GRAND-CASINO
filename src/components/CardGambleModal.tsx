import React, { useState } from 'react';
import { X } from 'lucide-react';
import {
  drawGambleCard,
  formatAmountForWallet,
  resolveGambleGuess,
  type GambleCard,
  type WalletMode,
} from '../game/engine';
import { audioEngine } from '../utils/sound';

interface CardGambleModalProps {
  open: boolean;
  initialAmount: number;
  walletMode: WalletMode;
  onClose: (finalAmount: number) => void;
}

const SUIT_SYMBOL: Record<GambleCard['suit'], string> = {
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  spades: '♠',
};

const MAX_DOUBLES = 4;

export const CardGambleModal: React.FC<CardGambleModalProps> = ({
  open,
  initialAmount,
  walletMode,
  onClose,
}) => {
  const [stake, setStake] = useState<number>(initialAmount);
  const [doublesDone, setDoublesDone] = useState<number>(0);
  const [card, setCard] = useState<GambleCard | null>(null);
  const [outcome, setOutcome] = useState<'idle' | 'won' | 'lost' | 'maxed'>('idle');
  const [history, setHistory] = useState<GambleCard[]>([]);

  const settledRef = React.useRef<boolean>(false);

  // Reset cleanly whenever reopened with a new win
  React.useEffect(() => {
    if (open) {
      settledRef.current = false;
      setStake(initialAmount);
      setDoublesDone(0);
      setCard(null);
      setOutcome('idle');
      setHistory([]);
    }
  }, [open, initialAmount]);

  if (!open) return null;

  const handleGuess = (guess: 'red' | 'black') => {
    if (settledRef.current || outcome === 'lost' || outcome === 'maxed' || stake <= 0) return;
    audioEngine.playCardFlip();
    const nextCard = drawGambleCard();
    const res = resolveGambleGuess(guess, nextCard, stake);
    setCard(nextCard);
    setHistory((prev) => [nextCard, ...prev].slice(0, 6));

    if (res.won) {
      audioEngine.playCardWin();
      setStake(res.nextAmount);
      const nextCount = doublesDone + 1;
      setDoublesDone(nextCount);
      setOutcome(nextCount >= MAX_DOUBLES ? 'maxed' : 'won');
    } else {
      audioEngine.playCardLose();
      setStake(0);
      setOutcome('lost');
    }
  };

  const handleCollect = () => {
    if (settledRef.current) return;
    settledRef.current = true;
    audioEngine.playCoinClaim();
    onClose(stake);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Double or Nothing Card Gamble"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
    >
      <div className="w-full max-w-md rounded-2xl border border-amber-500/45 bg-[#11131a] text-zinc-100 shadow-2xl overflow-hidden">
        <div className="p-5 border-b border-white/10 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-amber-300">
              Double or Nothing
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Guess Red or Black to double your win (up to {MAX_DOUBLES}× streak).
            </p>
          </div>
          <button
            type="button"
            onClick={handleCollect}
            aria-label="Collect and close gamble"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Current Stake vs Next Win */}
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="p-3 rounded-xl bg-black/40 border border-white/10">
              <div className="text-[11px] text-zinc-400">Current Stake</div>
              <div className="font-mono-num text-lg font-bold text-amber-300">
                {formatAmountForWallet(stake, walletMode)}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-black/40 border border-white/10">
              <div className="text-[11px] text-zinc-400">Next Win (2×)</div>
              <div className="font-mono-num text-lg font-bold text-emerald-400">
                {outcome === 'lost'
                  ? formatAmountForWallet(0, walletMode)
                  : formatAmountForWallet(stake * 2, walletMode)}
              </div>
            </div>
          </div>

          {/* Playing Card Showcase */}
          <div className="flex flex-col items-center justify-center py-2">
            {card ? (
              <div
                className={`celebration-pop w-32 h-44 rounded-2xl bg-white border-4 flex flex-col items-center justify-between p-3 shadow-xl ${
                  card.color === 'red'
                    ? 'border-rose-500 text-rose-600'
                    : 'border-zinc-700 text-zinc-900'
                }`}
              >
                <div className="self-start font-mono-num text-lg font-bold leading-none">
                  {card.rank}
                </div>
                <div className="text-5xl leading-none">{SUIT_SYMBOL[card.suit]}</div>
                <div className="self-end font-mono-num text-lg font-bold leading-none rotate-180">
                  {card.rank}
                </div>
              </div>
            ) : (
              <div className="w-32 h-44 rounded-2xl border-4 border-amber-400 bg-gradient-to-br from-[#2a1d0a] via-[#13151d] to-[#2a1d0a] flex items-center justify-center shadow-xl">
                <span className="font-display text-2xl font-black text-amber-300 tracking-widest">
                  777
                </span>
              </div>
            )}

            <p className="mt-3 text-xs font-semibold text-center text-zinc-300">
              {outcome === 'won' && `Matched! Stake doubled (${doublesDone}/${MAX_DOUBLES} streak).`}
              {outcome === 'maxed' && 'Maximum 4× streak reached! Collect your prize.'}
              {outcome === 'lost' && 'Missed the color — better luck next spin.'}
              {outcome === 'idle' && 'Choose Red or Black to draw the card.'}
            </p>
          </div>

          {/* Previous Draws Strip */}
          {history.length > 0 && (
            <div className="flex items-center justify-center gap-2">
              {history.map((c, idx) => (
                <span
                  key={idx}
                  className={`w-8 h-10 rounded-md bg-white flex items-center justify-center text-xs font-bold border ${
                    c.color === 'red'
                      ? 'text-rose-600 border-rose-300'
                      : 'text-zinc-900 border-zinc-400'
                  }`}
                >
                  {c.rank}
                  {SUIT_SYMBOL[c.suit]}
                </span>
              ))}
            </div>
          )}

          {/* Action Buttons */}
          {outcome === 'lost' || outcome === 'maxed' ? (
            <button
              type="button"
              onClick={handleCollect}
              className="w-full py-3 rounded-xl font-bold text-sm bg-amber-500 hover:bg-amber-400 text-zinc-950 transition-colors"
            >
              {outcome === 'maxed'
                ? `Collect ${formatAmountForWallet(stake, walletMode)}`
                : 'Return to Slot'}
            </button>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleGuess('red')}
                  className="py-3 rounded-xl font-bold text-sm bg-rose-600 hover:bg-rose-500 text-white border border-rose-400 transition-colors"
                >
                  ♥ ♦ Red (2×)
                </button>
                <button
                  type="button"
                  onClick={() => handleGuess('black')}
                  className="py-3 rounded-xl font-bold text-sm bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-500 transition-colors"
                >
                  ♠ ♣ Black (2×)
                </button>
              </div>
              <button
                type="button"
                onClick={handleCollect}
                className="w-full py-2.5 rounded-xl font-semibold text-xs border border-amber-400/50 text-amber-200 hover:bg-amber-500/15 transition-colors"
              >
                Collect {formatAmountForWallet(stake, walletMode)}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
