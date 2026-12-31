/**
 * Procedural Web Audio synthesizer for twin-turbofan Airbus A320neo engine hum,
 * airframe wind rush, subtle avionics clicks, and stall/terrain warnings.
 * Zero external audio files required.
 */
export class FlightAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOscLow: OscillatorNode | null = null;
  private engineOscHigh: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private jetFilter: BiquadFilterNode | null = null;
  private jetGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private initialized = false;
  private muted = false;
  private lastAlertTime = 0;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.28;
      master.connect(ctx.destination);
      this.masterGain = master;

      // White noise buffer shared by jet exhaust and airframe wind rush
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // Low turbofan core hum
      const oscLow = ctx.createOscillator();
      oscLow.type = 'sawtooth';
      oscLow.frequency.value = 62;
      const oscHigh = ctx.createOscillator();
      oscHigh.type = 'triangle';
      oscHigh.frequency.value = 185;
      const coreFilter = ctx.createBiquadFilter();
      coreFilter.type = 'lowpass';
      coreFilter.frequency.value = 340;
      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.08;
      oscLow.connect(coreFilter);
      oscHigh.connect(coreFilter);
      coreFilter.connect(engineGain);
      engineGain.connect(master);
      oscLow.start();
      oscHigh.start();

      // Jet exhaust roar
      const jetSource = ctx.createBufferSource();
      jetSource.buffer = noiseBuffer;
      jetSource.loop = true;
      const jetFilter = ctx.createBiquadFilter();
      jetFilter.type = 'bandpass';
      jetFilter.frequency.value = 260;
      jetFilter.Q.value = 0.7;
      const jetGain = ctx.createGain();
      jetGain.gain.value = 0.08;
      jetSource.connect(jetFilter);
      jetFilter.connect(jetGain);
      jetGain.connect(master);
      jetSource.start();

      // Slipstream wind noise
      const windSource = ctx.createBufferSource();
      windSource.buffer = noiseBuffer;
      windSource.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'highpass';
      windFilter.frequency.value = 680;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.03;
      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSource.start();

      this.engineOscLow = oscLow;
      this.engineOscHigh = oscHigh;
      this.engineGain = engineGain;
      this.jetFilter = jetFilter;
      this.jetGain = jetGain;
      this.windFilter = windFilter;
      this.windGain = windGain;
      this.initialized = true;
    } catch {
      // Ignore Web Audio errors on restricted devices
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.28, this.ctx.currentTime, 0.08);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public update(n1: number, airspeedKt: number, isCockpit: boolean, alert: 'none' | 'stall' | 'terrain' | 'overspeed'): void {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    const clampedN1 = Math.max(0.05, Math.min(1, n1));
    const speedFactor = Math.max(0, Math.min(1.4, airspeedKt / 260));
    const cockpitDamp = isCockpit ? 0.58 : 1.0;

    if (this.engineOscLow && this.engineOscHigh && this.engineGain) {
      this.engineOscLow.frequency.setTargetAtTime(48 + clampedN1 * 64, now, 0.12);
      this.engineOscHigh.frequency.setTargetAtTime(140 + clampedN1 * 290, now, 0.12);
      this.engineGain.gain.setTargetAtTime((0.06 + clampedN1 * 0.14) * cockpitDamp, now, 0.12);
    }
    if (this.jetFilter && this.jetGain) {
      this.jetFilter.frequency.setTargetAtTime(180 + clampedN1 * 520, now, 0.14);
      this.jetGain.gain.setTargetAtTime((0.04 + clampedN1 * 0.22) * cockpitDamp, now, 0.14);
    }
    if (this.windFilter && this.windGain) {
      this.windFilter.frequency.setTargetAtTime(520 + speedFactor * 600, now, 0.15);
      this.windGain.gain.setTargetAtTime(0.015 + speedFactor * 0.11, now, 0.15);
    }

    // Gentle GPWS-style warning chirp (rate-limited so it is never grating)
    if (alert !== 'none' && !this.muted && now - this.lastAlertTime > 1.35) {
      this.lastAlertTime = now;
      this.playTone(alert === 'terrain' ? 620 : alert === 'stall' ? 880 : 1040, 0.11, 0.11);
    }
  }

  public playClick(): void {
    if (!this.initialized || this.muted || !this.ctx) return;
    this.playTone(760, 0.035, 0.045);
  }

  public playImpact(): void {
    if (!this.initialized || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.45);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(gain);
    gain.connect(this.masterGain ?? this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.52);
  }

  private playTone(freq: number, duration: number, volume: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain ?? this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public dispose(): void {
    try {
      this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.initialized = false;
  }
}
