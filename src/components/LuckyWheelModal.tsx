import React, { useEffect, useRef, useState } from 'react';
import { X, Ticket } from 'lucide-react';
import { LUCKY_WHEEL_SLICES, type WheelSlice } from '../game/engine';
import { audioEngine } from '../utils/sound';

interface LuckyWheelModalProps {
  open: boolean;
  bonusTickets: number;
  onClose: () => void;
  onConsumeTicket: () => boolean;
  onAwardPrize: (slice: WheelSlice) => void;
}

const WHEEL_BG = '/src/assets/images/lucky_wheel_bg_1798014048186.jpg';

export const LuckyWheelModal: React.FC<LuckyWheelModalProps> = ({
  open,
  bonusTickets,
  onClose,
  onConsumeTicket,
  onAwardPrize,
}) => {
  const [rotationDeg, setRotationDeg] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [wonSlice, setWonSlice] = useState<WheelSlice | null>(null);
  const tickTimerRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (tickTimerRef.current) window.clearInterval(tickTimerRef.current);
      if (finishTimerRef.current) window.clearTimeout(finishTimerRef.current);
    };
  }, []);

  if (!open) return null;

  const sliceAngle = 360 / LUCKY_WHEEL_SLICES.length;

  const handleSpinWheel = () => {
    if (spinning) return;
    const ok = onConsumeTicket();
    if (!ok) return;

    setWonSlice(null);
    setSpinning(true);
    audioEngine.playClick();

    const targetIndex = Math.floor(Math.random() * LUCKY_WHEEL_SLICES.length);
    const chosenSlice = LUCKY_WHEEL_SLICES[targetIndex];
    // Align target slice center under top pointer (0 deg)
    const sliceCenterDeg = targetIndex * sliceAngle + sliceAngle / 2;
    const currentNormalized = ((rotationDeg % 360) + 360) % 360;
    const neededMod = (360 - sliceCenterDeg - currentNormalized + 720) % 360;
    const totalDelta = 360 * 5 + neededMod;

    setRotationDeg((prev) => prev + totalDelta);

    let tickCount = 0;
    if (tickTimerRef.current) window.clearInterval(tickTimerRef.current);
    tickTimerRef.current = window.setInterval(() => {
      tickCount++;
      audioEngine.playWheelTick();
      if (tickCount > 24 && tickTimerRef.current) {
        window.clearInterval(tickTimerRef.current);
        tickTimerRef.current = null;
      }
    }, 135);

    finishTimerRef.current = window.setTimeout(() => {
      if (tickTimerRef.current) {
        window.clearInterval(tickTimerRef.current);
        tickTimerRef.current = null;
      }
      setSpinning(false);
      setWonSlice(chosenSlice);
      audioEngine.playWinBig();
      onAwardPrize(chosenSlice);
    }, 3700);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Lucky Prize Wheel Mini-Game"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
    >
      <div className="relative w-full max-w-lg rounded-2xl overflow-hidden border border-amber-500/40 bg-[#12141b] text-zinc-100 shadow-2xl">
        {/* Background texture */}
        <img
          src={WHEEL_BG}
          alt=""
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-20"
        />
        <div className="relative p-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-amber-300 tracking-wide">
                Lucky Prize Wheel
              </h2>
              <p className="text-xs text-zinc-300 mt-1 flex items-center gap-1.5">
                <Ticket className="w-3.5 h-3.5 text-amber-400" />
                <span className="font-mono-num">{bonusTickets}</span> Bonus {bonusTickets === 1 ? 'Ticket' : 'Tickets'} available
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Lucky Prize Wheel"
              className="p-2 rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Wheel container */}
          <div className="relative mx-auto w-72 h-72 sm:w-80 sm:h-80 flex items-center justify-center">
            {/* Pointer at top */}
            <div
              aria-hidden="true"
              className="absolute -top-2 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-t-[24px] border-t-amber-300 drop-shadow"
            />
            <div
              className="w-full h-full rounded-full border-4 border-amber-400 shadow-xl overflow-hidden"
              style={{
                transform: `rotate(${rotationDeg}deg)`,
                transition: spinning ? 'transform 3.65s cubic-bezier(0.12, 0.85, 0.14, 1)' : 'none',
              }}
            >
              <svg viewBox="0 0 300 300" className="w-full h-full">
                {LUCKY_WHEEL_SLICES.map((slice, idx) => {
                  const startAngle = (idx * sliceAngle - 90) * (Math.PI / 180);
                  const endAngle = ((idx + 1) * sliceAngle - 90) * (Math.PI / 180);
                  const x1 = 150 + 148 * Math.cos(startAngle);
                  const y1 = 150 + 148 * Math.sin(startAngle);
                  const x2 = 150 + 148 * Math.cos(endAngle);
                  const y2 = 150 + 148 * Math.sin(endAngle);
                  const midAngle = idx * sliceAngle + sliceAngle / 2;

                  return (
                    <g key={slice.id}>
                      <path
                        d={`M150,150 L${x1},${y1} A148,148 0 0,1 ${x2},${y2} Z`}
                        fill={slice.color}
                        stroke="#FDE68A"
                        strokeWidth="2"
                      />
                      <g transform={`translate(150, 150) rotate(${midAngle})`}>
                        <text
                          x="0"
                          y="-94"
                          textAnchor="middle"
                          fill="#FEF08A"
                          style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 800, fontSize: '15px' }}
                        >
                          {slice.label}
                        </text>
                        <text
                          x="0"
                          y="-78"
                          textAnchor="middle"
                          fill="#E4E4E7"
                          style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 600, fontSize: '10px', letterSpacing: '1px' }}
                        >
                          {slice.sublabel}
                        </text>
                      </g>
                    </g>
                  );
                })}
                <circle cx="150" cy="150" r="28" fill="#090A0D" stroke="#FDE047" strokeWidth="4" />
                <text
                  x="150"
                  y="155"
                  textAnchor="middle"
                  fill="#FDE047"
                  style={{ fontFamily: 'Cinzel, serif', fontWeight: 800, fontSize: '13px' }}
                >
                  777
                </text>
              </svg>
            </div>
          </div>

          {wonSlice && (
            <div className="celebration-pop text-center py-3 px-4 rounded-xl bg-amber-500/15 border border-amber-400/50">
              <p className="text-xs text-amber-200">Prize Awarded</p>
              <p className="font-display text-2xl font-bold text-amber-300 mt-0.5">
                {wonSlice.label} {wonSlice.sublabel}
              </p>
            </div>
          )}

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleSpinWheel}
              disabled={spinning || bonusTickets <= 0}
              className="flex-1 py-3 px-5 rounded-xl font-bold text-sm bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-700 disabled:text-zinc-400 text-zinc-950 transition-colors whitespace-nowrap"
            >
              {spinning ? 'Spinning Wheel...' : bonusTickets > 0 ? 'Spin Wheel (1 Ticket)' : 'No Tickets Left'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="py-3 px-5 rounded-xl font-semibold text-sm border border-white/15 hover:bg-white/10 text-zinc-200 transition-colors whitespace-nowrap"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
