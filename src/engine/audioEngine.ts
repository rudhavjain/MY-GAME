export class RacingAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private tireGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;

  private musicTimer: number | null = null;
  private initialized = false;
  private muted = false;

  private masterVol = 0.7;
  private engineVol = 0.8;
  private musicVol = 0.35;

  public init(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.masterVol;
      this.masterGain.connect(ctx.destination);

      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineGain.connect(this.masterGain);

      this.sfxGain = ctx.createGain();
      this.sfxGain.gain.value = 0.85;
      this.sfxGain.connect(this.masterGain);

      this.musicGain = ctx.createGain();
      this.musicGain.gain.value = this.musicVol * 0.25;
      this.musicGain.connect(this.masterGain);

      // F1 V6 Hybrid engine oscillator stack
      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 1200;
      this.engineFilter.Q.value = 2.5;
      this.engineFilter.connect(this.engineGain);

      this.osc1 = ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc1.frequency.value = 95;
      this.osc1.connect(this.engineFilter);
      this.osc1.start();

      this.osc2 = ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc2.frequency.value = 190;
      this.osc2.connect(this.engineFilter);
      this.osc2.start();

      this.turboOsc = ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 600;
      const turboGain = ctx.createGain();
      turboGain.gain.value = 0.08;
      this.turboOsc.connect(turboGain);
      turboGain.connect(this.engineGain);
      this.turboOsc.start();

      // Tire squeal / scrub noise generator
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      this.tireFilter = ctx.createBiquadFilter();
      this.tireFilter.type = 'bandpass';
      this.tireFilter.frequency.value = 1100;
      this.tireFilter.Q.value = 4.2;

      this.tireGain = ctx.createGain();
      this.tireGain.gain.value = 0;

      whiteNoise.connect(this.tireFilter);
      this.tireFilter.connect(this.tireGain);
      this.tireGain.connect(this.sfxGain);
      whiteNoise.start();

      this.startAmbientMusicLoop();
      this.initialized = true;
    } catch {
      // Audio unsupported
    }
  }

  public setVolumes(master: number, engine: number, music: number): void {
    this.masterVol = master;
    this.engineVol = engine;
    this.musicVol = music;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : master, this.ctx.currentTime, 0.05);
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(music * 0.24, this.ctx.currentTime, 0.1);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.masterVol, this.ctx.currentTime, 0.05);
    }
  }

  public updateDrivingAudio(
    rpm: number,
    maxRpm: number,
    throttle: number,
    tireSlip: number,
    isRacingActive: boolean,
  ): void {
    if (!this.initialized || !this.ctx || !this.osc1 || !this.osc2 || !this.turboOsc || !this.engineGain || !this.engineFilter || !this.tireGain) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!isRacingActive) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.tireGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const rpmNorm = Math.max(0.15, Math.min(1.05, rpm / maxRpm));
    const baseFreq = 68 + rpmNorm * 245;
    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.03);
    this.osc2.frequency.setTargetAtTime(baseFreq * 1.99, now, 0.03);
    this.turboOsc.frequency.setTargetAtTime(420 + rpmNorm * 1850, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(750 + rpmNorm * 2400 + throttle * 600, now, 0.04);

    const targetEngineGain = (0.08 + throttle * 0.14 + rpmNorm * 0.07) * this.engineVol;
    this.engineGain.gain.setTargetAtTime(targetEngineGain, now, 0.04);

    const clampedSlip = Math.max(0, Math.min(1, tireSlip));
    this.tireGain.gain.setTargetAtTime(clampedSlip * 0.12, now, 0.05);
  }

  public playShift(): void {
    if (!this.initialized || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.06);
    g.gain.setValueAtTime(0.15 * this.engineVol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playCollision(intensity: number): void {
    if (!this.initialized || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const amp = Math.min(0.45, 0.12 + intensity * 0.3);

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    g.gain.setValueAtTime(amp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playStartBeep(isGo = false): void {
    if (!this.initialized || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.35 : 0.14));
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.38 : 0.16));
  }

  public playRadioBeep(): void {
    if (!this.initialized || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1240, now);
    osc.frequency.setValueAtTime(980, now + 0.06);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playPitWheelGun(): void {
    if (!this.initialized || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.12);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  private startAmbientMusicLoop(): void {
    if (this.musicTimer !== null) return;
    const notes = [130.81, 164.81, 196.0, 246.94, 220.0, 174.61];
    let idx = 0;

    const tickMusic = () => {
      if (!this.ctx || !this.musicGain || this.musicVol <= 0.01) return;
      if (this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[idx % notes.length], now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.08, now + 0.4);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 1.85);
      idx++;
    };

    this.musicTimer = window.setInterval(tickMusic, 1900);
  }

  public dispose(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    try {
      this.osc1?.stop();
      this.osc2?.stop();
      this.turboOsc?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.initialized = false;
  }
}
