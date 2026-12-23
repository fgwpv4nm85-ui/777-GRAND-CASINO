/**
 * Synthesized Web Audio API sound effects engine for Royal 777 Grand.
 * Zero external audio assets needed — works offline and respects master volume + mute.
 */

class CasinoAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private volume = 0.65;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setVolume(next: number) {
    this.volume = Math.max(0, Math.min(1, next));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public setMuted(next: boolean) {
    this.muted = next;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainLevel = 0.16,
    delay = 0,
    endFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || this.muted || this.volume <= 0.001) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainLevel, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playClick() {
    this.playTone(620, 0.06, 'triangle', 0.1, 0, 420);
  }

  public playBetChange(up: boolean) {
    this.playTone(up ? 520 : 380, 0.075, 'triangle', 0.12, 0, up ? 740 : 280);
  }

  public playSpinStart() {
    this.playTone(220, 0.12, 'sawtooth', 0.07, 0, 480);
    this.playTone(340, 0.1, 'triangle', 0.1, 0.05, 620);
  }

  public playReelStop(reelIndex: number) {
    const baseFreq = 135 + reelIndex * 18;
    this.playTone(baseFreq, 0.11, 'square', 0.08, 0, 68);
    this.playTone(baseFreq * 2.2, 0.05, 'triangle', 0.07, 0, baseFreq);
  }

  public playStopSpinSnap() {
    this.playTone(300, 0.09, 'square', 0.1, 0, 95);
    this.playTone(180, 0.12, 'triangle', 0.12, 0.02, 70);
  }

  public playSpinTick() {
    this.playTone(880 + Math.random() * 140, 0.03, 'triangle', 0.04, 0, 520);
  }

  public playWinSmall() {
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.18, 'triangle', 0.15, idx * 0.075);
    });
  }

  public playWinBig() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.28, 'triangle', 0.17, idx * 0.07);
      this.playTone(f / 2, 0.26, 'sine', 0.08, idx * 0.07);
    });
  }

  public playJackpotFanfare() {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093];
    chord.forEach((f, idx) => {
      this.playTone(f, 0.55, 'sawtooth', 0.1, idx * 0.09);
      this.playTone(f, 0.65, 'triangle', 0.16, idx * 0.09 + 0.04);
    });
    // Second triumphant arpeggio wave
    [783.99, 1046.5, 1318.5, 1567.98].forEach((f, idx) => {
      this.playTone(f, 0.7, 'triangle', 0.18, 0.7 + idx * 0.08);
    });
  }

  public playBonusTrigger() {
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((f, idx) => {
      this.playTone(f, 0.26, 'sine', 0.16, idx * 0.08);
    });
  }

  public playCoinClaim() {
    this.playTone(987.77, 0.11, 'sine', 0.15, 0);
    this.playTone(1318.51, 0.24, 'triangle', 0.18, 0.09);
  }

  public playWheelTick() {
    this.playTone(760, 0.035, 'square', 0.055, 0, 320);
  }

  public playVaultOpen(isLock: boolean) {
    if (isLock) {
      this.playTone(210, 0.24, 'sawtooth', 0.13, 0, 90);
      this.playTone(140, 0.28, 'triangle', 0.14, 0.08, 65);
    } else {
      this.playTone(659.25, 0.16, 'triangle', 0.16, 0);
      this.playTone(987.77, 0.25, 'triangle', 0.18, 0.08);
    }
  }

  public playTensionBuild() {
    this.playTone(260, 0.35, 'sawtooth', 0.055, 0, 520);
    this.playTone(390, 0.35, 'triangle', 0.07, 0.08, 780);
  }

  public playCardFlip() {
    this.playTone(420, 0.07, 'triangle', 0.09, 0, 720);
  }

  public playCardWin() {
    this.playTone(587.33, 0.14, 'triangle', 0.15, 0);
    this.playTone(880, 0.26, 'triangle', 0.18, 0.08);
  }

  public playCardLose() {
    this.playTone(260, 0.2, 'sawtooth', 0.1, 0, 140);
  }
}

export const audioEngine = new CasinoAudioEngine();
