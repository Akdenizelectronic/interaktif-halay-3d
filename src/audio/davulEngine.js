/**
 * Web Audio API Procedural Anatolian Davul Rhythm Synthesizer.
 * - Muted by default; initializes AudioContext cleanly on first user interaction.
 * - Synthesizes deep bass tokmak (low-pitched dual-harmonic drum membrane + felt thump)
 *   and sharp çubuk (band-passed wooden stick transient + rim ping).
 * - Routed through a procedural hall impulse reverb matching our 18m x 14m architectural room.
 * - Locked directly to choreography beatPhase so drum hits stay in millisecond sync at any BPM.
 */
export class DavulRhythmEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.dryGain = null;
    this.wetGain = null;
    this.noiseBuffer = null;
    this.enabled = false;
    this.lastStepIndex = -1;

    // 8-beat cycle subdivided into 32 sixteenth-notes (4 steps per beat)
    // Authentic Anatolian Halay / Delilo groove:
    //   'D' = Heavy Tokmak (Düm), 'd' = Medium Tokmak bounce,
    //   'T' = Accent Çubuk (Tek), 't' = Soft Çubuk ghost/offbeat
    this.pattern = [
      // Beat 0 (Step 0..3): Right step
      { tokmak: 1.0, cubuk: 0.25 }, null, { tokmak: 0, cubuk: 0.48 }, null,
      // Beat 1 (Step 4..7): Left close + yaylanma
      { tokmak: 0.22, cubuk: 0.78 }, null, { tokmak: 0.68, cubuk: 0.30 }, null,
      // Beat 2 (Step 8..11): Right forward-right step
      { tokmak: 0.96, cubuk: 0.28 }, null, { tokmak: 0, cubuk: 0.52 }, { tokmak: 0, cubuk: 0.34 },
      // Beat 3 (Step 12..15): Left dokunuş + omuz titretme
      { tokmak: 0.25, cubuk: 0.88 }, null, { tokmak: 0.55, cubuk: 0.42 }, null,
      // Beat 4 (Step 16..19): Left return step
      { tokmak: 0.98, cubuk: 0.25 }, null, { tokmak: 0, cubuk: 0.48 }, null,
      // Beat 5 (Step 20..23): Right close + bounce
      { tokmak: 0.24, cubuk: 0.76 }, null, { tokmak: 0.70, cubuk: 0.32 }, null,
      // Beat 6 (Step 24..27): Left home settle
      { tokmak: 0.92, cubuk: 0.28 }, null, { tokmak: 0, cubuk: 0.54 }, null,
      // Beat 7 (Step 28..31): Right tap turnaround into Beat 0!
      { tokmak: 0.30, cubuk: 0.86 }, { tokmak: 0, cubuk: 0.35 }, { tokmak: 0.58, cubuk: 0.62 }, { tokmak: 0, cubuk: 0.38 },
    ];
  }

  _initContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.72;

    // Gentle compressor to keep energetic hits punchy and clean
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.14;

    this.dryGain = this.ctx.createGain();
    this.dryGain.gain.value = 0.82;

    this.wetGain = this.ctx.createGain();
    this.wetGain.gain.value = 0.28;

    const convolver = this.ctx.createConvolver();
    convolver.buffer = this._createHallImpulse(1.15, 2.8);

    this.dryGain.connect(comp);
    this.wetGain.connect(convolver);
    convolver.connect(comp);
    comp.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Reusable 0.5s white noise buffer for stick transients & drumhead slap
    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * 0.5);
    this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  _createHallImpulse(durationSec, decay) {
    const sr = this.ctx.sampleRate;
    const length = Math.floor(sr * durationSec);
    const impulse = this.ctx.createBuffer(2, length, sr);
    for (let ch = 0; ch < 2; ch++) {
      const channel = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        // Early reflection shimmer + smooth exponential hall tail
        const env = Math.pow(1 - t, decay);
        channel[i] = (Math.random() * 2 - 1) * env * 0.55;
      }
    }
    return impulse;
  }

  async setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (this.enabled) {
      this._initContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      this.lastStepIndex = -1; // Resync cleanly on next step
    }
  }

  toggle() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  /**
   * Called each animation frame with the choreography's exact continuous beatPhase.
   * Fires drum hits on every 16th-note boundary with zero clock drift.
   */
  update(beatPhase, isPaused) {
    if (!this.enabled || isPaused || !this.ctx || this.ctx.state !== 'running') {
      return;
    }

    const currentStep = Math.floor(beatPhase * 4);
    if (this.lastStepIndex < 0) {
      this.lastStepIndex = currentStep;
      return;
    }

    if (currentStep > this.lastStepIndex) {
      // Guard against huge tab-switch jumps by playing only the latest step
      const stepsToPlay = Math.min(currentStep - this.lastStepIndex, 2);
      const now = this.ctx.currentTime;

      for (let s = currentStep - stepsToPlay + 1; s <= currentStep; s++) {
        const slotIdx = ((s % 32) + 32) % 32;
        const hit = this.pattern[slotIdx];
        if (!hit) continue;
        if (hit.tokmak > 0) this._triggerTokmak(now, hit.tokmak);
        if (hit.cubuk > 0) this._triggerCubuk(now, hit.cubuk);
      }

      this.lastStepIndex = currentStep;
    }
  }

  _triggerTokmak(time, velocity) {
    const ctx = this.ctx;

    // 1. Deep resonant davul bass membrane (pitch drop 128Hz -> 55Hz)
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(126 + velocity * 14, time);
    osc.frequency.exponentialRampToValueAtTime(54, time + 0.115);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, time);
    oscGain.gain.linearRampToValueAtTime(0.75 * velocity, time + 0.006);
    oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.34);

    // 2. Warm woody shell body overtone (triangle ~172Hz -> 86Hz)
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(175, time);
    bodyOsc.frequency.exponentialRampToValueAtTime(86, time + 0.085);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.001, time);
    bodyGain.gain.linearRampToValueAtTime(0.26 * velocity, time + 0.004);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

    // 3. Soft felt mallet attack transient
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420 + velocity * 260, time);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.32 * velocity, time);
    nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.048);

    osc.connect(oscGain);
    bodyOsc.connect(bodyGain);
    noise.connect(lp);
    lp.connect(nGain);

    oscGain.connect(this.dryGain);
    oscGain.connect(this.wetGain);
    bodyGain.connect(this.dryGain);
    nGain.connect(this.dryGain);

    osc.start(time);
    bodyOsc.start(time);
    noise.start(time);

    osc.stop(time + 0.38);
    bodyOsc.stop(time + 0.20);
    noise.stop(time + 0.06);
  }

  _triggerCubuk(time, velocity) {
    const ctx = this.ctx;

    // 1. Crisp switch-stick crack (bandpass filtered noise burst)
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400 + velocity * 850, time);
    bp.Q.value = 1.65;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, time);
    nGain.gain.linearRampToValueAtTime(0.46 * velocity, time + 0.002);
    nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.042);

    // 2. Thin resonant skin/rim ping (~490Hz)
    const ping = ctx.createOscillator();
    ping.type = 'triangle';
    ping.frequency.setValueAtTime(510 + velocity * 55, time);
    ping.frequency.exponentialRampToValueAtTime(340, time + 0.036);

    const pGain = ctx.createGain();
    pGain.gain.setValueAtTime(0.001, time);
    pGain.gain.linearRampToValueAtTime(0.18 * velocity, time + 0.002);
    pGain.gain.exponentialRampToValueAtTime(0.001, time + 0.055);

    noise.connect(bp);
    bp.connect(nGain);
    ping.connect(pGain);

    nGain.connect(this.dryGain);
    nGain.connect(this.wetGain);
    pGain.connect(this.dryGain);

    noise.start(time);
    ping.start(time);
    noise.stop(time + 0.06);
    ping.stop(time + 0.07);
  }
}
