// Enhanced synthesized tabletop sound effects using Web Audio API

const STORAGE_ENABLED_KEY = "monopoly_sound_enabled";
const STORAGE_VOLUME_KEY = "monopoly_sound_volume";

class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private soundEnabled: boolean = true;
  private volume: number = 0.75;
  private initializedPrefs: boolean = false;

  private loadPrefs() {
    if (this.initializedPrefs || typeof window === "undefined") return;
    this.initializedPrefs = true;
    try {
      const savedEnabled = localStorage.getItem(STORAGE_ENABLED_KEY);
      if (savedEnabled !== null) {
        this.soundEnabled = savedEnabled === "true";
      }
      const savedVol = localStorage.getItem(STORAGE_VOLUME_KEY);
      if (savedVol !== null) {
        const parsed = Number(savedVol);
        if (!Number.isNaN(parsed)) {
          this.volume = Math.max(0, Math.min(1, parsed));
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  private getContext(): { ctx: AudioContext; out: GainNode } | null {
    this.loadPrefs();
    if (!this.soundEnabled || this.volume <= 0) return null;
    if (typeof window === "undefined") return null;

    if (!this.ctx) {
      const AudioContextClass =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioContextClass) {
        this.ctx = new AudioContextClass();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.volume;
        this.masterGain.connect(this.ctx.destination);
      }
    }

    if (!this.ctx || !this.masterGain) return null;

    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    return { ctx: this.ctx, out: this.masterGain };
  }

  public toggleSound(enabled?: boolean): boolean {
    this.loadPrefs();
    this.soundEnabled = enabled !== undefined ? enabled : !this.soundEnabled;
    try {
      localStorage.setItem(STORAGE_ENABLED_KEY, String(this.soundEnabled));
    } catch {
      // ignore
    }
    if (this.soundEnabled) {
      this.playClick();
    }
    return this.soundEnabled;
  }

  public setVolume(nextVol: number): number {
    this.loadPrefs();
    this.volume = Math.max(0, Math.min(1, nextVol));
    if (this.volume > 0 && !this.soundEnabled) {
      this.soundEnabled = true;
    }
    try {
      localStorage.setItem(STORAGE_VOLUME_KEY, String(this.volume));
      localStorage.setItem(STORAGE_ENABLED_KEY, String(this.soundEnabled));
    } catch {
      // ignore
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
    return this.volume;
  }

  public isEnabled(): boolean {
    this.loadPrefs();
    return this.soundEnabled;
  }

  public getVolume(): number {
    this.loadPrefs();
    return this.volume;
  }

  private playNoiseBurst(
    ctx: AudioContext,
    out: GainNode,
    startTime: number,
    duration: number,
    filterFreq: number,
    gainPeak: number,
    filterType: BiquadFilterType = "bandpass"
  ) {
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.45));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, startTime);
    filter.Q.setValueAtTime(1.8, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    noise.start(startTime);
    noise.stop(startTime + duration);
  }

  // Subtle UI click
  public playClick() {
    const audio = this.getContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(780, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 0.035);
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);

    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  // Realistic wooden dice rattle with decelerating bounces
  public playDiceRoll() {
    const audio = this.getContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const offsets = [0, 0.055, 0.115, 0.18, 0.255, 0.34, 0.435];

    offsets.forEach((offset, idx) => {
      const t = ctx.currentTime + offset;
      const intensity = 1 - idx * 0.1;

      // Wooden impact resonance
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      const baseFreq = 260 + Math.random() * 260;
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, t + 0.045);

      gain.gain.setValueAtTime(0.18 * intensity, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.055);

      // Ivory click noise
      this.playNoiseBurst(ctx, out, t, 0.035, 1600 + Math.random() * 900, 0.14 * intensity);
    });
  }

  // Pawn hop sound on board
  public playTokenStep(stepIndex: number = 0) {
    const audio = this.getContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    const pitch = 320 + Math.min(stepIndex, 12) * 24;
    osc.frequency.setValueAtTime(pitch, t);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.65, t + 0.055);

    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  // Crisp cash register / buy / collect chime
  public playCashSound() {
    const audio = this.getContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const notes = [587.33, 739.99, 880, 1174.66]; // D5, F#5, A5, D6

    notes.forEach((freq, idx) => {
      const t = ctx.currentTime + idx * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  }

  // Paying rent / tax sound
  public playRentPay() {
    const audio = this.getContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const notes = [523.25, 415.3, 349.23];

    notes.forEach((freq, idx) => {
      const t = ctx.currentTime + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  // Build house / hotel construction sound
  public playBuildSound() {
    const audio = this.getContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const now = ctx.currentTime;

    // Two crisp hammer taps
    [0, 0.11].forEach((offset) => {
      const t = now + offset;
      this.playNoiseBurst(ctx, out, t, 0.045, 950, 0.18);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(110, t + 0.05);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.065);
    });

    // Bright completion chord
    [523.25, 659.25, 783.99].forEach((freq) => {
      const t = now + 0.22;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  // Demolish / mortgage sound
  public playDemolishSound() {
    const audio = this.getContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    this.playNoiseBurst(ctx, out, t, 0.18, 420, 0.22, "lowpass");

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(65, t + 0.22);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  // Card draw / flip whoosh + sparkle
  public playCardSound() {
    const audio = this.getContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    this.playNoiseBurst(ctx, out, t, 0.11, 2400, 0.14, "highpass");

    [523.25, 783.99].forEach((freq, idx) => {
      const noteTime = t + 0.06 + idx * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, noteTime);
      gain.gain.setValueAtTime(0.12, noteTime);
      gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.2);
      osc.connect(gain);
      gain.connect(out);
      osc.start(noteTime);
      osc.stop(noteTime + 0.22);
    });
  }

  // Jail iron door slam
  public playJailSound() {
    const audio = this.getContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    this.playNoiseBurst(ctx, out, t, 0.16, 1200, 0.22);

    [160, 237, 92].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, t + 0.38);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.42);
    });
  }

  // Gentle turn notification chime
  public playTurnNotify() {
    const audio = this.getContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const notes = [659.25, 987.77]; // E5 -> B5

    notes.forEach((freq, idx) => {
      const t = ctx.currentTime + idx * 0.1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  // Trade proposal / accept ping
  public playTradePing() {
    const audio = this.getContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const notes = [783.99, 1046.5, 1318.5];

    notes.forEach((freq, idx) => {
      const t = ctx.currentTime + idx * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  // Soft chat message pop
  public playChatPop() {
    const audio = this.getContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(860, t + 0.06);
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  // Dramatic bankruptcy sound
  public playBankruptSound() {
    const audio = this.getContext();
    if (!audio) return;
    const { ctx, out } = audio;
    const notes = [
      { freq: 311.13, dur: 0.2 },
      { freq: 293.66, dur: 0.2 },
      { freq: 277.18, dur: 0.2 },
      { freq: 233.08, dur: 0.5 },
    ];
    let t = ctx.currentTime;
    notes.forEach((note) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(note.freq, t);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + note.dur);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + note.dur + 0.02);
      t += note.dur * 0.95;
    });
  }

  // Victory fanfare
  public playFanfare() {
    const audio = this.getContext();
    if (!audio) return;
    const { ctx, out } = audio;

    const melody = [
      { freq: 523.25, dur: 0.14 },
      { freq: 659.25, dur: 0.14 },
      { freq: 783.99, dur: 0.14 },
      { freq: 1046.5, dur: 0.22 },
      { freq: 783.99, dur: 0.12 },
      { freq: 1046.5, dur: 0.5 },
    ];

    let t = ctx.currentTime;
    melody.forEach((note) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(note.freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + note.dur);

      osc.connect(gain);
      gain.connect(out);

      osc.start(t);
      osc.stop(t + note.dur + 0.02);
      t += note.dur * 1.05;
    });
  }
}

export const sounds = new SoundManager();
