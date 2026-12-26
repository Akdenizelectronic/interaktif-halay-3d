import { DavulRhythmEngine } from './davulEngine.js';

/**
 * 3-Stage Intelligent Halay Music & Audio-Reactive Analyser Engine:
 *  - Stage 1 ('storm'):   0.0 - 9.8s on halay.mp3 (thunder/rain intro -> calm hand-in-hand anticipation, NO dancing!)
 *  - Stage 2 ('buildup'): 9.8 - 15.1s on halay.mp3 (first bass + "Hadi/Vay" vocals -> hands lift, shoulders prep, Zurna rises to lips!)
 *  - Stage 3 ('halay'):   15.2s+ on halay.mp3 (blazing narrow-band Zurna + Davul -> explosive full Halay!)
 *  - Custom user MP3/WAV tracks use pure narrow-band harmonic (900-2800 Hz low spectral flatness) + steady rhythmic onset detection!
 */
export class HalayMusicEngine {
  constructor() {
    this.ctx = null;
    this.gainNode = null;
    this.analyser = null;
    this.freqData = null;
    this.prevSpectrum = null;
    this.audioEl = null;
    this.mediaSource = null;

    this.fallbackSynth = new DavulRhythmEngine();
    this.useFallback = false;
    this.isDefaultTrack = true;
    this.audioAvailable = false;
    this.isPlaying = false;
    this.trackName = 'halay.mp3';
    this.customObjectUrl = null;
    this.fadeOutTimer = null;

    this.metrics = {
      bass: 0,
      midHigh: 0,
      zurnaEnergy: 0,
      spectralFlux: 0,
      energy: 0,
      bassPulse: 0,
      prepBlend: 0,      // 0 = idle/storm, 1 = buildup & halay ready posture (hands up, zurna at lips!)
      danceIntensity: 0, // 0 = idle/storm, ~0.18 = buildup sway, 1.0 = full explosive Halay!
      musicPhase: 'idle', // 'idle' | 'storm' | 'buildup' | 'halay'
    };

    this._rollingBass = 0.2;
    this._rhythmHoldTimer = 0;
    this._rhythmSustainScore = 0;
    this._onsetTimestamps = [];
    this._lastOnsetTime = -10;
    this._playElapsed = 0;

    this._setupAudioElement('/assets/audio/halay.mp3', 'halay.mp3', true);
  }

  _setupAudioElement(srcUrl, displayName, isDefault = false) {
    this.isDefaultTrack = isDefault;
    if (this.audioEl) {
      this.audioEl.pause();
    } else {
      this.audioEl = new Audio();
      this.audioEl.crossOrigin = 'anonymous';
      this.audioEl.loop = true;
      this.audioEl.preload = 'metadata';

      this.audioEl.addEventListener('canplay', () => {
        this.audioAvailable = true;
        this.useFallback = false;
      });
      this.audioEl.addEventListener('error', () => {
        this.audioAvailable = false;
        this.useFallback = true;
      });
    }

    this.trackName = displayName;
    this.audioEl.src = srcUrl;
    this.audioEl.load();
  }

  _ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.gainNode = this.ctx.createGain();
    this.gainNode.gain.value = 0.0;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.65;
    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
    this.prevSpectrum = new Float32Array(this.analyser.frequencyBinCount);

    try {
      this.mediaSource = this.ctx.createMediaElementSource(this.audioEl);
      this.mediaSource.connect(this.gainNode);
      this.gainNode.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    } catch {
      this.useFallback = true;
    }
  }

  async loadCustomFile(file) {
    if (!file) return;
    if (this.customObjectUrl) URL.revokeObjectURL(this.customObjectUrl);
    this.customObjectUrl = URL.createObjectURL(file);
    this.useFallback = false;
    this._resetDetector();
    this._setupAudioElement(this.customObjectUrl, file.name, false);
    if (this.isPlaying) await this.start();
  }

  _resetDetector() {
    this._rhythmSustainScore = 0;
    this._rhythmHoldTimer = 0;
    this._onsetTimestamps = [];
    this._lastOnsetTime = -10;
    this._playElapsed = 0;
  }

  playButtonClick(activating = true) {
    this._ensureContext();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(activating ? 210 : 165, now);
    osc.frequency.exponentialRampToValueAtTime(activating ? 68 : 52, now + 0.065);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.42, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    const clickOsc = this.ctx.createOscillator();
    clickOsc.type = 'square';
    clickOsc.frequency.setValueAtTime(activating ? 1480 : 1120, now);
    clickOsc.frequency.exponentialRampToValueAtTime(420, now + 0.018);

    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.16, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.022);

    osc.connect(g);
    g.connect(this.ctx.destination);
    clickOsc.connect(cg);
    cg.connect(this.ctx.destination);

    osc.start(now);
    clickOsc.start(now);
    osc.stop(now + 0.1);
    clickOsc.stop(now + 0.03);
  }

  async start() {
    this.isPlaying = true;
    this._resetDetector();

    if (this.fadeOutTimer) {
      clearTimeout(this.fadeOutTimer);
      this.fadeOutTimer = null;
    }

    this._ensureContext();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }

    if (!this.useFallback && this.audioEl) {
      try {
        this.metrics.musicPhase = this.isDefaultTrack ? 'storm' : 'buildup';
        const now = this.ctx ? this.ctx.currentTime : 0;
        if (this.gainNode) {
          this.gainNode.gain.cancelScheduledValues(now);
          this.gainNode.gain.setValueAtTime(Math.max(0.001, this.gainNode.gain.value), now);
          this.gainNode.gain.linearRampToValueAtTime(0.92, now + 0.35);
        }
        await this.audioEl.play();
        this.audioAvailable = true;
        this.fallbackSynth.setEnabled(false);
        return;
      } catch {
        this.useFallback = true;
      }
    }

    await this.fallbackSynth.setEnabled(true);
  }

  stop() {
    this.isPlaying = false;
    this._resetDetector();
    this.fallbackSynth.setEnabled(false);

    if (this.ctx && this.gainNode && this.audioEl && !this.audioEl.paused) {
      const now = this.ctx.currentTime;
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(this.gainNode.gain.value, now);
      this.gainNode.gain.linearRampToValueAtTime(0.0001, now + 0.82);

      if (this.fadeOutTimer) clearTimeout(this.fadeOutTimer);
      this.fadeOutTimer = setTimeout(() => {
        if (!this.isPlaying && this.audioEl) {
          this.audioEl.pause();
          this.audioEl.currentTime = 0; // Fresh dramatic intro on next Red Button start!
        }
      }, 860);
    } else if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.currentTime = 0;
    }
  }

  update(dt, beatPhase, activityBlend) {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);

    if (this.useFallback && this.isPlaying) {
      this.fallbackSynth.update(beatPhase, false);
    }

    let rawBass = 0;
    let rawZurna = 0;
    let rawFlux = 0;
    let targetPrep = 0;
    let targetDance = 0;

    if (!this.isPlaying) {
      this.metrics.musicPhase = 'idle';
      targetPrep = 0;
      targetDance = 0;
    } else if (!this.useFallback && this.audioEl) {
      this._playElapsed += safeDt;

      if (this.audioEl.paused || !this.analyser || !this.freqData) {
        this.metrics.musicPhase = this.isDefaultTrack ? 'storm' : 'buildup';
        targetPrep = this.isDefaultTrack ? 0.0 : 0.6;
        targetDance = 0.0;
      } else {
        this.analyser.getByteFrequencyData(this.freqData);
        const binHz = (this.ctx.sampleRate || 44100) / this.analyser.fftSize;

        // 1. Bass band (60-165 Hz) — Davul hits
        const b0 = Math.max(1, Math.floor(60 / binHz));
        const b1 = Math.min(this.freqData.length - 1, Math.ceil(165 / binHz));
        let sumB = 0;
        for (let i = b0; i <= b1; i++) sumB += this.freqData[i];
        rawBass = sumB / ((b1 - b0 + 1) * 255);

        // 2. Narrow-band Harmonic Zurna band (900-2800 Hz) + Wiener Spectral Flatness
        // Real Zurna has low flatness (sharp harmonic spikes) vs broadband thunder/rain (high flatness)
        const z0 = Math.floor(900 / binHz);
        const z1 = Math.min(this.freqData.length - 1, Math.ceil(2800 / binHz));
        let sumZ = 0;
        let logSumZ = 0;
        let maxZ = 0;
        const zCount = Math.max(1, z1 - z0 + 1);
        for (let i = z0; i <= z1; i++) {
          const v = Math.max(0.0005, this.freqData[i] / 255);
          sumZ += v;
          logSumZ += Math.log(v);
          if (v > maxZ) maxZ = v;
        }
        rawZurna = sumZ / zCount;
        const geoMeanZ = Math.exp(logSumZ / zCount);
        const spectralFlatness = rawZurna > 0.01 ? geoMeanZ / rawZurna : 1.0;
        const zurnaTonality = rawZurna > 0.02 ? maxZ / rawZurna : 0;

        // 3. Spectral Flux across rhythmic bins (70-3600 Hz)
        const f0 = Math.max(1, Math.floor(70 / binHz));
        const f1 = Math.min(this.freqData.length - 1, Math.ceil(3600 / binHz));
        let fluxSum = 0;
        for (let i = f0; i <= f1; i++) {
          const cur = this.freqData[i] / 255;
          const diff = cur - this.prevSpectrum[i];
          if (diff > 0.024) fluxSum += diff;
          this.prevSpectrum[i] = cur;
        }
        rawFlux = Math.min(1.0, (fluxSum / Math.max(1, f1 - f0)) * 12.0);

        // Track periodic rhythmic beats in a 1.8s sliding window
        if (rawFlux > 0.17 && rawBass > 0.25 && this._playElapsed - this._lastOnsetTime > 0.24) {
          this._lastOnsetTime = this._playElapsed;
          this._onsetTimestamps.push(this._playElapsed);
        }
        while (this._onsetTimestamps.length > 0 && this._playElapsed - this._onsetTimestamps[0] > 1.8) {
          this._onsetTimestamps.shift();
        }

        const isHarmonicZurna =
          rawZurna > 0.20 &&
          maxZ > 0.44 &&
          zurnaTonality > 2.0 &&
          spectralFlatness < 0.58;
        const isSteadyRhythm = this._onsetTimestamps.length >= 4 && spectralFlatness < 0.65;

        if (this.isDefaultTrack) {
          // EXACT 3-Stage Sync for default halay.mp3:
          //  Stage 1 (0 - 9.8s):   Thunder/rain storm -> calm waiting pose (ZERO premature Halay!)
          //  Stage 2 (9.8 - 15.1s): Deep bass drop + "Hadi/Vay" vocal -> hands lift, shoulders prep, Zurna up to lips!
          //  Stage 3 (15.1s+):     Harmonic Zurna + Davul drop (guaranteed by 15.6s) -> explosive FULL HALAY!
          const t = this.audioEl.currentTime;
          if (t < 9.8) {
            this.metrics.musicPhase = 'storm';
            targetPrep = 0.0;
            targetDance = 0.0;
            this._rhythmSustainScore = 0;
            this._rhythmHoldTimer = 0;
          } else if (t < 15.1) {
            this.metrics.musicPhase = 'buildup';
            targetPrep = 1.0;
            targetDance = 0.16; // Rhythmic shoulder prep & hand lift, NO full footwork yet!
            this._rhythmSustainScore = 0;
            this._rhythmHoldTimer = 0;
          } else {
            // Confirm harmonic Zurna drop or lock smoothly at 15.5s!
            if (isHarmonicZurna || isSteadyRhythm || t >= 15.5) {
              this._rhythmHoldTimer = 4.0;
            }
            if (this._rhythmHoldTimer > 0) {
              this.metrics.musicPhase = 'halay';
              targetPrep = 1.0;
              targetDance = 1.0;
            } else {
              this.metrics.musicPhase = 'buildup';
              targetPrep = 1.0;
              targetDance = 0.22;
            }
          }
        } else {
          // Pure signal-based harmonic + spectral-flatness + tempo detector for user custom MP3/WAV tracks!
          if (isHarmonicZurna || isSteadyRhythm) {
            this._rhythmSustainScore = Math.min(1.0, this._rhythmSustainScore + safeDt * 1.1);
          } else {
            this._rhythmSustainScore = Math.max(0.0, this._rhythmSustainScore - safeDt * 0.9);
          }

          if (this._rhythmSustainScore > 0.72) {
            this._rhythmHoldTimer = 3.2;
          } else {
            this._rhythmHoldTimer = Math.max(0, this._rhythmHoldTimer - safeDt);
          }

          if (this._rhythmHoldTimer > 0) {
            this.metrics.musicPhase = 'halay';
            targetPrep = 1.0;
            targetDance = 1.0;
          } else if (rawBass > 0.18 || rawZurna > 0.12) {
            this.metrics.musicPhase = 'buildup';
            targetPrep = 1.0;
            targetDance = 0.18;
          } else {
            this.metrics.musicPhase = 'storm';
            targetPrep = 0.0;
            targetDance = 0.0;
          }
        }
      }
    } else {
      // Fallback procedural synth plays Halay immediately
      rawBass = Math.pow(Math.cos(beatPhase * Math.PI), 4) * 0.65;
      rawZurna = (0.38 + 0.32 * Math.sin(beatPhase * Math.PI * 2)) * Math.max(0.2, activityBlend);
      rawFlux = rawBass * 0.7;
      this.metrics.musicPhase = 'halay';
      targetPrep = 1.0;
      targetDance = 1.0;
    }

    const alpha = 1 - Math.exp(-safeDt * 14);
    this.metrics.bass += (rawBass - this.metrics.bass) * alpha;
    this.metrics.midHigh += (rawZurna - this.metrics.midHigh) * alpha;
    this.metrics.zurnaEnergy += (rawZurna - this.metrics.zurnaEnergy) * alpha;
    this.metrics.spectralFlux += (rawFlux - this.metrics.spectralFlux) * alpha;
    this.metrics.energy = this.metrics.bass * 0.55 + this.metrics.zurnaEnergy * 0.45;

    const prepRate = targetPrep > this.metrics.prepBlend ? 2.4 : 1.6;
    this.metrics.prepBlend += (targetPrep - this.metrics.prepBlend) * (1 - Math.exp(-safeDt * prepRate));

    const danceRate = targetDance > this.metrics.danceIntensity ? 3.2 : 1.7;
    this.metrics.danceIntensity += (targetDance - this.metrics.danceIntensity) * (1 - Math.exp(-safeDt * danceRate));

    this._rollingBass = this._rollingBass * 0.94 + rawBass * 0.06;
    const spike = Math.max(0, (rawBass - this._rollingBass * 1.12) * 3.8);
    this.metrics.bassPulse = Math.max(spike, this.metrics.bassPulse * Math.exp(-safeDt * 10));

    return this.metrics;
  }

  getStatus() {
    return {
      isPlaying: this.isPlaying,
      isDefaultTrack: this.isDefaultTrack,
      useFallback: this.useFallback,
      audioAvailable: this.audioAvailable,
      trackName: this.useFallback ? 'Sentez Davul (Fallback)' : this.trackName,
      musicPhase: this.metrics.musicPhase,
      prepBlend: Number(this.metrics.prepBlend.toFixed(3)),
      danceIntensity: Number(this.metrics.danceIntensity.toFixed(3)),
      currentTime: this.audioEl ? Number(this.audioEl.currentTime.toFixed(2)) : 0,
      bass: Number(this.metrics.bass.toFixed(3)),
      zurnaEnergy: Number(this.metrics.zurnaEnergy.toFixed(3)),
    };
  }
}
