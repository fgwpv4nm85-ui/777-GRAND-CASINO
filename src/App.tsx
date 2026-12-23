import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  BookOpen,
  ClipboardList,
  Clock,
  Coins,
  Gift,
  GraduationCap,
  History,
  MessageSquare,
  Minus,
  Moon,
  Play,
  Plus,
  Repeat,
  Square,
  Sun,
  Ticket,
  User as UserIcon,
  Volume2,
  VolumeX,
  Wallet,
  Zap,
} from 'lucide-react';
import { auth, googleProvider } from './firebase/config';
import {
  fetchLegalPolicies,
  loadGuestState,
  loadLocalJackpotTiers,
  loadLocalPolicyAcceptance,
  loadLocalSpinHistory,
  loadMemberPolicyAcceptances,
  loadMemberSpinHistory,
  loadOrCreateMemberProfile,
  recordMemberPolicyAcceptance,
  saveGuestState,
  saveLocalJackpotTiers,
  saveLocalPolicyAcceptance,
  saveLocalSpinHistory,
  saveMemberProfile,
  saveMemberSpinRecord,
  upsertLeaderboardEntry,
  type MemberProfileState,
} from './firebase/store';
import {
  DEFAULT_LEGAL_POLICIES,
  type LegalPolicyDoc,
  type PolicyAcceptanceRecord,
} from './game/legal';
import {
  applySpinJackpotContribution,
  BET_UNIT_CENTS,
  calculateLineBetCents,
  calculateTotalBetCents,
  clampActiveLines,
  clampBetLevel,
  detectNearMiss,
  evaluateSpin,
  formatAmountForWallet,
  formatCoins,
  formatCurrencyCents,
  generateReelGrid,
  getHourlyRefillStatus,
  HOURLY_REFILL_COINS,
  INITIAL_CASH_CENTS,
  INITIAL_JACKPOT_TIERS,
  LINE_PRESETS,
  MAX_BET_LEVEL,
  MIN_BET_LEVEL,
  REWARD_TASKS,
  type JackpotTiers,
  type ReelGrid,
  type SpinEvaluation,
  type SpinHistoryRecord,
  type WalletMode,
  type WheelSlice,
  type WinTier,
} from './game/engine';
import { REEL_COUNT } from './game/paylines';
import { audioEngine } from './utils/sound';
import { SlotReelBoard } from './components/SlotReelBoard';
import { ConfettiCanvas } from './components/ConfettiCanvas';
import { LuckyWheelModal } from './components/LuckyWheelModal';
import { VaultBonusModal } from './components/VaultBonusModal';
import { RewardsModal, type TaskProgressMap } from './components/RewardsModal';
import { PaytableModal } from './components/PaytableModal';
import { MemberModal } from './components/MemberModal';
import { WinBannerOverlay } from './components/WinBannerOverlay';
import { CardGambleModal } from './components/CardGambleModal';
import { SpinHistoryModal } from './components/SpinHistoryModal';
import { LegalPolicyModal } from './components/LegalPolicyModal';
import { GoogleChatModal } from './components/GoogleChatModal';
import { GoogleClassroomModal } from './components/GoogleClassroomModal';
import { GoogleFormsModal } from './components/GoogleFormsModal';
import { clearCachedChatAccessToken } from './lib/googleChat';
import { clearCachedClassroomAccessToken } from './lib/googleClassroom';
import { clearCachedFormsAccessToken } from './lib/googleForms';

const CASINO_BG = '/src/assets/images/casino_hall_bg_1798014048165.jpg';

function createShowcaseGrid(): ReelGrid {
  // Rich, colorful initial showcase grid featuring 777777777, Diamond, Crown, Wild, Bonus, Wheel
  return [
    ['CHERRY', 'SEVEN_JACKPOT', 'DIAMOND', 'SPADE'],
    ['BELL', 'WILD', 'TRIPLE_7', 'STAR'],
    ['CROWN', 'SEVEN_JACKPOT', 'BONUS_SCATTER', 'EMERALD'],
    ['EMERALD', 'TRIPLE_7', 'WHEEL_TRIGGER', 'CHERRY'],
    ['STAR', 'SEVEN_JACKPOT', 'CROWN', 'BELL'],
  ];
}

export default function App() {
  // Auth & Member Profile
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<MemberProfileState>(() => loadGuestState());
  const [jackpotTiers, setJackpotTiers] = useState<JackpotTiers>(() => loadLocalJackpotTiers());
  const [spinHistory, setSpinHistory] = useState<SpinHistoryRecord[]>(() => loadLocalSpinHistory());

  // Theme
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    const initial = loadGuestState();
    return initial.theme !== 'light';
  });

  // Wallet & Betting State
  const [walletMode, setWalletMode] = useState<WalletMode>('cash');
  const [activeLines, setActiveLines] = useState<number>(100);
  const [betLevel, setBetLevel] = useState<number>(1);
  const [turboMode, setTurboMode] = useState<boolean>(false);

  // Reel & Spin State
  const [grid, setGrid] = useState<ReelGrid>(() => createShowcaseGrid());
  const [spinningReels, setSpinningReels] = useState<boolean[]>([false, false, false, false, false]);
  const [settledReels, setSettledReels] = useState<boolean[]>([false, false, false, false, false]);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [nearMissActive, setNearMissActive] = useState<boolean>(false);
  const [floatingWinText, setFloatingWinText] = useState<string | null>(null);
  const [lastEvaluation, setLastEvaluation] = useState<SpinEvaluation | null>(null);
  const [highlightCycle, setHighlightCycle] = useState<number>(0);
  const [previewLineNumber, setPreviewLineNumber] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string>('Ready — Select lines & press Spin.');
  const [gambleAvailableAmount, setGambleAvailableAmount] = useState<number>(0);

  // Auto Spin & Mega Win Auto-Collect
  const [autoSpinMenuOpen, setAutoSpinMenuOpen] = useState<boolean>(false);
  const [autoSpinRemaining, setAutoSpinRemaining] = useState<number | null>(null); // null=off, -1=infinite, >0=count
  const [autoCollectMega, setAutoCollectMega] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('royal777_autocollect_mega_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const autoSpinRef = useRef<number | null>(null);

  // Celebrations
  const [celebrationBurstKey, setCelebrationBurstKey] = useState<number>(0);
  const [celebrationIntensity, setCelebrationIntensity] = useState<'small' | 'big' | 'mega' | 'jackpot'>('small');
  const [bannerState, setBannerState] = useState<{ tier: WinTier; amount: number }>({
    tier: 'none',
    amount: 0,
  });

  // Audio Controls
  const [volume, setVolume] = useState<number>(0.65);
  const [muted, setMuted] = useState<boolean>(false);

  // Hourly Refill & Session Tasks
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [taskProgress, setTaskProgress] = useState<TaskProgressMap>({
    spin_5: 0,
    win_3: 0,
    mini_game_1: 0,
  });
  const [claimedTasks, setClaimedTasks] = useState<Set<string>>(() => new Set());

  // Modals
  const [rewardsOpen, setRewardsOpen] = useState(false);
  const [paytableOpen, setPaytableOpen] = useState(false);
  const [memberOpen, setMemberOpen] = useState(false);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [gambleOpen, setGambleOpen] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [classroomOpen, setClassroomOpen] = useState(false);
  const [formsOpen, setFormsOpen] = useState(false);
  const [legalPolicies, setLegalPolicies] = useState<LegalPolicyDoc[]>(() => [...DEFAULT_LEGAL_POLICIES]);
  const [policyAcceptance, setPolicyAcceptance] = useState<PolicyAcceptanceRecord | null>(() =>
    loadLocalPolicyAcceptance()
  );
  const [legalSaving, setLegalSaving] = useState(false);
  const [legalError, setLegalError] = useState<string | null>(null);

  // Refs for spin timers & immutable spin snapshots so mid-spin actions cannot alter outcomes
  const pendingResultRef = useRef<SpinEvaluation | null>(null);
  const pendingSpinTokenRef = useRef<number>(0);
  const pendingWalletModeRef = useRef<WalletMode>('cash');
  const pendingIsFreeSpinRef = useRef<boolean>(false);
  const pendingJackpotSnapshotRef = useRef<number>(jackpotTiers.grand);
  const pendingTimersRef = useRef<number[]>([]);
  const tickAudioTimerRef = useRef<number | null>(null);
  const saveDebounceRef = useRef<number | null>(null);
  const profileRef = useRef<MemberProfileState>(profile);
  const jackpotTiersRef = useRef<JackpotTiers>(jackpotTiers);
  const walletModeRef = useRef<WalletMode>(walletMode);
  const isSpinningRef = useRef<boolean>(isSpinning);

  profileRef.current = profile;
  jackpotTiersRef.current = jackpotTiers;
  walletModeRef.current = walletMode;
  autoSpinRef.current = autoSpinRemaining;

  // Derived bet values (exact integer cents -> zero float drift)
  const lineBetCents = calculateLineBetCents(betLevel);
  const totalBetCents = calculateTotalBetCents(activeLines, betLevel);
  const activeBalance = walletMode === 'cash' ? profile.cashBalanceCents : profile.fictiveCoins;
  const refillStatus = useMemo(
    () => getHourlyRefillStatus(profile.lastHourlyClaimMs, nowMs),
    [profile.lastHourlyClaimMs, nowMs]
  );

  // Apply Dark / Light mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  // Keep audio engine synced
  useEffect(() => {
    audioEngine.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    audioEngine.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    try {
      localStorage.setItem('royal777_autocollect_mega_v1', String(autoCollectMega));
    } catch {
      // ignore storage quota errors
    }
  }, [autoCollectMega]);

  // 1-second timer for hourly refill countdown
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Cycle winning paylines every 1.4s when idle after a win
  useEffect(() => {
    if (!lastEvaluation || lastEvaluation.lineWins.length <= 1 || isSpinning) return;
    const id = window.setInterval(() => {
      setHighlightCycle((c) => c + 1);
    }, 1400);
    return () => window.clearInterval(id);
  }, [lastEvaluation, isSpinning]);

  // Listen to Firebase Auth state (credential-verified logon gate)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user && user.emailVerified) {
        setAuthUser(user);
        setAuthError(null);
        try {
          const loaded = await loadOrCreateMemberProfile(
            user.uid,
            user.displayName || user.email?.split('@')[0],
            loadGuestState()
          );
          setProfile(loaded);
          setDarkMode(loaded.theme !== 'light');
          loadMemberSpinHistory(user.uid)
            .then((rows) => {
              if (rows.length > 0) setSpinHistory(rows);
            })
            .catch(() => {});
          loadMemberPolicyAcceptances(user.uid)
            .then((rows) => {
              if (rows.length > 0) setPolicyAcceptance(rows[0]);
            })
            .catch(() => {});
        } catch (err) {
          console.error('Failed loading member profile:', err);
        }
      } else {
        setAuthUser(null);
        if (user && !user.emailVerified) {
          setAuthError('Verified email credentials are required to sync your account.');
        }
        const guest = loadGuestState();
        setProfile(guest);
        setDarkMode(guest.theme !== 'light');
        setSpinHistory(loadLocalSpinHistory());
        setPolicyAcceptance(loadLocalPolicyAcceptance());
      }
    });
    return unsubscribe;
  }, []);

  // Load published legal policy documents from Firestore (defaults stay active until published)
  useEffect(() => {
    fetchLegalPolicies()
      .then((docs) => setLegalPolicies(docs))
      .catch(() => {});
  }, []);

  // Persist profile (immediate localStorage for guest, debounced Firestore for signed-in members)
  const persistProfile = useCallback(
    (next: MemberProfileState, updateLeaderboard = false) => {
      if (next.uid === 'guest' || !auth.currentUser) {
        saveGuestState(next);
        return;
      }
      if (saveDebounceRef.current) window.clearTimeout(saveDebounceRef.current);
      saveDebounceRef.current = window.setTimeout(() => {
        saveMemberProfile(next).catch((err) => console.error('Save error:', err));
        if (updateLeaderboard) {
          upsertLeaderboardEntry(next).catch((err) => console.error('Leaderboard error:', err));
        }
      }, 650);
    },
    []
  );

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      pendingTimersRef.current.forEach((t) => window.clearTimeout(t));
      if (tickAudioTimerRef.current) window.clearInterval(tickAudioTimerRef.current);
      if (saveDebounceRef.current) window.clearTimeout(saveDebounceRef.current);
    };
  }, []);

  const clearSpinTimers = useCallback(() => {
    pendingTimersRef.current.forEach((t) => window.clearTimeout(t));
    pendingTimersRef.current = [];
    if (tickAudioTimerRef.current) {
      window.clearInterval(tickAudioTimerRef.current);
      tickAudioTimerRef.current = null;
    }
  }, []);

  // Finalize spin & credit wins, trigger celebrations & tasks
  const finalizeSpin = useCallback(
    (result: SpinEvaluation, isFreeSpinUsed: boolean, wasStoppedEarly: boolean, spinToken: number) => {
      if (spinToken !== pendingSpinTokenRef.current || !pendingResultRef.current) return;
      clearSpinTimers();
      pendingResultRef.current = null;
      isSpinningRef.current = false;
      setGrid(result.grid);
      setSpinningReels([false, false, false, false, false]);
      setSettledReels([true, true, true, true, true]);
      setIsSpinning(false);
      setNearMissActive(false);
      setLastEvaluation(result);
      setHighlightCycle(0);

      if (wasStoppedEarly) {
        audioEngine.playStopSpinSnap();
      }

      // Always settle back into the exact wallet that placed the wager
      const mode = pendingWalletModeRef.current;
      const prev = profileRef.current;
      const wonAmount = result.totalWinCents;
      const nextCash = mode === 'cash' ? prev.cashBalanceCents + wonAmount : prev.cashBalanceCents;
      const nextCoins = mode === 'coins' ? prev.fictiveCoins + wonAmount : prev.fictiveCoins;
      const nextFreeSpins = prev.freeSpinsRemaining + result.freeSpinsAwarded;
      const nextTickets = prev.bonusTickets + result.bonusTicketsAwarded;
      const nextBiggest = Math.max(prev.biggestWinCents, wonAmount);

      const updatedProfile: MemberProfileState = {
        ...prev,
        cashBalanceCents: nextCash,
        fictiveCoins: nextCoins,
        totalSpins: prev.totalSpins + 1,
        totalWinsCents: prev.totalWinsCents + wonAmount,
        biggestWinCents: nextBiggest,
        bonusTickets: nextTickets,
        freeSpinsRemaining: nextFreeSpins,
      };

      setProfile(updatedProfile);
      persistProfile(updatedProfile, nextBiggest > prev.biggestWinCents || updatedProfile.totalSpins % 5 === 0);

      // Record spin history locally & to Firestore for signed-in members
      const record: SpinHistoryRecord = {
        id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        timestampMs: Date.now(),
        walletMode: mode,
        activeLines: result.activeLines,
        betLevel: result.betLevel,
        totalBetCents: result.totalBetCents,
        totalWinCents: wonAmount,
        tier: result.tier,
        isFreeSpin: isFreeSpinUsed,
        lineWinCount: result.lineWins.length,
        freeSpinsAwarded: result.freeSpinsAwarded,
        bonusTicketsAwarded: result.bonusTicketsAwarded,
      };
      setSpinHistory((prevHist) => {
        const nextHist = [record, ...prevHist].slice(0, 60);
        saveLocalSpinHistory(nextHist);
        return nextHist;
      });
      if (auth.currentUser && updatedProfile.uid === auth.currentUser.uid) {
        saveMemberSpinRecord(updatedProfile.uid, record).catch(() => {});
      }

      // Reset Grand jackpot to verified seed if hit
      if (result.jackpotHit) {
        const resetTiers = { ...jackpotTiersRef.current, grand: INITIAL_JACKPOT_TIERS.grand };
        setJackpotTiers(resetTiers);
        jackpotTiersRef.current = resetTiers;
        saveLocalJackpotTiers(resetTiers);
        setAutoSpinRemaining(null);
      }

      // Enable Gamble 2x button on non-jackpot wins when not auto-spinning
      if (wonAmount > 0 && !result.jackpotHit) {
        setGambleAvailableAmount(wonAmount);
        setFloatingWinText(`+${formatAmountForWallet(wonAmount, mode)}`);
      } else {
        setGambleAvailableAmount(0);
        setFloatingWinText(null);
      }

      // Update task progress
      setTaskProgress((tp) => ({
        ...tp,
        spin_5: tp.spin_5 + 1,
        win_3: wonAmount > 0 ? tp.win_3 + 1 : tp.win_3,
      }));

      // Audio & Win Celebrations
      if (result.tier === 'jackpot') {
        audioEngine.playJackpotFanfare();
        setCelebrationIntensity('jackpot');
        setCelebrationBurstKey((k) => k + 1);
        setBannerState({ tier: 'jackpot', amount: wonAmount });
      } else if (result.tier === 'mega' || result.tier === 'big') {
        audioEngine.playWinBig();
        setCelebrationIntensity(result.tier);
        setCelebrationBurstKey((k) => k + 1);
        setBannerState({ tier: result.tier, amount: wonAmount });
      } else if (wonAmount > 0) {
        audioEngine.playWinSmall();
        setCelebrationIntensity('small');
        setCelebrationBurstKey((k) => k + 1);
      } else if (result.freeSpinsAwarded > 0 || result.bonusTicketsAwarded > 0) {
        audioEngine.playBonusTrigger();
      }

      // Human-friendly status message
      const parts: string[] = [];
      if (result.jackpotHit) {
        parts.push(`777777777 GRAND JACKPOT! Won ${formatAmountForWallet(wonAmount, mode)}`);
      } else if (wonAmount > 0) {
        parts.push(
          `Won ${formatAmountForWallet(wonAmount, mode)} across ${result.lineWins.length} ${
            result.lineWins.length === 1 ? 'line' : 'lines'
          }${isFreeSpinUsed ? ' (2× Free Spin)' : ''}`
        );
      } else {
        parts.push('No winning lines — spin again.');
      }
      if (result.freeSpinsAwarded > 0) {
        parts.push(`+${result.freeSpinsAwarded} Free Spins`);
      }
      if (result.bonusTicketsAwarded > 0) {
        parts.push(`+${result.bonusTicketsAwarded} Bonus Ticket`);
      }
      setStatusMessage(parts.join(' · '));

      // Clear settled animation flag after bounce
      const resetTimer = window.setTimeout(() => {
        setSettledReels([false, false, false, false, false]);
      }, 320);
      pendingTimersRef.current.push(resetTimer);
    },
    [clearSpinTimers, persistProfile]
  );

  // Trigger a Spin (synchronously locked to prevent double-bet or mid-spin races)
  const handleSpin = useCallback(() => {
    if (isSpinningRef.current) return;

    const currentProfile = profileRef.current;
    const mode = walletModeRef.current;
    const isFreeSpin = currentProfile.freeSpinsRemaining > 0;
    const wager = calculateTotalBetCents(activeLines, betLevel);
    const bal = mode === 'cash' ? currentProfile.cashBalanceCents : currentProfile.fictiveCoins;

    if (!isFreeSpin && bal < wager) {
      setAutoSpinRemaining(null);
      setStatusMessage(
        mode === 'coins'
          ? 'Not enough fictive coins. Open Rewards to claim your hourly refill.'
          : 'Not enough demo cash. Switch to Fictive Coins or top up in Member Club.'
      );
      return;
    }

    // Acquire synchronous spin lock & close any open dropdowns/modals
    isSpinningRef.current = true;
    const spinToken = pendingSpinTokenRef.current + 1;
    pendingSpinTokenRef.current = spinToken;
    pendingWalletModeRef.current = mode;
    pendingIsFreeSpinRef.current = isFreeSpin;
    setAutoSpinMenuOpen(false);

    // Advance all 4 progressive jackpot tiers once per paid spin via verified helper
    const nextTiers = applySpinJackpotContribution(jackpotTiersRef.current, wager, isFreeSpin);
    pendingJackpotSnapshotRef.current = nextTiers.grand;
    setJackpotTiers(nextTiers);
    jackpotTiersRef.current = nextTiers;
    saveLocalJackpotTiers(nextTiers);

    const updatedAfterBet: MemberProfileState = {
      ...currentProfile,
      cashBalanceCents:
        !isFreeSpin && mode === 'cash'
          ? currentProfile.cashBalanceCents - wager
          : currentProfile.cashBalanceCents,
      fictiveCoins:
        !isFreeSpin && mode === 'coins'
          ? currentProfile.fictiveCoins - wager
          : currentProfile.fictiveCoins,
      freeSpinsRemaining: isFreeSpin
        ? currentProfile.freeSpinsRemaining - 1
        : currentProfile.freeSpinsRemaining,
    };
    setProfile(updatedAfterBet);
    profileRef.current = updatedAfterBet;

    // Generate & evaluate outcome up front against locked jackpot snapshot
    const nextGrid = generateReelGrid();
    const nearMiss = detectNearMiss(nextGrid);
    const evaluation = evaluateSpin(
      nextGrid,
      activeLines,
      betLevel,
      pendingJackpotSnapshotRef.current,
      isFreeSpin ? 2 : 1
    );
    pendingResultRef.current = evaluation;

    setPreviewLineNumber(null);
    setBannerState({ tier: 'none', amount: 0 });
    setLastEvaluation(null);
    setGambleAvailableAmount(0);
    setFloatingWinText(null);
    setNearMissActive(false);
    setIsSpinning(true);
    setSettledReels([false, false, false, false, false]);
    setSpinningReels([true, true, true, true, true]);
    setStatusMessage(
      isFreeSpin
        ? 'Free Spin running (2× multiplier)...'
        : turboMode
        ? 'Turbo spinning...'
        : 'Spinning reels...'
    );
    audioEngine.playSpinStart();

    clearSpinTimers();

    // Subtle mechanical reel ticks
    tickAudioTimerRef.current = window.setInterval(() => {
      audioEngine.playSpinTick();
    }, turboMode ? 75 : 115);

    // Staggered stops for reels 0..4 (Turbo is fast; near-miss stretches reel 5!)
    const baseDelays = turboMode
      ? [180, 260, 340, 420, 500]
      : [440, 640, 840, 1040, nearMiss ? 1820 : 1240];

    baseDelays.forEach((delay, reelIdx) => {
      const t = window.setTimeout(() => {
        if (spinToken !== pendingSpinTokenRef.current || !pendingResultRef.current) return;
        setGrid((prev) => {
          const copy = prev.map((col) => [...col]);
          copy[reelIdx] = evaluation.grid[reelIdx];
          return copy;
        });
        setSpinningReels((prev) => {
          const next = [...prev];
          next[reelIdx] = false;
          return next;
        });
        setSettledReels((prev) => {
          const next = [...prev];
          next[reelIdx] = true;
          return next;
        });
        audioEngine.playReelStop(reelIdx);

        if (reelIdx === 3 && nearMiss && !turboMode) {
          setNearMissActive(true);
          audioEngine.playTensionBuild();
          setStatusMessage(
            nearMiss === 'jackpot'
              ? 'Jackpot tension! Watch reel 5...'
              : nearMiss === 'bonus'
              ? 'One more BONUS symbol triggers Free Spins!'
              : 'One more WHEEL symbol awards a Bonus Ticket!'
          );
        }

        if (reelIdx === REEL_COUNT - 1) {
          finalizeSpin(evaluation, pendingIsFreeSpinRef.current, false, spinToken);
        }
      }, delay);
      pendingTimersRef.current.push(t);
    });
  }, [activeLines, betLevel, turboMode, clearSpinTimers, finalizeSpin]);

  // Stop Spin immediately using exact locked spin snapshot (never parses UI text)
  const handleStopSpin = useCallback(() => {
    if (!isSpinningRef.current || !pendingResultRef.current) return;
    finalizeSpin(
      pendingResultRef.current,
      pendingIsFreeSpinRef.current,
      true,
      pendingSpinTokenRef.current
    );
  }, [finalizeSpin]);

  // Auto Spin scheduler
  useEffect(() => {
    if (autoSpinRemaining === null || isSpinning) return;
    if (bannerState.tier !== 'none') return; // Wait for big win banner dismissal
    if (rewardsOpen || paytableOpen || memberOpen || wheelOpen || vaultOpen || historyOpen || gambleOpen || legalOpen || chatOpen || classroomOpen || formsOpen) return;

    const timer = window.setTimeout(() => {
      if (autoSpinRef.current === null || isSpinningRef.current) return;
      if (autoSpinRef.current > 0) {
        const nextCount = autoSpinRef.current - 1;
        setAutoSpinRemaining(nextCount > 0 ? nextCount : null);
      }
      handleSpin();
    }, turboMode ? 320 : 650);

    return () => window.clearTimeout(timer);
  }, [autoSpinRemaining, isSpinning, turboMode, bannerState.tier, rewardsOpen, paytableOpen, memberOpen, wheelOpen, vaultOpen, historyOpen, gambleOpen, legalOpen, chatOpen, classroomOpen, formsOpen, handleSpin]);

  // Keyboard shortcuts (Space to Spin / Stop Spin, Esc closes modals)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAutoSpinMenuOpen(false);
        setRewardsOpen(false);
        setPaytableOpen(false);
        setMemberOpen(false);
        setWheelOpen(false);
        setVaultOpen(false);
        setHistoryOpen(false);
        setLegalOpen(false);
        setChatOpen(false);
        setClassroomOpen(false);
        setFormsOpen(false);
        setBannerState({ tier: 'none', amount: 0 });
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      if (rewardsOpen || paytableOpen || memberOpen || wheelOpen || vaultOpen || historyOpen || gambleOpen || legalOpen || chatOpen || classroomOpen || formsOpen) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (isSpinningRef.current) {
          handleStopSpin();
        } else {
          handleSpin();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSpin, handleStopSpin, rewardsOpen, paytableOpen, memberOpen, wheelOpen, vaultOpen, historyOpen, gambleOpen, legalOpen, chatOpen, classroomOpen, formsOpen]);

  // Bet & Line Adjusters
  const adjustBet = (delta: number) => {
    const next = clampBetLevel(betLevel + delta);
    if (next !== betLevel) {
      setBetLevel(next);
      audioEngine.playBetChange(delta > 0);
    }
  };

  const adjustLines = (delta: number) => {
    if (isSpinningRef.current) return;
    const next = clampActiveLines(activeLines + delta);
    if (next !== activeLines) {
      setActiveLines(next);
      audioEngine.playClick();
    }
  };

  // Theme Toggle
  const toggleTheme = () => {
    const nextDark = !darkMode;
    setDarkMode(nextDark);
    audioEngine.playClick();
    const nextProfile: MemberProfileState = {
      ...profileRef.current,
      theme: nextDark ? 'dark' : 'light',
    };
    setProfile(nextProfile);
    persistProfile(nextProfile);
  };

  // Hourly Refill Claim
  const handleClaimHourly = () => {
    if (isSpinningRef.current) return;
    const status = getHourlyRefillStatus(profile.lastHourlyClaimMs, Date.now());
    if (!status.canClaim) return;
    audioEngine.playCoinClaim();
    setCelebrationIntensity('big');
    setCelebrationBurstKey((k) => k + 1);
    const nextProfile: MemberProfileState = {
      ...profile,
      fictiveCoins: profile.fictiveCoins + HOURLY_REFILL_COINS,
      bonusTickets: profile.bonusTickets + 1,
      lastHourlyClaimMs: Date.now(),
    };
    setProfile(nextProfile);
    persistProfile(nextProfile);
    setStatusMessage(`Claimed +${formatCoins(HOURLY_REFILL_COINS)} Free Coins & +1 Bonus Ticket!`);
  };

  // Bonus Task Claim
  const handleClaimTask = (taskId: 'spin_5' | 'win_3' | 'mini_game_1') => {
    if (isSpinningRef.current) return;
    if (claimedTasks.has(taskId)) return;
    const def = REWARD_TASKS.find((t) => t.id === taskId);
    if (!def || taskProgress[taskId] < def.goal) return;

    audioEngine.playCoinClaim();
    const nextClaimed = new Set(claimedTasks);
    nextClaimed.add(taskId);
    setClaimedTasks(nextClaimed);

    const nextProfile: MemberProfileState = {
      ...profile,
      fictiveCoins: profile.fictiveCoins + def.rewardCoins,
      bonusTickets: profile.bonusTickets + def.rewardTickets,
    };
    setProfile(nextProfile);
    persistProfile(nextProfile);
    setStatusMessage(`Task complete: +${formatCoins(def.rewardCoins)} coins awarded!`);
  };

  // Mini-game ticket & rewards handlers
  const handleConsumeTicket = (): boolean => {
    if (isSpinningRef.current) return false;
    if (profileRef.current.bonusTickets <= 0) return false;
    const nextProfile: MemberProfileState = {
      ...profileRef.current,
      bonusTickets: profileRef.current.bonusTickets - 1,
    };
    setProfile(nextProfile);
    profileRef.current = nextProfile;
    persistProfile(nextProfile);
    setTaskProgress((tp) => ({ ...tp, mini_game_1: tp.mini_game_1 + 1 }));
    return true;
  };

  const handleAwardWheelPrize = (slice: WheelSlice) => {
    const prev = profileRef.current;
    const nextProfile: MemberProfileState = {
      ...prev,
      fictiveCoins: prev.fictiveCoins + (slice.type === 'coins' ? slice.value : 0),
      cashBalanceCents: prev.cashBalanceCents + (slice.type === 'cash' ? slice.value : 0),
      freeSpinsRemaining: prev.freeSpinsRemaining + (slice.type === 'spins' ? slice.value : 0),
      bonusTickets: prev.bonusTickets + (slice.type === 'ticket' ? slice.value : 0),
    };
    setProfile(nextProfile);
    persistProfile(nextProfile);
    setCelebrationIntensity('big');
    setCelebrationBurstKey((k) => k + 1);
    setStatusMessage(`Lucky Wheel prize: ${slice.label} ${slice.sublabel}!`);
  };

  const handleAwardVaultTotals = (totals: { coins: number; cashCents: number; spins: number }) => {
    const prev = profileRef.current;
    const nextProfile: MemberProfileState = {
      ...prev,
      fictiveCoins: prev.fictiveCoins + totals.coins,
      cashBalanceCents: prev.cashBalanceCents + totals.cashCents,
      freeSpinsRemaining: prev.freeSpinsRemaining + totals.spins,
    };
    setProfile(nextProfile);
    persistProfile(nextProfile);
    setCelebrationIntensity('mega');
    setCelebrationBurstKey((k) => k + 1);
    setStatusMessage(
      `Vault prize collected: +${formatCoins(totals.coins)} coins · +${formatCurrencyCents(
        totals.cashCents
      )} · +${totals.spins} free spins.`
    );
  };

  // Auth handlers
  const handleSignInGoogle = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setStatusMessage('Signed in! Member balances synced.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Sign-in popup could not complete. Please allow popups and try again.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (isSpinningRef.current) return;
    try {
      clearCachedChatAccessToken();
      clearCachedClassroomAccessToken();
      clearCachedFormsAccessToken();
      await signOut(auth);
      setProfile(loadGuestState());
      setStatusMessage('Signed out. Playing in Guest mode.');
    } catch (err) {
      console.error('Sign out error:', err);
    }
  };

  const handleResetDemoCash = () => {
    if (isSpinningRef.current) return;
    const nextProfile: MemberProfileState = {
      ...profile,
      cashBalanceCents: Math.max(profile.cashBalanceCents, INITIAL_CASH_CENTS),
    };
    setProfile(nextProfile);
    persistProfile(nextProfile);
    audioEngine.playCoinClaim();
    setStatusMessage(`Virtual Demo Cash topped up to ${formatCurrencyCents(nextProfile.cashBalanceCents)}.`);
  };

  const startAutoSpin = (count: number) => {
    setAutoSpinMenuOpen(false);
    setAutoSpinRemaining(count);
    audioEngine.playClick();
    if (!isSpinning) {
      handleSpin();
    }
  };

  const hasClaimableTask = REWARD_TASKS.some(
    (t) => !claimedTasks.has(t.id) && taskProgress[t.id] >= t.goal
  );

  return (
    <div className="relative min-h-screen flex flex-col justify-between bg-[#f4f1ea] dark:bg-[#090a0d] text-zinc-900 dark:text-zinc-100">
      {/* Atmospheric Lounge Background Image */}
      <img
        src={CASINO_BG}
        alt=""
        referrerPolicy="no-referrer"
        className="pointer-events-none fixed inset-0 w-full h-full object-cover opacity-[0.07] dark:opacity-[0.38]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-b from-[#f4f1ea]/85 via-[#f4f1ea]/92 to-[#ece6d9] dark:from-[#090a0d]/70 dark:via-[#090a0d]/78 dark:to-[#07080b]"
      />

      {/* Pooled Canvas2D Celebration Bursts */}
      <ConfettiCanvas burstKey={celebrationBurstKey} intensity={celebrationIntensity} />

      {/* Top Utility Navigation Strip (Single row, crisp controls) */}
      <header className="relative z-20 border-b border-black/10 dark:border-amber-500/15 bg-white/80 dark:bg-[#0c0e13]/90">
        <div className="max-w-[1220px] mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-3">
          <span className="font-display text-sm sm:text-xl font-extrabold tracking-wide text-amber-800 dark:text-amber-300 whitespace-nowrap shrink-0">
            Royal 777 Grand
          </span>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              disabled={isSpinning}
              onClick={() => setPaytableOpen(true)}
              aria-label="Paytable and 100 paylines"
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Paytable</span>
            </button>

            <button
              type="button"
              disabled={isSpinning}
              onClick={() => setRewardsOpen(true)}
              aria-label="Open hourly refill and rewards"
              className={`inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 disabled:pointer-events-none ${
                refillStatus.canClaim || hasClaimableTask
                  ? 'bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/45 hover:bg-amber-500/30'
                  : 'hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              {refillStatus.canClaim ? (
                <Gift className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              ) : (
                <Clock className="w-3.5 h-3.5" />
              )}
              <span className="font-mono-num hidden sm:inline">
                {refillStatus.canClaim ? 'Free Coins' : refillStatus.formattedCountdown}
              </span>
              {!refillStatus.canClaim && (
                <span className="font-mono-num sm:hidden text-[11px]">{refillStatus.formattedCountdown}</span>
              )}
            </button>

            <button
              type="button"
              disabled={isSpinning}
              onClick={() => setWheelOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
            >
              Wheel
            </button>

            <button
              type="button"
              disabled={isSpinning}
              onClick={() => setVaultOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
            >
              Vault
            </button>

            <button
              type="button"
              disabled={isSpinning}
              onClick={() => setHistoryOpen(true)}
              aria-label="Open spin history"
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
            >
              <History className="w-3.5 h-3.5" />
              History
            </button>

            <button
              type="button"
              disabled={isSpinning}
              onClick={() => setChatOpen(true)}
              aria-label="Open Google Chat"
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="hidden md:inline">Chat</span>
            </button>

            <button
              type="button"
              disabled={isSpinning}
              onClick={() => setClassroomOpen(true)}
              aria-label="Open Google Classroom"
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
            >
              <GraduationCap className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span className="hidden xl:inline">Classroom</span>
            </button>

            <button
              type="button"
              disabled={isSpinning}
              onClick={() => setFormsOpen(true)}
              aria-label="Open Google Forms"
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
            >
              <ClipboardList className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
              <span className="hidden xl:inline">Forms</span>
            </button>

            {/* Volume Controls */}
            <div className="hidden lg:flex items-center gap-1.5 pl-2 ml-1 border-l border-black/10 dark:border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
                className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-zinc-500" />
                ) : (
                  <Volume2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : Math.round(volume * 100)}
                onChange={(e) => {
                  const next = Number(e.target.value) / 100;
                  setVolume(next);
                  if (next > 0 && muted) setMuted(false);
                }}
                aria-label="Master sound volume"
                className="w-20 accent-amber-500 cursor-pointer"
              />
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-300" />
              ) : (
                <Moon className="w-4 h-4 text-zinc-700" />
              )}
            </button>

            {/* Member Login / Profile */}
            <button
              type="button"
              disabled={isSpinning}
              onClick={() => setMemberOpen(true)}
              aria-label="Member Login"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-500 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-zinc-950 disabled:opacity-50 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {authUser ? profile.displayName.split(' ')[0] : 'Member Login'}
              </span>
              <span className="sm:hidden">
                {authUser ? profile.displayName.split(' ')[0] : 'Login'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Slot Machine Stage */}
      <main className="relative z-10 flex-1 w-full max-w-[1020px] mx-auto px-3 sm:px-5 py-2 sm:py-3 flex flex-col justify-center gap-2.5">
        {/* 4-Tier Progressive Jackpot Marquee (Fixed widths & integrity-locked during spin) */}
        <section
          aria-label="Progressive Grand Jackpot"
          aria-live="off"
          onContextMenu={(e) => e.preventDefault()}
          className={`gold-shimmer-track select-none overflow-hidden rounded-2xl border bg-gradient-to-r from-[#2c1d07] via-[#452809] to-[#2c1d07] dark:from-[#161006] dark:via-[#2b1a07] dark:to-[#161006] px-3 sm:px-5 py-2 shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-2 ${
            isSpinning
              ? 'border-amber-400/80 dark:border-amber-300/75'
              : 'border-amber-600/35 dark:border-amber-400/50'
          }`}
        >
          {/* Mini, Minor, Major tiers */}
          <div className="grid grid-cols-3 gap-2 sm:gap-4 text-center lg:text-left border-b lg:border-b-0 lg:border-r border-amber-400/20 pb-1.5 lg:pb-0 lg:pr-5">
            <div className="min-w-[76px] sm:min-w-[92px] overflow-hidden">
              <div className="text-[10px] uppercase tracking-widest text-amber-200/75">Mini</div>
              <div className="font-mono-num text-xs sm:text-sm font-bold text-amber-100 tabular-nums truncate">
                {formatCurrencyCents(jackpotTiers.mini, false)}
              </div>
            </div>
            <div className="min-w-[76px] sm:min-w-[92px] overflow-hidden">
              <div className="text-[10px] uppercase tracking-widest text-sky-200/80">Minor</div>
              <div className="font-mono-num text-xs sm:text-sm font-bold text-sky-200 tabular-nums truncate">
                {formatCurrencyCents(jackpotTiers.minor, false)}
              </div>
            </div>
            <div className="min-w-[82px] sm:min-w-[100px] overflow-hidden">
              <div className="text-[10px] uppercase tracking-widest text-emerald-200/85">Major</div>
              <div className="font-mono-num text-xs sm:text-sm font-bold text-emerald-300 tabular-nums truncate">
                {formatCurrencyCents(jackpotTiers.major, false)}
              </div>
            </div>
          </div>

          {/* Flagship Grand Jackpot */}
          <div className="flex flex-col sm:flex-row items-center justify-between lg:justify-end gap-1 sm:gap-4 flex-1 min-w-0">
            <div className="text-center sm:text-left shrink-0">
              <div className="font-display text-xs sm:text-sm font-bold tracking-[0.16em] text-amber-200 uppercase">
                Grand Jackpot
              </div>
              <div className="text-[10px] text-amber-100/75 hidden sm:block">
                5× 777777777 on any active line
              </div>
            </div>
            <div
              data-testid="jackpot-amount"
              data-jackpot-locked={isSpinning ? 'true' : 'false'}
              className="font-display text-2xl sm:text-4xl font-black tracking-wider text-amber-300 tabular-nums min-w-[230px] sm:min-w-[330px] text-center sm:text-right overflow-hidden whitespace-nowrap"
            >
              {formatCurrencyCents(jackpotTiers.grand, true)}
            </div>
          </div>
        </section>

        {/* Wallet Switcher & Balance Strip (Locked during spin to prevent cross-wallet exploits) */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/8 dark:bg-white/8 border border-black/8 dark:border-white/10">
            <button
              type="button"
              disabled={isSpinning}
              onClick={() => {
                if (isSpinningRef.current) return;
                setWalletMode('cash');
                audioEngine.playClick();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-60 disabled:pointer-events-none ${
                walletMode === 'cash'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              Virtual Cash
            </button>
            <button
              type="button"
              disabled={isSpinning}
              onClick={() => {
                if (isSpinningRef.current) return;
                setWalletMode('coins');
                audioEngine.playClick();
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-60 disabled:pointer-events-none ${
                walletMode === 'coins'
                  ? 'bg-amber-500 text-zinc-950 shadow-sm'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              <Coins className="w-3.5 h-3.5" />
              Fictive Coins
            </button>
          </div>

          <div className="flex items-center gap-4 text-xs sm:text-sm select-none">
            <div className="flex items-baseline gap-2">
              <span className="text-xs text-zinc-600 dark:text-zinc-400">
                {walletMode === 'cash' ? 'Demo Cash:' : 'Coins:'}
              </span>
              <span
                data-testid="wallet-balance"
                className={`font-mono-num text-base sm:text-lg font-bold tabular-nums min-w-[96px] text-right ${
                  walletMode === 'cash'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                {formatAmountForWallet(activeBalance, walletMode)}
              </span>
            </div>

            {profile.freeSpinsRemaining > 0 && (
              <span className="font-mono-num text-xs font-bold text-purple-700 dark:text-purple-300">
                {profile.freeSpinsRemaining} Free Spins (2×)
              </span>
            )}

            <button
              type="button"
              disabled={isSpinning}
              onClick={() => setRewardsOpen(true)}
              className="hidden sm:inline-flex items-center gap-1 font-mono-num text-xs font-semibold text-amber-700 dark:text-amber-300 hover:underline disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap"
            >
              <Ticket className="w-3.5 h-3.5" />
              {profile.bonusTickets} {profile.bonusTickets === 1 ? 'Ticket' : 'Tickets'}
            </button>
          </div>
        </div>

        {/* 5x4 Slot Reel Grid */}
        <SlotReelBoard
          grid={grid}
          spinningReels={spinningReels}
          settledReels={settledReels}
          lineWins={lastEvaluation?.lineWins || []}
          activeLines={activeLines}
          previewLineNumber={previewLineNumber}
          highlightWinningCycleIndex={highlightCycle}
          isFreeSpins={profile.freeSpinsRemaining > 0}
          nearMissReelActive={nearMissActive}
          floatingWinText={floatingWinText}
        />

        {/* Slim Status / Last Win Readout + Gamble 2x trigger */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/75 dark:bg-[#11131a]/90 border border-black/8 dark:border-white/8 text-xs sm:text-sm min-h-[40px]">
          <span
            data-testid="spin-status"
            className={`font-medium ${
              lastEvaluation && lastEvaluation.totalWinCents > 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-zinc-700 dark:text-zinc-300'
            }`}
          >
            {previewLineNumber !== null
              ? `Previewing Payline #${previewLineNumber} on the reels.`
              : statusMessage}
          </span>
          <div className="flex items-center gap-2.5 shrink-0">
            {previewLineNumber !== null && (
              <button
                type="button"
                onClick={() => setPreviewLineNumber(null)}
                className="text-xs font-semibold text-amber-700 dark:text-amber-300 hover:underline"
              >
                Clear Preview
              </button>
            )}
            {gambleAvailableAmount > 0 && !isSpinning && (
              <button
                type="button"
                onClick={() => {
                  setAutoSpinRemaining(null);
                  setGambleOpen(true);
                }}
                className="px-2.5 py-1 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition-colors whitespace-nowrap"
              >
                Gamble 2×
              </button>
            )}
            <span className="font-mono-num text-xs text-zinc-600 dark:text-zinc-400">
              Last Win:{' '}
              <strong className="text-zinc-900 dark:text-amber-300">
                {lastEvaluation ? formatAmountForWallet(lastEvaluation.totalWinCents, walletMode) : '—'}
              </strong>
            </span>
          </div>
        </div>

        {/* Unified Cabinet Control Deck */}
        <section
          aria-label="Slot Controls"
          className="rounded-2xl border border-black/10 dark:border-amber-500/25 bg-white/90 dark:bg-[#12151d]/95 p-3 sm:p-4 shadow-md"
        >
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr_auto] gap-3 items-center">
            {/* Paylines Selector (1 - 100) */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                <span>Paylines (1–100)</span>
                <div className="flex items-center gap-1">
                  {LINE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      disabled={isSpinning}
                      onClick={() => {
                        setActiveLines(preset);
                        audioEngine.playClick();
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num font-bold transition-colors ${
                        activeLines === preset
                          ? 'bg-amber-500 text-zinc-950'
                          : 'bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl bg-zinc-100 dark:bg-[#090b10] p-1 border border-black/8 dark:border-white/10">
                <button
                  type="button"
                  disabled={isSpinning || activeLines <= 1}
                  onClick={() => adjustLines(-5)}
                  aria-label="Decrease paylines"
                  className="w-10 h-10 rounded-lg flex items-center justify-center bg-white dark:bg-[#181c26] hover:bg-zinc-50 dark:hover:bg-[#222735] disabled:opacity-40 border border-black/5 dark:border-white/10 transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <div className="text-center flex-1">
                  <div data-testid="active-lines" className="font-mono-num text-base font-bold leading-tight">
                    {activeLines} Lines
                  </div>
                  <div className="font-mono-num text-[10px] text-zinc-500 dark:text-zinc-400">
                    of 100 max
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isSpinning || activeLines >= 100}
                  onClick={() => adjustLines(5)}
                  aria-label="Increase paylines"
                  className="w-10 h-10 rounded-lg flex items-center justify-center bg-white dark:bg-[#181c26] hover:bg-zinc-50 dark:hover:bg-[#222735] disabled:opacity-40 border border-black/5 dark:border-white/10 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Bet Level + / - ($0.10 multiplier per bet unit) */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
                <span>Bet × $0.10 / line</span>
                <span data-testid="total-bet" className="font-mono-num font-bold text-amber-800 dark:text-amber-300">
                  Total: {formatAmountForWallet(totalBetCents, walletMode)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl bg-zinc-100 dark:bg-[#090b10] p-1 border border-black/8 dark:border-white/10">
                <button
                  type="button"
                  disabled={isSpinning || betLevel <= MIN_BET_LEVEL}
                  onClick={() => adjustBet(-1)}
                  aria-label="Decrease bet level"
                  className="w-10 h-10 rounded-lg flex items-center justify-center bg-white dark:bg-[#181c26] hover:bg-zinc-50 dark:hover:bg-[#222735] disabled:opacity-40 border border-black/5 dark:border-white/10 transition-colors"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <div className="text-center flex-1">
                  <div data-testid="bet-level" className="font-mono-num text-base font-bold leading-tight">
                    Bet {betLevel} · {formatCurrencyCents(lineBetCents)}
                  </div>
                  <div className="font-mono-num text-[10px] text-zinc-500 dark:text-zinc-400">
                    ${(BET_UNIT_CENTS / 100).toFixed(2)} × {betLevel} per line
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isSpinning || betLevel >= MAX_BET_LEVEL}
                  onClick={() => adjustBet(1)}
                  aria-label="Increase bet level"
                  className="w-10 h-10 rounded-lg flex items-center justify-center bg-white dark:bg-[#181c26] hover:bg-zinc-50 dark:hover:bg-[#222735] disabled:opacity-40 border border-black/5 dark:border-white/10 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Turbo, Auto Spin & Primary Spin / Stop Spin Actions */}
            <div className="flex items-center gap-2 lg:pt-5 relative">
              <button
                type="button"
                disabled={isSpinning}
                onClick={() => {
                  if (isSpinningRef.current) return;
                  setTurboMode((prev) => !prev);
                  audioEngine.playClick();
                }}
                aria-label={turboMode ? 'Disable turbo spin speed' : 'Enable turbo spin speed'}
                aria-pressed={turboMode}
                className={`h-12 px-3 rounded-xl font-bold text-xs inline-flex items-center gap-1 border transition-colors whitespace-nowrap shrink-0 disabled:opacity-45 disabled:pointer-events-none ${
                  turboMode
                    ? 'bg-amber-500/20 border-amber-400 text-amber-800 dark:text-amber-200'
                    : 'bg-zinc-100 dark:bg-[#1b1f2b] hover:bg-zinc-200 dark:hover:bg-[#252a3a] border-black/10 dark:border-white/15 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                <Zap className={`w-4 h-4 ${turboMode ? 'fill-amber-400 text-amber-500' : ''}`} />
                <span className="hidden sm:inline">Turbo</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    if (autoSpinRemaining !== null) {
                      setAutoSpinRemaining(null);
                      audioEngine.playClick();
                    } else {
                      setAutoSpinMenuOpen((open) => !open);
                    }
                  }}
                  aria-label={autoSpinRemaining !== null ? 'Stop auto spin' : 'Open auto spin options'}
                  className={`h-12 px-4 rounded-xl font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 ${
                    autoSpinRemaining !== null
                      ? 'bg-rose-600 hover:bg-rose-500 border-rose-400 text-white'
                      : 'bg-zinc-100 dark:bg-[#1b1f2b] hover:bg-zinc-200 dark:hover:bg-[#252a3a] border-black/10 dark:border-white/15 text-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  <Repeat className="w-4 h-4" />
                  {autoSpinRemaining !== null
                    ? autoSpinRemaining === -1
                      ? 'Stop Auto (∞)'
                      : `Stop Auto (${autoSpinRemaining})`
                    : 'Auto Spin'}
                </button>

                {autoSpinMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Auto spin count presets"
                    className="absolute bottom-14 left-0 z-30 w-52 rounded-xl border border-black/10 dark:border-amber-500/35 bg-white dark:bg-[#161923] shadow-xl p-1.5 flex flex-col gap-1"
                  >
                    {[10, 25, 50, -1].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        role="menuitem"
                        onClick={() => startAutoSpin(preset)}
                        className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold hover:bg-amber-500/20 text-zinc-900 dark:text-zinc-100 transition-colors"
                      >
                        {preset === -1 ? 'Infinite Spins (∞)' : `${preset} Auto Spins`}
                      </button>
                    ))}
                    <div className="my-0.5 border-t border-black/10 dark:border-white/10" />
                    <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer select-none">
                      <span>Auto-Collect Mega Win</span>
                      <input
                        type="checkbox"
                        checked={autoCollectMega}
                        onChange={() => {
                          setAutoCollectMega((v) => !v);
                          audioEngine.playClick();
                        }}
                        className="accent-amber-500 w-3.5 h-3.5 cursor-pointer"
                      />
                    </label>
                  </div>
                )}
              </div>

              {isSpinning ? (
                <button
                  type="button"
                  onClick={handleStopSpin}
                  className="flex-1 lg:flex-none h-12 min-w-[146px] px-6 rounded-xl font-extrabold text-sm tracking-wide inline-flex items-center justify-center gap-2 bg-rose-600 hover:bg-rose-500 text-white border border-rose-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <Square className="w-4 h-4 fill-current" />
                  Stop Spin
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSpin}
                  className="flex-1 lg:flex-none h-12 min-w-[146px] px-6 rounded-xl font-extrabold text-sm tracking-wide inline-flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 border border-amber-300 shadow-md transition-colors whitespace-nowrap shrink-0"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {profile.freeSpinsRemaining > 0 ? 'Free Spin' : 'Spin'}
                </button>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 max-w-[1020px] mx-auto w-full px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-600 dark:text-zinc-400">
        <span>
          Entertainment simulation only · Virtual Cash &amp; Fictive Coins have no real-world monetary value.
        </span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={isSpinning}
            onClick={() => {
              setLegalError(null);
              setLegalOpen(true);
            }}
            className="underline decoration-amber-600/50 dark:decoration-amber-400/50 hover:text-amber-700 dark:hover:text-amber-300 disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap"
          >
            Legal Policy
          </button>
          {/* Mobile volume mute shortcut */}
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="lg:hidden inline-flex items-center gap-1 hover:text-amber-600 dark:hover:text-amber-300"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            {muted ? 'Muted' : 'Sound On'}
          </button>
          <span className="hidden sm:inline">Space: Spin / Stop · Esc: Close</span>
        </div>
      </footer>

      {/* Modals & Celebrations */}
      <WinBannerOverlay
        tier={bannerState.tier}
        amount={bannerState.amount}
        walletMode={walletMode}
        autoCollectMega={autoCollectMega}
        onToggleAutoCollectMega={() => {
          setAutoCollectMega((v) => !v);
          audioEngine.playClick();
        }}
        onDismiss={(autoCollected) => {
          const collectedAmount = bannerState.amount;
          const collectedTier = bannerState.tier;
          setBannerState({ tier: 'none', amount: 0 });
          if (autoCollected && collectedTier === 'mega') {
            audioEngine.playCoinClaim();
            setStatusMessage(
              `Mega Win auto-collected! +${formatAmountForWallet(collectedAmount, pendingWalletModeRef.current)}`
            );
          }
        }}
      />

      <RewardsModal
        open={rewardsOpen}
        refillStatus={refillStatus}
        taskProgress={taskProgress}
        claimedTasks={claimedTasks}
        bonusTickets={profile.bonusTickets}
        onClose={() => setRewardsOpen(false)}
        onClaimHourly={handleClaimHourly}
        onClaimTask={handleClaimTask}
        onOpenWheel={() => {
          setRewardsOpen(false);
          setWheelOpen(true);
        }}
        onOpenVault={() => {
          setRewardsOpen(false);
          setVaultOpen(true);
        }}
      />

      <PaytableModal
        open={paytableOpen}
        betLevel={betLevel}
        activeLines={activeLines}
        onClose={() => setPaytableOpen(false)}
        onPreviewLine={(lineNum) => setPreviewLineNumber(lineNum)}
      />

      <LuckyWheelModal
        open={wheelOpen}
        bonusTickets={profile.bonusTickets}
        onClose={() => setWheelOpen(false)}
        onConsumeTicket={handleConsumeTicket}
        onAwardPrize={handleAwardWheelPrize}
      />

      <VaultBonusModal
        open={vaultOpen}
        bonusTickets={profile.bonusTickets}
        onClose={() => setVaultOpen(false)}
        onConsumeTicket={handleConsumeTicket}
        onAwardVaultTotals={handleAwardVaultTotals}
      />

      <MemberModal
        open={memberOpen}
        isSignedIn={Boolean(authUser)}
        userEmail={authUser?.email || null}
        profile={profile}
        authError={authError}
        authLoading={authLoading}
        onClose={() => setMemberOpen(false)}
        onSignInGoogle={handleSignInGoogle}
        onSignOut={handleSignOut}
        onResetDemoCash={handleResetDemoCash}
      />

      <SpinHistoryModal
        open={historyOpen}
        records={spinHistory}
        onClose={() => setHistoryOpen(false)}
      />

      <GoogleChatModal open={chatOpen} onClose={() => setChatOpen(false)} />
      <GoogleClassroomModal open={classroomOpen} onClose={() => setClassroomOpen(false)} />
      <GoogleFormsModal open={formsOpen} onClose={() => setFormsOpen(false)} />

      <LegalPolicyModal
        open={legalOpen}
        isSignedIn={Boolean(authUser)}
        policies={legalPolicies}
        latestAcceptance={policyAcceptance}
        saving={legalSaving}
        error={legalError}
        onClose={() => setLegalOpen(false)}
        onAcceptAll={async (version) => {
          setLegalError(null);
          setLegalSaving(true);
          try {
            if (authUser && authUser.emailVerified) {
              const saved = await recordMemberPolicyAcceptance(authUser.uid, version);
              if (saved) {
                setPolicyAcceptance(saved);
                saveLocalPolicyAcceptance(saved);
                setStatusMessage(`Legal Policy v${saved.policyVersion} accepted & saved.`);
              }
            } else {
              const localRec: PolicyAcceptanceRecord = {
                id: `local_${Date.now()}`,
                policyVersion: version,
                acceptedTerms: true,
                acceptedPrivacy: true,
                acceptedVirtualOnly: true,
                acceptedAtMs: Date.now(),
              };
              setPolicyAcceptance(localRec);
              saveLocalPolicyAcceptance(localRec);
              setStatusMessage(`Legal Policy v${version} acknowledged on this device.`);
            }
          } catch {
            setLegalError('Unable to save policy acceptance right now. Please try again.');
          } finally {
            setLegalSaving(false);
          }
        }}
      />

      <CardGambleModal
        open={gambleOpen}
        initialAmount={gambleAvailableAmount}
        walletMode={walletMode}
        onClose={(finalAmount) => {
          setGambleOpen(false);
          const original = gambleAvailableAmount;
          setGambleAvailableAmount(0);
          if (original <= 0) return;
          const delta = finalAmount - original;
          if (delta === 0) return;
          const prev = profileRef.current;
          const mode = walletModeRef.current;
          const nextProfile: MemberProfileState = {
            ...prev,
            cashBalanceCents:
              mode === 'cash' ? Math.max(0, prev.cashBalanceCents + delta) : prev.cashBalanceCents,
            fictiveCoins:
              mode === 'coins' ? Math.max(0, prev.fictiveCoins + delta) : prev.fictiveCoins,
            biggestWinCents: Math.max(prev.biggestWinCents, finalAmount),
          };
          setProfile(nextProfile);
          persistProfile(nextProfile, finalAmount > prev.biggestWinCents);
          setStatusMessage(
            finalAmount > 0
              ? `Gamble collected ${formatAmountForWallet(finalAmount, mode)}!`
              : 'Card gamble missed — win forfeited.'
          );
          if (finalAmount > original) {
            setCelebrationIntensity('big');
            setCelebrationBurstKey((k) => k + 1);
          }
        }}
      />
    </div>
  );
}
