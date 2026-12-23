import React from 'react';
import type { SymbolId } from '../game/symbols';

interface SlotSymbolArtProps {
  id: SymbolId;
  className?: string;
}

/**
 * Bespoke colorful vector slot symbols crafted for razor-sharp rendering on both dark and light themes.
 * Includes the flagship 777777777 Jackpot emblem, Crimson 777, Royal Wild, Scatter Bonus, Wheel Trigger,
 * Blue Diamond, Imperial Crown, Emerald Bar, Liberty Bell, Neon Star, Ruby Cherries, and Royal Spade.
 */
export const SlotSymbolArt: React.FC<SlotSymbolArtProps> = ({ id, className = 'w-full h-full' }) => {
  switch (id) {
    case 'SEVEN_JACKPOT':
      return (
        <svg viewBox="0 0 140 104" className={className} aria-label="777777777 Grand Jackpot">
          <defs>
            <linearGradient id="sj-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#4C0519" />
              <stop offset="50%" stopColor="#9F1239" />
              <stop offset="100%" stopColor="#881337" />
            </linearGradient>
            <linearGradient id="sj-gold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="48%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
            <linearGradient id="sj-rim" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="50%" stopColor="#F43F5E" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <rect x="4" y="6" width="132" height="92" rx="14" fill="url(#sj-bg)" stroke="url(#sj-rim)" strokeWidth="4" />
          <rect x="10" y="12" width="120" height="80" rx="10" fill="none" stroke="#FDE047" strokeOpacity="0.45" strokeWidth="1.5" />
          {/* Top crown gem */}
          <path d="M59 25 L64.5 16 L70 22 L75.5 16 L81 25 Z" fill="url(#sj-gold)" stroke="#451A03" strokeWidth="1.5" />
          {/* 777777777 stacked rows for instant legibility */}
          <text
            x="70"
            y="48"
            textAnchor="middle"
            fill="url(#sj-gold)"
            stroke="#450A0A"
            strokeWidth="2.5"
            style={{ fontFamily: 'Cinzel, serif', fontWeight: 900, fontSize: '21px', letterSpacing: '1px', paintOrder: 'stroke fill' }}
          >
            777777
          </text>
          <text
            x="70"
            y="71"
            textAnchor="middle"
            fill="#FEF08A"
            stroke="#450A0A"
            strokeWidth="2.5"
            style={{ fontFamily: 'Cinzel, serif', fontWeight: 900, fontSize: '23px', letterSpacing: '2px', paintOrder: 'stroke fill' }}
          >
            777
          </text>
          <rect x="25" y="78" width="90" height="14" rx="4" fill="#1C060B" stroke="#F59E0B" strokeWidth="1" />
          <text
            x="70"
            y="88.5"
            textAnchor="middle"
            fill="#FDE047"
            style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 800, fontSize: '8.5px', letterSpacing: '1.6px' }}
          >
            JACKPOT
          </text>
        </svg>
      );

    case 'WILD':
      return (
        <svg viewBox="0 0 140 104" className={className} aria-label="Royal Wild">
          <defs>
            <linearGradient id="wd-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#78350F" />
              <stop offset="50%" stopColor="#D97706" />
              <stop offset="100%" stopColor="#92400E" />
            </linearGradient>
            <linearGradient id="wd-shine" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="45%" stopColor="#FEF08A" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <polygon points="70,6 130,30 120,86 70,99 20,86 10,30" fill="url(#wd-bg)" stroke="#FEF08A" strokeWidth="3.5" />
          <polygon points="70,14 120,34 112,80 70,91 28,80 20,34" fill="none" stroke="#FDE047" strokeOpacity="0.45" strokeWidth="1.5" />
          <circle cx="70" cy="30" r="5" fill="#FDE047" />
          <circle cx="48" cy="34" r="3" fill="#FEF08A" />
          <circle cx="92" cy="34" r="3" fill="#FEF08A" />
          <text
            x="70"
            y="66"
            textAnchor="middle"
            fill="url(#wd-shine)"
            stroke="#451A03"
            strokeWidth="4.5"
            style={{ fontFamily: 'Cinzel, serif', fontWeight: 900, fontSize: '30px', letterSpacing: '1.5px', paintOrder: 'stroke fill' }}
          >
            WILD
          </text>
          <text
            x="70"
            y="81"
            textAnchor="middle"
            fill="#FEF3C7"
            style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '8.5px', letterSpacing: '2px' }}
          >
            SUBSTITUTE
          </text>
        </svg>
      );

    case 'TRIPLE_7':
      return (
        <svg viewBox="0 0 140 104" className={className} aria-label="Crimson 777">
          <defs>
            <linearGradient id="t7-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FF6B81" />
              <stop offset="45%" stopColor="#EF4444" />
              <stop offset="100%" stopColor="#991B1B" />
            </linearGradient>
          </defs>
          <rect x="10" y="12" width="120" height="80" rx="16" fill="#2A0A10" stroke="#F87171" strokeWidth="2.5" />
          <text
            x="70"
            y="69"
            textAnchor="middle"
            fill="url(#t7-fill)"
            stroke="#FEF08A"
            strokeWidth="3.5"
            style={{ fontFamily: 'Cinzel, serif', fontWeight: 900, fontSize: '48px', letterSpacing: '-1px', paintOrder: 'stroke fill' }}
          >
            777
          </text>
        </svg>
      );

    case 'DIAMOND':
      return (
        <svg viewBox="0 0 140 104" className={className} aria-label="Blue Diamond">
          <defs>
            <linearGradient id="dm-top" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#E0F2FE" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>
            <linearGradient id="dm-left" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0369A1" />
            </linearGradient>
            <linearGradient id="dm-right" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0EA5E9" />
              <stop offset="100%" stopColor="#0C4A6E" />
            </linearGradient>
          </defs>
          <polygon points="44,16 96,16 118,40 70,92 22,40" fill="url(#dm-left)" stroke="#E0F2FE" strokeWidth="2.5" strokeLinejoin="round" />
          <polygon points="44,16 96,16 84,40 56,40" fill="url(#dm-top)" />
          <polygon points="44,16 56,40 22,40" fill="#7DD3FC" />
          <polygon points="96,16 118,40 84,40" fill="#0284C7" />
          <polygon points="56,40 84,40 70,92" fill="#38BDF8" fillOpacity="0.85" />
          <polygon points="84,40 118,40 70,92" fill="url(#dm-right)" />
          <path d="M40 28 L49 34" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" opacity="0.9" />
        </svg>
      );

    case 'CROWN':
      return (
        <svg viewBox="0 0 140 104" className={className} aria-label="Imperial Crown">
          <defs>
            <linearGradient id="cr-gold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="55%" stopColor="#EAB308" />
              <stop offset="100%" stopColor="#A16207" />
            </linearGradient>
          </defs>
          <path
            d="M22 76 L16 32 L46 50 L70 18 L94 50 L124 32 L118 76 Z"
            fill="url(#cr-gold)"
            stroke="#422006"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <rect x="22" y="74" width="96" height="14" rx="4" fill="#CA8A04" stroke="#422006" strokeWidth="2.5" />
          <circle cx="70" cy="57" r="7" fill="#E11D48" stroke="#FEF08A" strokeWidth="2" />
          <circle cx="44" cy="61" r="5" fill="#0EA5E9" stroke="#FEF08A" strokeWidth="1.5" />
          <circle cx="96" cy="61" r="5" fill="#10B981" stroke="#FEF08A" strokeWidth="1.5" />
          <circle cx="16" cy="29" r="5" fill="#FEF08A" stroke="#422006" strokeWidth="1.5" />
          <circle cx="70" cy="16" r="6" fill="#FEF08A" stroke="#422006" strokeWidth="1.5" />
          <circle cx="124" cy="29" r="5" fill="#FEF08A" stroke="#422006" strokeWidth="1.5" />
        </svg>
      );

    case 'BONUS_SCATTER':
      return (
        <svg viewBox="0 0 140 104" className={className} aria-label="Vault Bonus Free Spins">
          <defs>
            <linearGradient id="bn-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#581C87" />
              <stop offset="50%" stopColor="#9333EA" />
              <stop offset="100%" stopColor="#4C1D95" />
            </linearGradient>
          </defs>
          <rect x="10" y="10" width="120" height="84" rx="16" fill="url(#bn-bg)" stroke="#E9D5FF" strokeWidth="3" />
          <circle cx="70" cy="40" r="18" fill="#1E1B4B" stroke="#FDE047" strokeWidth="2.5" />
          <circle cx="70" cy="40" r="7" fill="#FDE047" />
          <line x1="70" y1="22" x2="70" y2="33" stroke="#FDE047" strokeWidth="2.5" />
          <line x1="54" y1="49" x2="64" y2="43" stroke="#FDE047" strokeWidth="2.5" />
          <line x1="86" y1="49" x2="76" y2="43" stroke="#FDE047" strokeWidth="2.5" />
          <text
            x="70"
            y="77"
            textAnchor="middle"
            fill="#FEF08A"
            stroke="#2E1065"
            strokeWidth="3"
            style={{ fontFamily: 'Cinzel, serif', fontWeight: 900, fontSize: '21px', letterSpacing: '1.2px', paintOrder: 'stroke fill' }}
          >
            BONUS
          </text>
          <text
            x="70"
            y="89"
            textAnchor="middle"
            fill="#E9D5FF"
            style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 700, fontSize: '8px', letterSpacing: '1.8px' }}
          >
            FREE SPINS
          </text>
        </svg>
      );

    case 'WHEEL_TRIGGER':
      return (
        <svg viewBox="0 0 140 104" className={className} aria-label="Lucky Wheel Trigger">
          <defs>
            <linearGradient id="wh-rim" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#6EE7B7" />
              <stop offset="50%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#047857" />
            </linearGradient>
          </defs>
          <circle cx="70" cy="48" r="36" fill="#064E3B" stroke="url(#wh-rim)" strokeWidth="4" />
          <path d="M70,48 L70,12 A36,36 0 0,1 106,48 Z" fill="#F59E0B" />
          <path d="M70,48 L106,48 A36,36 0 0,1 70,84 Z" fill="#E11D48" />
          <path d="M70,48 L70,84 A36,36 0 0,1 34,48 Z" fill="#0284C7" />
          <path d="M70,48 L34,48 A36,36 0 0,1 70,12 Z" fill="#10B981" />
          <circle cx="70" cy="48" r="12" fill="#090A0D" stroke="#FEF08A" strokeWidth="2.5" />
          <polygon points="70,6 63,19 77,19" fill="#FEF08A" stroke="#451A03" strokeWidth="1.5" />
          <rect x="30" y="76" width="80" height="19" rx="5" fill="#022C22" stroke="#34D399" strokeWidth="1.8" />
          <text
            x="70"
            y="89.5"
            textAnchor="middle"
            fill="#A7F3D0"
            style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', fontWeight: 800, fontSize: '11px', letterSpacing: '1.6px' }}
          >
            WHEEL
          </text>
        </svg>
      );

    case 'EMERALD':
      return (
        <svg viewBox="0 0 140 104" className={className} aria-label="Emerald Bar">
          <defs>
            <linearGradient id="em-g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A7F3D0" />
              <stop offset="40%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#065F46" />
            </linearGradient>
          </defs>
          <polygon points="34,16 106,16 118,30 118,74 106,88 34,88 22,74 22,30" fill="url(#em-g)" stroke="#D1FAE5" strokeWidth="2.5" />
          <rect x="38" y="30" width="64" height="44" rx="4" fill="#047857" stroke="#6EE7B7" strokeWidth="1.8" />
          <polygon points="38,30 102,30 88,42 52,42" fill="#34D399" opacity="0.7" />
          <path d="M44 48 L56 64" stroke="#ECFDF5" strokeWidth="3" strokeLinecap="round" opacity="0.65" />
        </svg>
      );

    case 'BELL':
      return (
        <svg viewBox="0 0 140 104" className={className} aria-label="Liberty Bell">
          <defs>
            <linearGradient id="bl-g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="45%" stopColor="#FB923C" />
              <stop offset="100%" stopColor="#B45309" />
            </linearGradient>
          </defs>
          <circle cx="70" cy="18" r="8" fill="#F59E0B" stroke="#451A03" strokeWidth="2" />
          <circle cx="70" cy="84" r="10" fill="#B45309" stroke="#451A03" strokeWidth="2" />
          <path
            d="M70 20 C45 20 34 42 32 64 L22 76 L118 76 L108 64 C106 42 95 20 70 20 Z"
            fill="url(#bl-g)"
            stroke="#451A03"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <rect x="26" y="70" width="88" height="8" rx="4" fill="#D97706" stroke="#451A03" strokeWidth="2" />
          <path d="M52 34 C46 44 45 55 44 61" stroke="#FEF9C3" strokeWidth="4" strokeLinecap="round" opacity="0.75" />
        </svg>
      );

    case 'STAR':
      return (
        <svg viewBox="0 0 140 104" className={className} aria-label="Neon Star">
          <defs>
            <linearGradient id="st-g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FBCFE8" />
              <stop offset="50%" stopColor="#EC4899" />
              <stop offset="100%" stopColor="#9D174D" />
            </linearGradient>
          </defs>
          <polygon
            points="70,10 83,38 114,41 91,61 98,92 70,76 42,92 49,61 26,41 57,38"
            fill="url(#st-g)"
            stroke="#FDF2F8"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <polygon points="70,22 78,41 98,43 83,56 87,76 70,66" fill="#F9A8D4" opacity="0.45" />
        </svg>
      );

    case 'CHERRY':
      return (
        <svg viewBox="0 0 140 104" className={className} aria-label="Ruby Cherries">
          <defs>
            <radialGradient id="ch-r" cx="35%" cy="30%" r="65%">
              <stop offset="0%" stopColor="#FCA5A5" />
              <stop offset="40%" stopColor="#DC2626" />
              <stop offset="100%" stopColor="#7F1D1D" />
            </radialGradient>
          </defs>
          <path d="M50 62 C52 38 66 24 80 18 C82 32 86 48 92 64" fill="none" stroke="#15803D" strokeWidth="4.5" strokeLinecap="round" />
          <path d="M80 18 C92 14 106 16 112 24 C100 30 88 28 80 18 Z" fill="#22C55E" stroke="#14532D" strokeWidth="2" />
          <circle cx="48" cy="70" r="20" fill="url(#ch-r)" stroke="#450A0A" strokeWidth="2.5" />
          <circle cx="92" cy="72" r="19" fill="url(#ch-r)" stroke="#450A0A" strokeWidth="2.5" />
          <ellipse cx="41" cy="62" rx="5" ry="3.5" fill="#FFFFFF" opacity="0.6" transform="rotate(-25 41 62)" />
          <ellipse cx="85" cy="64" rx="4.5" ry="3" fill="#FFFFFF" opacity="0.6" transform="rotate(-25 85 64)" />
        </svg>
      );

    case 'SPADE':
    default:
      return (
        <svg viewBox="0 0 140 104" className={className} aria-label="Royal Spade">
          <defs>
            <linearGradient id="sp-g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A5B4FC" />
              <stop offset="50%" stopColor="#6366F1" />
              <stop offset="100%" stopColor="#312E81" />
            </linearGradient>
          </defs>
          <path
            d="M70 12 C70 12 26 42 26 64 C26 78 38 86 50 82 C57 80 62 74 64 70 L58 92 L82 92 L76 70 C78 74 83 80 90 82 C102 86 114 78 114 64 C114 42 70 12 70 12 Z"
            fill="url(#sp-g)"
            stroke="#E0E7FF"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M56 32 C46 42 40 52 38 60" stroke="#E0E7FF" strokeWidth="3" strokeLinecap="round" opacity="0.65" />
        </svg>
      );
  }
};
