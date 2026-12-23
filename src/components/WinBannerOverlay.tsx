import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  formatAmountForWallet,
  MEGA_WIN_AUTO_COLLECT_MS,
  shouldAutoCollectWin,
  type WalletMode,
  type WinTier,
} from '../game/engine';

interface WinBannerOverlayProps {
  tier: WinTier;
  amount: number;
  walletMode: WalletMode;
  autoCollectMega: boolean;
  onToggleAutoCollectMega: () => void;
  onDismiss: (autoCollected: boolean) => void;
}

export const WinBannerOverlay: React.FC<WinBannerOverlayProps> = ({
  tier,
  amount,
  walletMode,
  autoCollectMega,
  onToggleAutoCollectMega,
  onDismiss,
}) => {
  const isAutoCollecting = shouldAutoCollectWin(tier, autoCollectMega);
  const [remainingMs, setRemainingMs] = useState<number>(MEGA_WIN_AUTO_COLLECT_MS);
  const dismissedRef = useRef<boolean>(false);

  const triggerDismiss = useCallback(
    (autoCollected: boolean) => {
      if (dismissedRef.current) return;
      dismissedRef.current = true;
      onDismiss(autoCollected);
    },
    [onDismiss]
  );

  // Reset guard and countdown whenever a new banner opens or auto-collect setting changes
  useEffect(() => {
    if (tier === 'none' || tier === 'small') {
      dismissedRef.current = false;
      setRemainingMs(MEGA_WIN_AUTO_COLLECT_MS);
      return;
    }
    dismissedRef.current = false;
    setRemainingMs(MEGA_WIN_AUTO_COLLECT_MS);

    if (!isAutoCollecting) return;

    const startMs = Date.now();
    const tickId = window.setInterval(() => {
      const elapsed = Date.now() - startMs;
      const nextRemaining = Math.max(0, MEGA_WIN_AUTO_COLLECT_MS - elapsed);
      setRemainingMs(nextRemaining);
      if (nextRemaining === 0) {
        window.clearInterval(tickId);
        triggerDismiss(true);
      }
    }, 50);

    return () => {
      window.clearInterval(tickId);
    };
  }, [tier, amount, isAutoCollecting, triggerDismiss]);

  if (tier === 'none' || tier === 'small') return null;

  const title =
    tier === 'jackpot'
      ? '777777777 GRAND JACKPOT'
      : tier === 'mega'
      ? 'MEGA WIN'
      : 'BIG WIN';

  const subtitle =
    tier === 'jackpot'
      ? 'Five Super Sevens aligned on an active payline!'
      : tier === 'mega'
      ? 'Spectacular multi-line payout!'
      : 'Great hit on the reels!';

  const progressPct = Math.max(0, Math.min(100, (remainingMs / MEGA_WIN_AUTO_COLLECT_MS) * 100));
  const secondsLeft = Math.max(1, Math.ceil(remainingMs / 1000));

  return (
    <div
      role="status"
      aria-live="assertive"
      onClick={() => triggerDismiss(false)}
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/55 cursor-pointer"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`celebration-pop max-w-md w-full rounded-3xl p-8 text-center border-2 shadow-2xl space-y-3 select-none ${
          tier === 'jackpot'
            ? 'bg-gradient-to-b from-rose-950 via-[#2a0612] to-black border-amber-300'
            : tier === 'mega'
            ? 'bg-gradient-to-b from-amber-950 via-[#1f1305] to-black border-amber-400'
            : 'bg-gradient-to-b from-emerald-950 via-[#071f18] to-black border-emerald-400'
        }`}
      >
        <h2 className="font-display text-3xl sm:text-4xl font-black tracking-wide text-amber-300">
          {title}
        </h2>
        <p className="text-sm text-zinc-200">{subtitle}</p>
        <div className="font-mono-num text-3xl sm:text-4xl font-extrabold text-white py-2 tabular-nums">
          {formatAmountForWallet(amount, walletMode)}
        </div>

        {tier === 'mega' && (
          <div className="space-y-2 pt-1">
            {isAutoCollecting && (
              <div className="space-y-1.5" data-testid="mega-autocollect-bar">
                <div className="h-1.5 w-full rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-[width] duration-75 ease-linear"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <p className="text-xs font-mono-num text-amber-200">
                  Auto-collecting in {secondsLeft}s…
                </p>
              </div>
            )}
            <label className="inline-flex items-center justify-center gap-2 text-xs text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={autoCollectMega}
                onChange={onToggleAutoCollectMega}
                className="accent-amber-400 w-3.5 h-3.5 cursor-pointer"
              />
              Auto-Collect Mega Win
            </label>
          </div>
        )}

        <div>
          <button
            type="button"
            onClick={() => triggerDismiss(false)}
            className="mt-2 px-6 py-2.5 rounded-xl font-bold text-sm bg-amber-400 hover:bg-amber-300 text-zinc-950 transition-colors"
          >
            Collect &amp; Continue
          </button>
        </div>
      </div>
    </div>
  );
};
