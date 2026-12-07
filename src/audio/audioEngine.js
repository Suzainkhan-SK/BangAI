/**
 * Studio-Grade Web Audio Synthesizer & Sound FX Engine
 * Generates realistic voice preview tones, ambient BGM tracks, and cinematic impact SFX
 */

class StudioAudioEngine {
  constructor() {
    this.ctx = null;
    this.currentBgmSource = null;
    this.currentVoiceSource = null;
    this.isPlayingBgm = false;
    this.isPlayingVoice = false;
    this.currentBgmId = null;
    this.currentVoiceId = null;
    this.bgmGainNode = null;
    this.voiceGainNode = null;
    this.masterVolume = 1.0;
    this.voiceVolume = 1.0;
    this.bgmVolume = 0.2;
    // Music ducking applied while a voiceover is playing, in dB below the
    // music's own level. 18 dB ≈ 12.6% of the un-ducked amplitude.
    this.duckingDb = 18;
    this.muted = (typeof window !== 'undefined' && window.localStorage.getItem('bangai_sfx_muted') === 'true');
    this.clickStyle = 'thock';
    this._lastClickMs = 0;
    this._lastHoverMs = 0;
    this._noiseBuffer = null;
    this.listeners = new Set();
  }

  setClickStyle(style = 'thock') {
    if (['thock', 'bubble', 'crystal'].includes(style)) {
      this.clickStyle = style;
      this.notify();
    }
  }

  getNoiseBuffer() {
    if (!this.ctx) return null;
    if (this._noiseBuffer && this._noiseBuffer.sampleRate === this.ctx.sampleRate) {
      return this._noiseBuffer;
    }
    const len = Math.floor(this.ctx.sampleRate * 0.032);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      // Exponentially weighted noise burst for smooth tactile key transient
      const decay = Math.pow(1 - i / len, 2.2);
      ch[i] = (Math.random() * 2 - 1) * decay;
    }
    this._noiseBuffer = buf;
    return buf;
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    if (typeof window !== 'undefined') {
      try { window.localStorage.setItem('bangai_sfx_muted', this.muted ? 'true' : 'false'); } catch (_) {}
    }
    this.notify();
  }

  isMuted() {
    return Boolean(this.muted);
  }

  /** Linear gain multiplier for the current ducking amount. */
  get duckingGain() {
    return Math.pow(10, -Math.abs(Number(this.duckingDb) || 0) / 20);
  }

  /** Music level (0–1) to use while a voiceover is playing. */
  duckedMusicLevel(baseVolume = this.bgmVolume) {
    const base = Math.max(0, Math.min(1, Number(baseVolume) || 0));
    return Math.max(0, Math.min(1, base * this.duckingGain));
  }

  setDuckingDb(db) {
    this.duckingDb = Math.max(0, Math.min(60, parseFloat(db) || 0));
    if (this.isPlayingVoice && this.bgmGainNode && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.bgmGainNode.gain.linearRampToValueAtTime(
          this.duckedMusicLevel() * this.masterVolume,
          now + 0.08
        );
      } catch (e) {}
    }
    this.notify();
  }

  init() {
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioContext();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setMasterVolume(vol) {
    this.masterVolume = Math.max(0, Math.min(1, parseFloat(vol) || 0));
    if (this.bgmGainNode && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.bgmGainNode.gain.setValueAtTime(this.bgmVolume * this.masterVolume, now);
      } catch (e) {}
    }
    this.notify();
  }

  setVoiceVolume(vol) {
    this.voiceVolume = Math.max(0, Math.min(1, parseFloat(vol) || 0));
    this.notify();
  }

  setBgmVolume(vol) {
    this.bgmVolume = Math.max(0, Math.min(1, parseFloat(vol) || 0));
    if (this.bgmGainNode && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        this.bgmGainNode.gain.setValueAtTime(this.bgmVolume * this.masterVolume, now);
      } catch (e) {}
    }
    this.notify();
  }

  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  notify() {
    const state = {
      isPlayingBgm: this.isPlayingBgm,
      currentBgmId: this.currentBgmId,
      isPlayingVoice: this.isPlayingVoice,
      currentVoiceId: this.currentVoiceId,
      masterVolume: this.masterVolume,
      voiceVolume: this.voiceVolume,
      bgmVolume: this.bgmVolume,
      duckingDb: this.duckingDb,
      muted: this.muted
    };
    this.listeners.forEach((cb) => cb(state));
  }

  // Play Sound FX
  playSfx(type = 'click') {
    if (this.muted || this.masterVolume <= 0.01 || typeof window === 'undefined') return;
    try {
      this.init();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      if (type === 'click') {
        const nowMs = performance.now();
        if (nowMs - this._lastClickMs < 45) return;
        this._lastClickMs = nowMs;

        // Organic micro-detune (±4%) so every tactile press feels physical
        const jit = 0.96 + Math.random() * 0.08;
        const vol = this.masterVolume;

        if (this.clickStyle === 'bubble') {
          // Creamy Studio Water-Pop Switch
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(340 * jit, now);
          osc.frequency.exponentialRampToValueAtTime(680 * jit, now + 0.032);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.28 * vol, now + 0.004);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(now);
          osc.stop(now + 0.052);
        } else if (this.clickStyle === 'crystal') {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(1750 * jit, now);
          osc.frequency.exponentialRampToValueAtTime(880 * jit, now + 0.036);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.14 * vol, now + 0.002);
          gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.042);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(now);
          osc.stop(now + 0.046);
        } else {
          // 'thock': Genuine Custom Lubed Mechanical Thock + Marble Pop
          // 1. Deep cushioned resonant bottom-out thock body (triangle through warm lowpass)
          const thockOsc = this.ctx.createOscillator();
          const thockFilter = this.ctx.createBiquadFilter();
          const thockGain = this.ctx.createGain();
          thockOsc.type = 'triangle';
          thockOsc.frequency.setValueAtTime(188 * jit, now);
          thockOsc.frequency.exponentialRampToValueAtTime(36 * jit, now + 0.044);
          thockFilter.type = 'lowpass';
          thockFilter.frequency.setValueAtTime(430, now);
          thockFilter.Q.setValueAtTime(3.2, now);
          thockGain.gain.setValueAtTime(0.001, now);
          thockGain.gain.linearRampToValueAtTime(0.56 * vol, now + 0.004);
          thockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.058);
          thockOsc.connect(thockFilter);
          thockFilter.connect(thockGain);
          thockGain.connect(this.ctx.destination);
          thockOsc.start(now);
          thockOsc.stop(now + 0.065);

          // 2. Crisp Marble Pop / Housing Clack (filtered bandpass burst)
          const noiseBuf = this.getNoiseBuffer();
          if (noiseBuf) {
            const noiseSrc = this.ctx.createBufferSource();
            noiseSrc.buffer = noiseBuf;
            const bp = this.ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.setValueAtTime(2220 * jit, now);
            bp.Q.setValueAtTime(3.6, now);
            const nGain = this.ctx.createGain();
            nGain.gain.setValueAtTime(0.001, now);
            nGain.gain.linearRampToValueAtTime(0.28 * vol, now + 0.002);
            nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.024);
            noiseSrc.connect(bp);
            bp.connect(nGain);
            nGain.connect(this.ctx.destination);
            noiseSrc.start(now);
          }

          // 3. Tight micro acrylic transient ping for crystal articulation
          const snapOsc = this.ctx.createOscillator();
          const snapGain = this.ctx.createGain();
          snapOsc.type = 'sine';
          snapOsc.frequency.setValueAtTime(1280 * jit, now);
          snapOsc.frequency.exponentialRampToValueAtTime(520 * jit, now + 0.015);
          snapGain.gain.setValueAtTime(0.001, now);
          snapGain.gain.linearRampToValueAtTime(0.065 * vol, now + 0.0015);
          snapGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.017);
          snapOsc.connect(snapGain);
          snapGain.connect(this.ctx.destination);
          snapOsc.start(now);
          snapOsc.stop(now + 0.02);
        }
      } else if (type === 'hover') {
        const nowMs = performance.now();
        if (nowMs - this._lastHoverMs < 85 || nowMs - this._lastClickMs < 90) return;
        this._lastHoverMs = nowMs;
        if (this.ctx.state !== 'running') return;
        const jit = 0.95 + Math.random() * 0.1;
        const osc = this.ctx.createOscillator();
        const lpf = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320 * jit, now);
        osc.frequency.exponentialRampToValueAtTime(145 * jit, now + 0.018);
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(520, now);
        gain.gain.setValueAtTime(0.0005, now);
        gain.gain.linearRampToValueAtTime(0.036 * this.masterVolume, now + 0.002);
        gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.02);
        osc.connect(lpf);
        lpf.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.022);
      } else if (type === 'toggle') {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(780, now + 0.045);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.09 * this.masterVolume, now + 0.003);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.06);
      } else if (type === 'boom' || type === 'impact') {
        // Cinematic Sub Bass Boom
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(30, now + 1.2);
        gain.gain.setValueAtTime(0.6 * this.masterVolume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 1.5);
      } else if (type === 'success') {
        const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
        notes.forEach((freq, idx) => {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + idx * 0.08);
          gain.gain.setValueAtTime(0.12 * this.masterVolume, now + idx * 0.08);
          gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.3);
          osc.connect(gain);
          gain.connect(this.ctx.destination);
          osc.start(now + idx * 0.08);
          osc.stop(now + idx * 0.08 + 0.35);
        });
      }
    } catch (_) {}
  }

  // Play Background Music Preview
  playBgm(trackId, duckingLevel = 0.2) {
    this.init();
    if (this.isPlayingBgm && this.currentBgmId === trackId) {
      this.stopBgm();
      return;
    }
    this.stopBgm();

    const now = this.ctx.currentTime;
    this.bgmGainNode = this.ctx.createGain();
    const effectiveVol = (duckingLevel !== undefined ? duckingLevel : this.bgmVolume) * this.masterVolume;
    this.bgmGainNode.gain.setValueAtTime(effectiveVol, now);

    // Multi-oscillator harmonic chord based on genre
    const baseFreqs = {
      epic: [65.41, 130.81, 196.0, 261.63], // C major dramatic
      mystery: [55.0, 110.0, 155.56, 220.0], // A minor dark
      piano: [130.81, 164.81, 196.0, 246.94], // Emotional major 7th
      synth: [65.41, 98.0, 146.83, 220.0], // Cyberpunk fifths
      playful: [261.63, 329.63, 392.0, 523.25], // Upbeat bright
    }[trackId] || [110, 164.81, 220, 329.63];

    const oscillators = [];

    baseFreqs.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();

      osc.type = trackId === 'synth' ? 'sawtooth' : trackId === 'mystery' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);

      // Lowpass filter for smooth ambient tone
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(800 + i * 200, now);

      osc.connect(filter);
      filter.connect(this.bgmGainNode);
      osc.start(now);
      oscillators.push(osc);
    });

    this.bgmGainNode.connect(this.ctx.destination);
    this.currentBgmSource = { oscillators, gain: this.bgmGainNode };
    this.isPlayingBgm = true;
    this.currentBgmId = trackId;
    this.notify();

    // Auto-stop preview after 15 seconds
    setTimeout(() => {
      if (this.isPlayingBgm && this.currentBgmId === trackId) {
        this.stopBgm();
      }
    }, 15000);
  }

  stopBgm() {
    if (this.currentBgmSource) {
      try {
        const now = this.ctx.currentTime;
        this.currentBgmSource.gain.gain.linearRampToValueAtTime(0.001, now + 0.3);
        setTimeout(() => {
          this.currentBgmSource?.oscillators?.forEach((o) => {
            try { o.stop(); } catch (e) {}
          });
          this.currentBgmSource = null;
        }, 350);
      } catch (e) {}
    }
    this.isPlayingBgm = false;
    this.currentBgmId = null;
    this.notify();
  }

  // Play Voice Sample Preview
  playVoice(voiceId, text = 'Welcome to the future of automated YouTube Shorts production.') {
    this.init();
    if (this.isPlayingVoice && this.currentVoiceId === voiceId) {
      this.stopVoice();
      return;
    }
    this.stopVoice();

    // Duck BGM if playing
    if (this.bgmGainNode) {
      const now = this.ctx.currentTime;
      this.bgmGainNode.gain.linearRampToValueAtTime(this.duckedMusicLevel() * this.masterVolume, now + 0.1);
    }

    const pitchMap = {
      adam: 1.0,
      marcus: 1.15,
      aarav: 1.25,
      priya: 1.45,
      charlie: 1.6,
      george: 0.95,
      rachel: 1.4,
    };

    const pitch = pitchMap[voiceId] || 1.1;

    // Use SpeechSynthesis API if available for real spoken English / Hindi words
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.05;
      utterance.pitch = pitch;
      utterance.volume = Math.max(0, Math.min(1, this.voiceVolume * this.masterVolume));

      utterance.onstart = () => {
        this.isPlayingVoice = true;
        this.currentVoiceId = voiceId;
        this.notify();
      };

      utterance.onend = () => {
        this.isPlayingVoice = false;
        this.currentVoiceId = null;
        if (this.bgmGainNode) {
          const now = this.ctx.currentTime;
          this.bgmGainNode.gain.linearRampToValueAtTime(this.bgmVolume * this.masterVolume, now + 0.2);
        }
        this.notify();
      };

      utterance.onerror = () => {
        this.isPlayingVoice = false;
        this.currentVoiceId = null;
        this.notify();
      };

      window.speechSynthesis.speak(utterance);
    } else {
      // Fallback synthetic voice tone
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140 * pitch, now);
      gain.gain.setValueAtTime(0.3 * this.voiceVolume * this.masterVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 2.5);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 2.5);

      this.isPlayingVoice = true;
      this.currentVoiceId = voiceId;
      this.notify();

      setTimeout(() => {
        this.isPlayingVoice = false;
        this.currentVoiceId = null;
        this.notify();
      }, 2500);
    }
  }

  stopVoice() {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.isPlayingVoice = false;
    this.currentVoiceId = null;
    if (this.bgmGainNode) {
      try {
        const now = this.ctx.currentTime;
        this.bgmGainNode.gain.linearRampToValueAtTime(this.bgmVolume * this.masterVolume, now + 0.2);
      } catch (e) {}
    }
    this.notify();
  }
}

export const audioEngine = new StudioAudioEngine();
