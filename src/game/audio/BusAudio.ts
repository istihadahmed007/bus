/**
 * Procedural Web Audio synthesizer for Bus Simulator Bangladesh:
 * - Multi-layered inline-6 turbo-diesel bus engine (3 harmonic oscillators + diesel pulse LFO + turbo whistle)
 * - Speed & wetness-reactive tire/road rolling noise + monsoon rain ambient wash
 * - Classic Bangladeshi multi-harmonic intercity coach pressure horn
 * - Proximity traffic passing doppler whoosh + occasional CNG/truck/coach passing horns
 * - Air-brake pneumatic hiss, pneumatic door cylinder hiss, indicator relay tick-clack, wiper sweep & bump thud
 */
export class BusAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineOscA: OscillatorNode | null = null;
  private engineOscB: OscillatorNode | null = null;
  private engineOscC: OscillatorNode | null = null;
  private dieselPulseOsc: OscillatorNode | null = null;
  private dieselPulseGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;

  private hornGain: GainNode | null = null;
  private hornOscA: OscillatorNode | null = null;
  private hornOscB: OscillatorNode | null = null;
  private hornOscC: OscillatorNode | null = null;

  private rainSource: AudioBufferSourceNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;

  private roadSource: AudioBufferSourceNode | null = null;
  private roadFilter: BiquadFilterNode | null = null;
  private roadGain: GainNode | null = null;

  private trafficSource: AudioBufferSourceNode | null = null;
  private trafficFilter: BiquadFilterNode | null = null;
  private trafficGain: GainNode | null = null;

  private muted = false;
  private paused = false;
  private initialized = false;
  private wasBraking = false;
  private hornActive = false;
  private lastTrafficHornAt = 0;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted || this.paused ? 0 : 0.44;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Inline-6 Diesel Engine Synth (3 harmonic oscillators -> resonant low-pass)
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 175;
      filter.Q.value = 2.8;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.08;
      filter.connect(engineGain);
      engineGain.connect(master);

      const oscA = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscA.frequency.value = 44;
      oscA.connect(filter);

      const oscB = ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.value = 22;
      oscB.connect(filter);

      const oscC = ctx.createOscillator();
      oscC.type = 'sawtooth';
      oscC.frequency.value = 66;
      const oscCGain = ctx.createGain();
      oscCGain.gain.value = 0.45;
      oscC.connect(oscCGain);
      oscCGain.connect(filter);

      // Diesel combustion pulse LFO subtly modulating filter cutoff
      const pulseOsc = ctx.createOscillator();
      pulseOsc.type = 'sine';
      pulseOsc.frequency.value = 11.5;
      const pulseGain = ctx.createGain();
      pulseGain.gain.value = 28;
      pulseOsc.connect(pulseGain);
      pulseGain.connect(filter.frequency);

      // Subtle Turbocharger Spool Whistle
      const turboOsc = ctx.createOscillator();
      turboOsc.type = 'sine';
      turboOsc.frequency.value = 1450;
      const turboGain = ctx.createGain();
      turboGain.gain.value = 0;
      turboOsc.connect(turboGain);
      turboGain.connect(master);

      oscA.start();
      oscB.start();
      oscC.start();
      pulseOsc.start();
      turboOsc.start();

      this.engineFilter = filter;
      this.engineGain = engineGain;
      this.engineOscA = oscA;
      this.engineOscB = oscB;
      this.engineOscC = oscC;
      this.dieselPulseOsc = pulseOsc;
      this.dieselPulseGain = pulseGain;
      this.turboOsc = turboOsc;
      this.turboGain = turboGain;

      // Classic Bangladeshi multi-harmonic intercity bus pressure horn (D#4 + G4 + A#4 brassy chord)
      const hornFilter = ctx.createBiquadFilter();
      hornFilter.type = 'bandpass';
      hornFilter.frequency.value = 880;
      hornFilter.Q.value = 1.25;

      const hornGain = ctx.createGain();
      hornGain.gain.value = 0;
      hornFilter.connect(hornGain);
      hornGain.connect(master);

      const hA = ctx.createOscillator();
      hA.type = 'sawtooth';
      hA.frequency.value = 311.13;
      hA.connect(hornFilter);

      const hB = ctx.createOscillator();
      hB.type = 'sawtooth';
      hB.frequency.value = 392.0;
      hB.connect(hornFilter);

      const hC = ctx.createOscillator();
      hC.type = 'sawtooth';
      hC.frequency.value = 466.16;
      const hCGain = ctx.createGain();
      hCGain.gain.value = 0.55;
      hC.connect(hCGain);
      hCGain.connect(hornFilter);

      hA.start();
      hB.start();
      hC.start();

      this.hornGain = hornGain;
      this.hornOscA = hA;
      this.hornOscB = hB;
      this.hornOscC = hC;

      // Shared 2-second loopable filtered white-noise buffer for rain, tire hiss & traffic pass-by
      const noiseLen = Math.floor(ctx.sampleRate * 2.0);
      const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const noiseData = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        noiseData[i] = Math.random() * 2 - 1;
      }

      // Rain Ambience Channel
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1650;
      rainFilter.Q.value = 0.55;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(master);
      rainSrc.start();
      this.rainSource = rainSrc;
      this.rainFilter = rainFilter;
      this.rainGain = rainGain;

      // Tire & Wet Asphalt Road Rolling Noise Channel
      const roadSrc = ctx.createBufferSource();
      roadSrc.buffer = noiseBuf;
      roadSrc.loop = true;
      const roadFilter = ctx.createBiquadFilter();
      roadFilter.type = 'bandpass';
      roadFilter.frequency.value = 420;
      roadFilter.Q.value = 0.7;
      const roadGain = ctx.createGain();
      roadGain.gain.value = 0;
      roadSrc.connect(roadFilter);
      roadFilter.connect(roadGain);
      roadGain.connect(master);
      roadSrc.start();
      this.roadSource = roadSrc;
      this.roadFilter = roadFilter;
      this.roadGain = roadGain;

      // Traffic Passing Whoosh Channel
      const trafficSrc = ctx.createBufferSource();
      trafficSrc.buffer = noiseBuf;
      trafficSrc.loop = true;
      const trafficFilter = ctx.createBiquadFilter();
      trafficFilter.type = 'bandpass';
      trafficFilter.frequency.value = 540;
      trafficFilter.Q.value = 0.9;
      const trafficGain = ctx.createGain();
      trafficGain.gain.value = 0;
      trafficSrc.connect(trafficFilter);
      trafficFilter.connect(trafficGain);
      trafficGain.connect(master);
      trafficSrc.start();
      this.trafficSource = trafficSrc;
      this.trafficFilter = trafficFilter;
      this.trafficGain = trafficGain;

      this.initialized = true;
    } catch {
      // Ignore audio failures in restricted headless environments
    }
  }

  public update(
    rpmRatio: number,
    throttle: number,
    braking: boolean,
    hornPressed: boolean,
    speedKmh = 0,
    rainIntensity = 0,
    wetnessRatio = 0,
    trafficProximity = 0,
    trafficRelativeSpeedMs = 0,
    nearbyTrafficKind: string | null = null,
  ): void {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.engineOscA ||
      !this.engineOscB ||
      !this.engineOscC ||
      !this.engineFilter ||
      !this.engineGain
    ) {
      return;
    }
    const now = this.ctx.currentTime;

    // Inline-6 diesel engine pitch, combustion cadence & rumble filter
    const baseFreq = 35 + rpmRatio * 80;
    this.engineOscA.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineOscB.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.06);
    this.engineOscC.frequency.setTargetAtTime(baseFreq * 1.5, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(135 + rpmRatio * 370 + throttle * 195, now, 0.08);
    this.engineGain.gain.setTargetAtTime(0.09 + throttle * 0.095 + rpmRatio * 0.055, now, 0.08);

    if (this.dieselPulseOsc && this.dieselPulseGain) {
      this.dieselPulseOsc.frequency.setTargetAtTime(10 + rpmRatio * 24, now, 0.08);
      this.dieselPulseGain.gain.setTargetAtTime(20 + throttle * 26, now, 0.08);
    }

    if (this.turboOsc && this.turboGain) {
      const turboBoost = Math.max(0, (rpmRatio - 0.38) * 1.6) * (0.4 + throttle * 0.6);
      this.turboOsc.frequency.setTargetAtTime(1350 + rpmRatio * 1550, now, 0.12);
      this.turboGain.gain.setTargetAtTime(Math.min(0.022, turboBoost * 0.018), now, 0.14);
    }

    // Rain ambience wash
    if (this.rainGain && this.rainFilter) {
      this.rainGain.gain.setTargetAtTime(rainIntensity * 0.095, now, 0.2);
      this.rainFilter.frequency.setTargetAtTime(1250 + rainIntensity * 950, now, 0.25);
    }

    // Road / tire rolling noise + wet asphalt spray sizzle
    if (this.roadGain && this.roadFilter) {
      const speedNorm = Math.min(1, Math.max(0, speedKmh / 95));
      const roadAmp = speedNorm * (0.042 + wetnessRatio * 0.068);
      this.roadGain.gain.setTargetAtTime(roadAmp, now, 0.12);
      this.roadFilter.frequency.setTargetAtTime(280 + speedNorm * 580 + wetnessRatio * 1450, now, 0.14);
    }

    // Passing traffic doppler whoosh + occasional authentic local traffic horn
    if (this.trafficGain && this.trafficFilter) {
      const clampedProx = Math.min(1, Math.max(0, trafficProximity));
      const speedRelFactor = Math.min(1.4, Math.max(0.25, Math.abs(trafficRelativeSpeedMs) / 22));
      this.trafficGain.gain.setTargetAtTime(clampedProx * 0.085 * speedRelFactor, now, 0.07);
      this.trafficFilter.frequency.setTargetAtTime(340 + clampedProx * 560, now, 0.07);

      if (
        clampedProx > 0.72 &&
        nearbyTrafficKind &&
        !this.muted &&
        !this.paused &&
        now - this.lastTrafficHornAt > 5.5
      ) {
        this.lastTrafficHornAt = now;
        this.playTrafficHorn(nearbyTrafficKind);
      }
    }

    // Air-brake hiss on releasing heavy brake
    if (this.wasBraking && !braking) {
      this.playAirBrakeHiss();
    }
    this.wasBraking = braking;

    // Horn state
    if (this.hornGain && hornPressed !== this.hornActive) {
      this.hornActive = hornPressed;
      this.hornGain.gain.setTargetAtTime(hornPressed ? 0.24 : 0, now, hornPressed ? 0.025 : 0.045);
    }
  }

  private playTrafficHorn(kind: string): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted || this.paused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const isCngOrMoto = kind === 'cng' || kind === 'motorcycle';
    const isHeavy = kind === 'truck' || kind === 'coach';
    const baseFreq = isCngOrMoto ? 540 : isHeavy ? 255 : 410;
    const duration = isHeavy ? 0.28 : 0.16;

    const osc = ctx.createOscillator();
    osc.type = isHeavy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.94, now + duration);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = baseFreq * 1.8;
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isHeavy ? 0.052 : 0.036, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playAirBrakeHiss(): void {
    this.playFilteredNoise(0.24, 2600, 'highpass', 0.09);
  }

  public playDoorHiss(opening: boolean): void {
    this.playFilteredNoise(opening ? 0.42 : 0.34, opening ? 1900 : 1400, 'bandpass', 0.11);
  }

  public playWiperWhoosh(): void {
    this.playFilteredNoise(0.16, 850, 'bandpass', 0.032);
  }

  public playRelayClick(on: boolean): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted || this.paused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(on ? 1280 : 940, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.024);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.026);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  public playFareChime(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted || this.paused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    for (const [idx, freq] of [659.25, 880].entries()) {
      const t0 = now + idx * 0.075;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.06, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    }
  }

  public playRefuelTick(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted || this.paused) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.055);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playCashPayout(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    for (const [idx, freq] of [523.25, 659.25, 783.99, 1046.5].entries()) {
      const t0 = now + idx * 0.065;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t0);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.065, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.19);
    }
  }

  private playFilteredNoise(
    duration: number,
    frequency: number,
    type: BiquadFilterType,
    amplitude: number,
  ): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted || this.paused) return;
    const ctx = this.ctx;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.pow(1 - i / bufferSize, 1.7);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;

    const gain = ctx.createGain();
    gain.gain.value = amplitude;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start();
  }

  public playBump(intensity: number): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted || this.paused) return;
    const clamped = Math.min(1, Math.max(0.1, intensity));
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18 * clamped, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGain();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.applyGain();
  }

  private applyGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted || this.paused ? 0 : 0.42;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
  }

  public dispose(): void {
    try {
      this.engineOscA?.stop();
      this.engineOscB?.stop();
      this.engineOscC?.stop();
      this.dieselPulseOsc?.stop();
      this.turboOsc?.stop();
      this.hornOscA?.stop();
      this.hornOscB?.stop();
      this.hornOscC?.stop();
      this.rainSource?.stop();
      this.roadSource?.stop();
      this.trafficSource?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.initialized = false;
  }
}
