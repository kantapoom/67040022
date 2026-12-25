import { WeaponKind } from './types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer() {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 0.5;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private canPlay(): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  public playShoot(kind: WeaponKind, isAlly = false) {
    const ctx = this.canPlay();
    if (!ctx) return;
    const now = ctx.currentTime;
    const volScale = isAlly ? 0.25 : 1;

    if (kind === 'shotgun') {
      this.playNoise(0.11, 680, 0.14 * volScale, now);
      this.playTone('sawtooth', 165, 58, 0.11, 0.08 * volScale, now);
    } else if (kind === 'smg') {
      this.playNoise(0.045, 1750, 0.065 * volScale, now);
      this.playTone('square', 420 + Math.random() * 80, 150, 0.045, 0.04 * volScale, now);
    } else if (kind === 'railgun') {
      this.playTone('triangle', 960, 260, 0.13, 0.09 * volScale, now);
      this.playTone('sine', 1680, 520, 0.09, 0.06 * volScale, now);
    } else {
      this.playTone('sawtooth', 360, 120, 0.12, 0.075 * volScale, now);
      this.playNoise(0.07, 1100, 0.055 * volScale, now);
    }
  }

  public playExplosion() {
    const ctx = this.canPlay();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoise(0.24, 340, 0.17, now);
    this.playTone('sawtooth', 130, 32, 0.24, 0.12, now);
  }

  public playZombieHit() {
    const ctx = this.canPlay();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone('square', 190 + Math.random() * 70, 90, 0.045, 0.035, now);
  }

  public playZombieDie(isBig = false) {
    const ctx = this.canPlay();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (isBig) {
      this.playNoise(0.28, 280, 0.18, now);
      this.playTone('sawtooth', 150, 38, 0.3, 0.12, now);
    } else {
      this.playNoise(0.09, 520, 0.08, now);
      this.playTone('triangle', 260 + Math.random() * 60, 75, 0.09, 0.05, now);
    }
  }

  public playPlayerHurt() {
    const ctx = this.canPlay();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone('sawtooth', 220, 75, 0.18, 0.14, now);
    this.playNoise(0.12, 390, 0.1, now);
  }

  public playDash() {
    const ctx = this.canPlay();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoise(0.13, 1400, 0.075, now);
    this.playTone('sine', 300, 620, 0.09, 0.045, now);
  }

  public playReload() {
    const ctx = this.canPlay();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone('square', 520, 740, 0.045, 0.04, now);
    this.playTone('square', 740, 920, 0.05, 0.045, now + 0.08);
  }

  public playPickup(kind: 'coin' | 'heal' | 'power') {
    const ctx = this.canPlay();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (kind === 'coin') {
      this.playTone('sine', 780, 1080, 0.07, 0.05, now);
    } else if (kind === 'heal') {
      this.playTone('triangle', 523, 659, 0.08, 0.065, now);
      this.playTone('triangle', 659, 784, 0.1, 0.065, now + 0.07);
    } else {
      this.playTone('square', 523, 784, 0.07, 0.055, now);
      this.playTone('square', 784, 1046, 0.12, 0.055, now + 0.06);
    }
  }

  public playWaveClear() {
    const ctx = this.canPlay();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [440, 554, 659, 880];
    notes.forEach((n, idx) => {
      this.playTone('triangle', n, n, 0.14, 0.065, now + idx * 0.09);
    });
  }

  public playBossSpawn() {
    const ctx = this.canPlay();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone('sawtooth', 140, 70, 0.45, 0.12, now);
    this.playTone('square', 98, 52, 0.5, 0.08, now + 0.1);
  }

  public playGameOver() {
    const ctx = this.canPlay();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392, 349, 311, 261];
    notes.forEach((n, idx) => {
      this.playTone('triangle', n, n * 0.96, 0.22, 0.08, now + idx * 0.14);
    });
  }

  public playClick() {
    const ctx = this.canPlay();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone('sine', 640, 820, 0.04, 0.045, now);
  }

  private playTone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    gainVal: number,
    startTime: number
  ) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    gain.gain.setValueAtTime(gainVal, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }

  private playNoise(duration: number, cutoffFreq: number, gainVal: number, startTime: number) {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffFreq, startTime);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(startTime);
    src.stop(startTime + duration + 0.01);
  }
}

export const soundEngine = new SoundEngine();
