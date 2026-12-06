const STORAGE_KEY = 'kanto_sanctum_audio_v1';

interface AudioPrefs {
  muted: boolean;
  volume: number;
}

class RetroAudioEngine {
  private ctx: AudioContext | null = null;
  private prefs: AudioPrefs = { muted: false, volume: 0.35 };

  constructor() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.prefs = {
          muted: Boolean(parsed.muted),
          volume: typeof parsed.volume === 'number' ? Math.min(1, Math.max(0, parsed.volume)) : 0.35,
        };
      }
    } catch {
      // Ignore storage errors
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.prefs.muted || this.prefs.volume <= 0.001) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getPrefs(): AudioPrefs {
    return { ...this.prefs };
  }

  public setPrefs(next: Partial<AudioPrefs>): AudioPrefs {
    this.prefs = {
      muted: next.muted ?? this.prefs.muted,
      volume: next.volume !== undefined ? Math.min(1, Math.max(0, next.volume)) : this.prefs.volume,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.prefs));
    } catch {
      // Ignore
    }
    return this.getPrefs();
  }

  private tone(
    type: OscillatorType,
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainScale = 0.25,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);

    const peak = this.prefs.volume * gainScale;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noise(duration: number, gainScale = 0.25, filterFreq = 900) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(this.prefs.volume * gainScale, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  public shoot() {
    this.tone('triangle', 540, 210, 0.08, 0.22);
  }

  public gastlySpit() {
    this.tone('sine', 660, 290, 0.14, 0.18);
    this.tone('triangle', 380, 170, 0.14, 0.12, 0.02);
  }

  public hitEnemy() {
    this.tone('square', 220, 110, 0.06, 0.16);
  }

  public enemyDie() {
    this.tone('sawtooth', 260, 75, 0.14, 0.2);
    this.noise(0.09, 0.14, 1200);
  }

  public playerHurt() {
    this.tone('sawtooth', 180, 70, 0.22, 0.34);
    this.noise(0.16, 0.22, 600);
  }

  public dash() {
    this.noise(0.12, 0.22, 1800);
    this.tone('triangle', 320, 580, 0.1, 0.18);
  }

  public claw() {
    this.noise(0.1, 0.25, 2600);
    this.tone('sawtooth', 480, 180, 0.11, 0.22);
  }

  public special() {
    this.noise(0.28, 0.28, 1400);
    this.tone('sawtooth', 240, 520, 0.24, 0.22);
    this.tone('triangle', 520, 180, 0.25, 0.2, 0.08);
  }

  public bombExplode() {
    this.noise(0.35, 0.4, 420);
    this.tone('sine', 130, 38, 0.32, 0.38);
  }

  public pickup(kind: 'xp' | 'coin' | 'heart' | 'item') {
    if (kind === 'xp') {
      this.tone('sine', 640, 880, 0.06, 0.12);
    } else if (kind === 'coin') {
      this.tone('square', 880, 1320, 0.09, 0.15);
    } else if (kind === 'heart') {
      this.tone('triangle', 520, 780, 0.12, 0.2);
    } else {
      this.tone('triangle', 523, 659, 0.12, 0.22, 0);
      this.tone('triangle', 659, 784, 0.12, 0.22, 0.1);
      this.tone('triangle', 784, 1046, 0.22, 0.25, 0.2);
    }
  }

  public secretReveal() {
    const notes = [392, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((n, i) => this.tone('triangle', n, n * 1.01, 0.16, 0.22, i * 0.075));
  }

  public levelUp() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, i) => this.tone('square', n, n, 0.12, 0.18, i * 0.07));
  }

  public evolve() {
    const notes = [261.6, 329.6, 392, 523.25, 659.25, 784, 1046.5];
    notes.forEach((n, i) => this.tone('triangle', n, n * 1.02, 0.18, 0.24, i * 0.08));
  }

  public doorOpen() {
    this.tone('triangle', 240, 420, 0.14, 0.2);
  }
}

export const audio = new RetroAudioEngine();
