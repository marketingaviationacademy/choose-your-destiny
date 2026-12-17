import type { PlatformIconId } from '../data/gatewayLinks';

/**
 * Automatic Procedural Web Audio API Cockpit Sound Engine
 * -------------------------------------------------------
 * Attempts seamless automatic cockpit ambience and intro startup audio on load.
 * Where browsers restrict autoplay until a user gesture, audio unlocks
 * silently on the visitor's first interaction without any prompts or controls
 * and never interferes with link navigation.
 */

class CockpitAudioEngine {
  private ctx: AudioContext | null = null;
  private ambienceRunning = false;
  private startupPlayed = false;
  private unlockListenersBound = false;
  private lastHoverTickMs = 0;
  private lastClickSoundMs = 0;

  // Background cockpit atmosphere nodes
  private ambienceSource: AudioBufferSourceNode | null = null;
  private ambienceGain: GainNode | null = null;
  private avionicsOsc: OscillatorNode | null = null;
  private avionicsGain: GainNode | null = null;

  private getOrCreateContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /**
   * Called once on page load. Attempts immediate playback if the browser allows
   * autoplay; otherwise arms silent one-time gesture unlock listeners.
   */
  public initAutomaticExperience(isIntroActive: () => boolean): void {
    if (typeof window === 'undefined') return;

    const ctx = this.getOrCreateContext();
    if (!ctx) return;

    const startAtmosphere = (allowStartupSound: boolean) => {
      this.startBackgroundAtmosphere();
      if (allowStartupSound && !this.startupPlayed && isIntroActive()) {
        this.startupPlayed = true;
        this.playEngineStartup();
      }
    };

    try {
      if (ctx.state === 'running') {
        startAtmosphere(true);
        return;
      }

      // Attempt autoplay resume (succeeds in browsers with media engagement)
      const resumePromise = ctx.resume();
      if (resumePromise && typeof resumePromise.then === 'function') {
        resumePromise
          .then(() => {
            if (this.ctx?.state === 'running') {
              startAtmosphere(true);
              this.removeUnlockListeners();
            }
          })
          .catch(() => {
            // Autoplay blocked; gesture listeners below will unlock seamlessly
          });
      }
    } catch {
      // Silently ignore autoplay rejection
    }

    this.bindUnlockListeners(isIntroActive);
  }

  private unlockHandler: ((ev?: Event) => void) | null = null;

  private bindUnlockListeners(isIntroActive: () => boolean): void {
    if (this.unlockListenersBound || typeof window === 'undefined') return;
    this.unlockListenersBound = true;

    this.unlockHandler = (ev?: Event) => {
      const target = ev?.target instanceof Element ? ev.target : null;
      const isControlClick = Boolean(target?.closest('a, button'));

      const ctx = this.getOrCreateContext();
      if (!ctx) {
        this.removeUnlockListeners();
        return;
      }

      const activate = () => {
        if (this.ctx?.state === 'running') {
          this.startBackgroundAtmosphere();
          if (!isControlClick && !this.startupPlayed && isIntroActive()) {
            this.startupPlayed = true;
            this.playEngineStartup();
          }
          this.removeUnlockListeners();
        }
      };

      try {
        if (ctx.state === 'running') {
          activate();
        } else {
          const p = ctx.resume();
          if (p && typeof p.then === 'function') {
            p.then(activate).catch(() => {});
          }
        }
      } catch {
        // Ignore resume failure
      }
    };

    const opts: AddEventListenerOptions = { capture: true, passive: true };
    window.addEventListener('pointerdown', this.unlockHandler, opts);
    window.addEventListener('touchstart', this.unlockHandler, opts);
    window.addEventListener('keydown', this.unlockHandler, opts);
    window.addEventListener('click', this.unlockHandler, opts);
  }

  private removeUnlockListeners(): void {
    if (!this.unlockListenersBound || !this.unlockHandler || typeof window === 'undefined') return;
    const opts: AddEventListenerOptions = { capture: true };
    window.removeEventListener('pointerdown', this.unlockHandler, opts);
    window.removeEventListener('touchstart', this.unlockHandler, opts);
    window.removeEventListener('keydown', this.unlockHandler, opts);
    window.removeEventListener('click', this.unlockHandler, opts);
    this.unlockListenersBound = false;
    this.unlockHandler = null;
  }

  /**
   * Ensures AudioContext is active inside a direct user interaction and
   * automatically brings up the subtle background cockpit atmosphere.
   */
  private ensureUnlockedOnInteraction(): AudioContext | null {
    const ctx = this.getOrCreateContext();
    if (!ctx) return null;

    try {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      this.startBackgroundAtmosphere();
      this.removeUnlockListeners();
      return ctx;
    } catch {
      return null;
    }
  }

  /**
   * Gentle aircraft startup-inspired turbine swell + soft avionics ready tone
   * during the opening animation.
   */
  public playEngineStartup(): void {
    const ctx = this.getOrCreateContext();
    if (!ctx || ctx.state !== 'running') return;

    try {
      const now = ctx.currentTime;
      const duration = 1.5;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.038 * white) / 1.038;
        data[i] = lastOut * 2.0;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(2.5, now);
      filter.frequency.setValueAtTime(135, now);
      filter.frequency.exponentialRampToValueAtTime(390, now + 1.05);
      filter.frequency.exponentialRampToValueAtTime(255, now + duration);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.0001, now);
      noiseGain.gain.linearRampToValueAtTime(0.042, now + 0.55);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + duration);

      // Gentle two-note avionics initialization chime
      this.scheduleTone(ctx, 587.33, now + 0.32, 0.14, 0.024, 'sine');
      this.scheduleTone(ctx, 880.0, now + 0.48, 0.24, 0.028, 'sine');
    } catch {
      // Never throw on audio synthesis
    }
  }

  /**
   * Subtle aviation switch micro-sound for control hover or Skip Intro.
   * Only plays when AudioContext is already active (or when forced on click).
   */
  public playSwitchTick(onClick = false): void {
    const nowMs = performance.now();
    if (!onClick && nowMs - this.lastHoverTickMs < 130) return;

    const ctx = onClick ? this.ensureUnlockedOnInteraction() : this.getOrCreateContext();
    if (!ctx) return;
    if (!onClick && ctx.state !== 'running') return;

    this.lastHoverTickMs = nowMs;

    try {
      const now = ctx.currentTime;
      this.scheduleSwitchImpulse(ctx, now, 0.024, 2100);
      this.scheduleTone(ctx, 1140, now, 0.022, 0.012, 'sine');
    } catch {
      // Ignore audio error
    }
  }

  /**
   * Distinct, soft, single-shot cockpit sound effect for each of the four
   * primary navigation controls. Guaranteed to run once per click and never
   * interfere with opening the destination link.
   */
  public playButtonSound(id: PlatformIconId): void {
    const nowMs = performance.now();
    if (nowMs - this.lastClickSoundMs < 120) return;
    this.lastClickSoundMs = nowMs;

    const ctx = this.ensureUnlockedOnInteraction();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;

      switch (id) {
        case 'website':
          // Official Website: Soft electronic cockpit confirmation beep
          this.scheduleTone(ctx, 987.77, now, 0.075, 0.044, 'sine');
          this.scheduleTone(ctx, 1479.98, now + 0.012, 0.06, 0.012, 'sine');
          break;

        case 'registration':
          // Student Registration: Subtle aviation switch + navigation confirmation sound
          this.scheduleSwitchImpulse(ctx, now, 0.032, 2250);
          this.scheduleTone(ctx, 783.99, now + 0.018, 0.065, 0.036, 'sine');
          this.scheduleTone(ctx, 1174.66, now + 0.088, 0.14, 0.038, 'sine');
          break;

        case 'instagram':
          // Instagram: Short, clean electronic confirmation tone
          this.scheduleTone(ctx, 1174.66, now, 0.095, 0.04, 'sine');
          this.scheduleTone(ctx, 1760.0, now + 0.018, 0.07, 0.011, 'sine');
          break;

        case 'whatsapp':
          // WhatsApp Channel: Soft cockpit interface activation sound
          this.scheduleTone(ctx, 659.25, now, 0.07, 0.036, 'sine');
          this.scheduleTone(ctx, 880.0, now + 0.068, 0.135, 0.04, 'sine');
          break;
      }
    } catch {
      // Never block navigation if Web Audio fails
    }
  }

  /**
   * Starts the whisper-quiet aircraft cabin airflow ambience combined with
   * a barely perceptible cockpit electronic avionics bus hum.
   */
  private startBackgroundAtmosphere(): void {
    if (this.ambienceRunning) return;
    const ctx = this.getOrCreateContext();
    if (!ctx) return;

    try {
      this.ambienceRunning = true;
      const now = ctx.currentTime;

      // 1. Soft pressurized cabin airflow (seamless 4-second filtered pink/brown loop)
      const loopSeconds = 4;
      const length = ctx.sampleRate * loopSeconds;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);

      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.026;
        b1 = 0.985 * b1 + white * 0.028;
        b2 = 0.95 * b2 + white * 0.042;
        data[i] = (b0 + b1 + b2) * 0.58;
      }

      // Seamless crossfade at loop boundary
      const fadeSamples = Math.floor(ctx.sampleRate * 0.18);
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        const tailIdx = length - fadeSamples + i;
        data[tailIdx] = data[tailIdx] * (1 - t) + data[i] * t;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(70, now);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(310, now);

      const cabinGain = ctx.createGain();
      cabinGain.gain.setValueAtTime(0.0001, now);
      cabinGain.gain.linearRampToValueAtTime(0.018, now + 1.1);

      source.connect(hp);
      hp.connect(lp);
      lp.connect(cabinGain);
      cabinGain.connect(ctx.destination);
      source.start(now);

      this.ambienceSource = source;
      this.ambienceGain = cabinGain;

      // 2. Ultra-subtle cockpit avionics electronic background tone (soft 400Hz bus whisper)
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(398, now);

      const oscFilter = ctx.createBiquadFilter();
      oscFilter.type = 'lowpass';
      oscFilter.frequency.setValueAtTime(480, now);

      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(0.0001, now);
      oscGain.gain.linearRampToValueAtTime(0.0022, now + 1.4);

      osc.connect(oscFilter);
      oscFilter.connect(oscGain);
      oscGain.connect(ctx.destination);
      osc.start(now);

      this.avionicsOsc = osc;
      this.avionicsGain = oscGain;
    } catch {
      this.ambienceRunning = false;
    }
  }

  public dispose(): void {
    this.removeUnlockListeners();
    try {
      this.ambienceSource?.stop();
      this.avionicsOsc?.stop();
    } catch {
      // Already stopped
    }
    this.ambienceSource = null;
    this.ambienceGain = null;
    this.avionicsOsc = null;
    this.avionicsGain = null;
    this.ambienceRunning = false;
  }

  private scheduleSwitchImpulse(
    ctx: AudioContext,
    startTime: number,
    peakGain: number,
    centerFreq: number
  ): void {
    const clickLen = Math.floor(ctx.sampleRate * 0.016);
    const clickBuf = ctx.createBuffer(1, clickLen, ctx.sampleRate);
    const ch = clickBuf.getChannelData(0);
    for (let i = 0; i < clickLen; i++) {
      const env = Math.pow(1 - i / clickLen, 3);
      ch[i] = (Math.random() * 2 - 1) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = clickBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(centerFreq, startTime);
    bp.Q.setValueAtTime(1.8, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peakGain, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.016);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(startTime);
  }

  private scheduleTone(
    ctx: AudioContext,
    freq: number,
    startTime: number,
    duration: number,
    peakGain: number,
    type: OscillatorType
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}

export const cockpitAudio = new CockpitAudioEngine();
