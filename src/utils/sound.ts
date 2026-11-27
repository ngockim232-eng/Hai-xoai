class OrchardSoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private bgmEnabled = true;
  private bgmRunning = false;
  private bgmTimerId: number | null = null;
  private bgmStep = 0;
  private bgmNextNoteTime = 0;
  private bgmMasterGain: GainNode | null = null;
  private customPluckUrl: string | null = null;
  private customCelebrateUrl: string | null = null;
  private activeCustomAudio: HTMLAudioElement | null = null;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      if (this.activeCustomAudio) {
        this.activeCustomAudio.pause();
        this.activeCustomAudio.currentTime = 0;
      }
      this.stopBgm();
    } else if (this.bgmEnabled && this.ctx && this.ctx.state === 'running') {
      this.startBgm();
    }
  }

  public setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled;
    if (!enabled) {
      this.stopBgm();
    } else if (this.enabled) {
      this.startBgm();
    }
  }

  public unlockAndMaybeStartBgm(): void {
    if (!this.enabled || !this.bgmEnabled) return;
    const ctx = this.getContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          if (this.enabled && this.bgmEnabled && !this.bgmRunning) {
            this.startBgm();
          }
        })
        .catch(() => {});
    } else if (!this.bgmRunning) {
      this.startBgm();
    }
  }

  public startBgm(): void {
    if (!this.enabled || !this.bgmEnabled || this.bgmRunning) return;
    const ctx = this.getContext();
    if (!ctx) return;

    if (!this.bgmMasterGain) {
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 3400;
      gain.gain.value = 0.0001;
      gain.connect(filter);
      filter.connect(ctx.destination);
      this.bgmMasterGain = gain;
    }

    const now = ctx.currentTime;
    this.bgmMasterGain.gain.cancelScheduledValues(now);
    this.bgmMasterGain.gain.setValueAtTime(Math.max(0.0001, this.bgmMasterGain.gain.value), now);
    this.bgmMasterGain.gain.linearRampToValueAtTime(0.14, now + 0.45);

    this.bgmRunning = true;
    this.bgmNextNoteTime = ctx.currentTime + 0.08;

    const stepDur = 60 / 112 / 2; // Cute upbeat 112 BPM eighth-note grid (~0.268s)

    // Cheerful 64-step (8-bar) adorable marimba + music-box melody in C major (frequencies in Hz, 0 = rest)
    const MELODY: number[] = [
      // Bar 1 (C): bouncy playground motif
      523.25, 0, 659.25, 783.99, 1046.5, 0, 880.0, 783.99,
      // Bar 2 (F -> G): sweet playful hop
      698.46, 0, 880.0, 783.99, 659.25, 0, 587.33, 0,
      // Bar 3 (Am -> Em): cute tiptoe sparkle
      523.25, 659.25, 783.99, 0, 880.0, 783.99, 659.25, 0,
      // Bar 4 (F -> G): sunny turnaround
      587.33, 659.25, 698.46, 0, 783.99, 0, 0, 0,
      // Bar 5 (C -> Em): bright twinkling chime
      1046.5, 0, 880.0, 783.99, 659.25, 0, 783.99, 880.0,
      // Bar 6 (F -> Dm): joyful orchard skip
      1046.5, 0, 1174.66, 1046.5, 880.0, 0, 698.46, 0,
      // Bar 7 (C -> G): cute cascading bells
      783.99, 880.0, 1046.5, 0, 880.0, 783.99, 659.25, 587.33,
      // Bar 8 (C): warm smiling cadence
      523.25, 0, 659.25, 783.99, 523.25, 0, 0, 0,
    ];

    // Soft bouncing kalimba bass (1 note every 2 eighth-notes)
    const BASS: number[] = [
      // Bar 1 (C)
      130.81, 0, 196.0, 0, 130.81, 0, 196.0, 0,
      // Bar 2 (F -> G)
      174.61, 0, 220.0, 0, 196.0, 0, 246.94, 0,
      // Bar 3 (Am -> Em)
      220.0, 0, 164.81, 0, 164.81, 0, 196.0, 0,
      // Bar 4 (F -> G)
      174.61, 0, 174.61, 0, 196.0, 0, 146.83, 0,
      // Bar 5 (C -> Em)
      130.81, 0, 196.0, 0, 164.81, 0, 196.0, 0,
      // Bar 6 (F -> Dm)
      174.61, 0, 220.0, 0, 146.83, 0, 220.0, 0,
      // Bar 7 (C -> G)
      130.81, 0, 196.0, 0, 196.0, 0, 246.94, 0,
      // Bar 8 (C)
      130.81, 0, 196.0, 0, 130.81, 0, 0, 0,
    ];

    // Gentle ukulele-like chord sparkle on offbeats (steps 2 & 6 of each bar)
    const CHORDS: Record<number, number[]> = {
      0: [261.63, 329.63, 392.0], // C
      1: [349.23, 440.0, 523.25], // F
      2: [220.0, 261.63, 329.63], // Am
      3: [196.0, 246.94, 293.66], // G
      4: [261.63, 329.63, 392.0], // C
      5: [349.23, 440.0, 523.25], // F
      6: [293.66, 392.0, 493.88], // G
      7: [261.63, 329.63, 392.0], // C
    };

    const scheduleStep = (stepIdx: number, when: number) => {
      if (!this.ctx || !this.bgmMasterGain) return;
      const idx = stepIdx % MELODY.length;
      const bar = Math.floor(idx / 8);
      const beatInBar = idx % 8;

      // 1. Cute Marimba / Music-Box Lead
      const melFreq = MELODY[idx];
      if (melFreq > 0) {
        const osc = this.ctx.createOscillator();
        const overtone = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        const overGain = this.ctx.createGain();

        osc.type = 'triangle';
        overtone.type = 'sine';
        osc.frequency.setValueAtTime(melFreq, when);
        overtone.frequency.setValueAtTime(melFreq * 2, when);

        env.gain.setValueAtTime(0.0001, when);
        env.gain.linearRampToValueAtTime(0.28, when + 0.012);
        env.gain.exponentialRampToValueAtTime(0.0008, when + stepDur * 1.45);

        overGain.gain.setValueAtTime(0.06, when);
        overGain.gain.exponentialRampToValueAtTime(0.0005, when + stepDur * 0.7);

        osc.connect(env);
        overtone.connect(overGain);
        overGain.connect(env);
        env.connect(this.bgmMasterGain);

        osc.start(when);
        overtone.start(when);
        osc.stop(when + stepDur * 1.55);
        overtone.stop(when + stepDur * 0.8);
      }

      // 2. Warm Bouncy Bass Pluck
      const bassFreq = BASS[idx];
      if (bassFreq > 0) {
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(bassFreq, when);
        env.gain.setValueAtTime(0.0001, when);
        env.gain.linearRampToValueAtTime(0.26, when + 0.015);
        env.gain.exponentialRampToValueAtTime(0.0008, when + stepDur * 1.6);
        osc.connect(env);
        env.connect(this.bgmMasterGain);
        osc.start(when);
        osc.stop(when + stepDur * 1.65);
      }

      // 3. Light Ukulele / Harp Offbeat Strum
      if (beatInBar === 2 || beatInBar === 6) {
        const chord = CHORDS[bar] || CHORDS[0];
        chord.forEach((f, cIdx) => {
          if (!this.ctx || !this.bgmMasterGain) return;
          const strumTime = when + cIdx * 0.016;
          const osc = this.ctx.createOscillator();
          const env = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, strumTime);
          env.gain.setValueAtTime(0.0001, strumTime);
          env.gain.linearRampToValueAtTime(0.075, strumTime + 0.01);
          env.gain.exponentialRampToValueAtTime(0.0008, strumTime + stepDur * 1.15);
          osc.connect(env);
          env.connect(this.bgmMasterGain);
          osc.start(strumTime);
          osc.stop(strumTime + stepDur * 1.25);
        });
      }
    };

    const tickScheduler = () => {
      if (!this.bgmRunning || !this.ctx || !this.enabled || !this.bgmEnabled) return;
      if (this.ctx.state !== 'running') return;
      const lookahead = 0.18;
      while (this.bgmNextNoteTime < this.ctx.currentTime + lookahead) {
        scheduleStep(this.bgmStep, this.bgmNextNoteTime);
        this.bgmStep = (this.bgmStep + 1) % MELODY.length;
        this.bgmNextNoteTime += stepDur;
      }
    };

    tickScheduler();
    this.bgmTimerId = window.setInterval(tickScheduler, 60);
  }

  public stopBgm(): void {
    this.bgmRunning = false;
    if (this.bgmTimerId !== null) {
      window.clearInterval(this.bgmTimerId);
      this.bgmTimerId = null;
    }
    if (this.ctx && this.bgmMasterGain) {
      const now = this.ctx.currentTime;
      this.bgmMasterGain.gain.cancelScheduledValues(now);
      this.bgmMasterGain.gain.setValueAtTime(Math.max(0.0001, this.bgmMasterGain.gain.value), now);
      this.bgmMasterGain.gain.linearRampToValueAtTime(0.0001, now + 0.16);
    }
  }

  public setCustomAudio(pluckUrl: string | null, celebrateUrl: string | null): void {
    this.customPluckUrl = pluckUrl;
    this.customCelebrateUrl = celebrateUrl;
  }

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playCustomUrl(url: string): boolean {
    if (!this.enabled) return false;
    try {
      if (this.activeCustomAudio) {
        this.activeCustomAudio.pause();
      }
      const audio = new Audio(url);
      audio.volume = 0.85;
      this.activeCustomAudio = audio;
      audio.play().catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  public playSelectChime(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.11);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playDialogueBlip(voice: 'boy' | 'girl'): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const base = voice === 'boy' ? 370 : 540;
    [0, 0.08].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base + i * 75, now + offset);
      osc.frequency.exponentialRampToValueAtTime(base + i * 75 + 50, now + offset + 0.06);
      gain.gain.setValueAtTime(0.001, now + offset);
      gain.gain.linearRampToValueAtTime(0.09, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.09);
    });
  }

  public playFootstep(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.06);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playSkipStep(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.07);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playGiggle(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [587.33, 698.46, 880, 1046.5];
    freqs.forEach((f, idx) => {
      const start = now + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.13);
    });
  }

  public playSneeze(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Playful cartoon "A-choo!" burst
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.linearRampToValueAtTime(680, now + 0.14);
    oscGain.gain.setValueAtTime(0.08, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);

    // Filtered noise puff for the "choo!"
    const len = Math.floor(ctx.sampleRate * 0.22);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now + 0.16);
    filter.frequency.exponentialRampToValueAtTime(480, now + 0.36);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.16, now + 0.16);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    src.start(now + 0.16);
  }

  public playPoleWhoosh(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.24);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(920, now + 0.22);
    filter.Q.value = 1.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
  }

  public playLeafRustle(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.35);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      const flutter = 0.55 + 0.45 * Math.sin((i / ctx.sampleRate) * 42);
      data[i] = (Math.random() * 2 - 1) * env * flutter;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1600, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
  }

  public playMangoPop(): void {
    if (this.customPluckUrl && this.playCustomUrl(this.customPluckUrl)) {
      return;
    }
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(270, now);
    osc.frequency.exponentialRampToValueAtTime(105, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playStuckBoing(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Playful cartoon elastic "boing-slip!" when a stubborn mango won't come off the branch
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(245, now + 0.27);
    osc.frequency.exponentialRampToValueAtTime(135, now + 0.36);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playMissedBounce(isSecondBounce = false): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Soft cartoon thump + springy bounce on orchard grass
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const startFreq = isSecondBounce ? 210 : 165;
    const dipFreq = isSecondBounce ? 96 : 68;
    const peakFreq = isSecondBounce ? 290 : 240;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(dipFreq, now + 0.055);
    osc.frequency.exponentialRampToValueAtTime(peakFreq, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.22);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isSecondBounce ? 0.16 : 0.24, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playMagicGlow(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const harp = [659.25, 783.99, 987.77, 1318.5, 1567.98];
    harp.forEach((f, i) => {
      const start = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.34);
    });
  }

  public playCelebrationFanfare(): void {
    if (this.customCelebrateUrl && this.playCustomUrl(this.customCelebrateUrl)) {
      return;
    }
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
    const times = [0, 0.09, 0.18, 0.28, 0.42, 0.52];
    const durations = [0.14, 0.14, 0.14, 0.22, 0.12, 0.48];

    notes.forEach((freq, idx) => {
      const start = now + times[idx];
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      osc2.frequency.setValueAtTime(freq * 2, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.15, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + durations[idx]);

      const subGain = ctx.createGain();
      subGain.gain.value = 0.05;

      osc.connect(gain);
      osc2.connect(subGain);
      subGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc2.start(start);
      osc.stop(start + durations[idx] + 0.04);
      osc2.stop(start + durations[idx] + 0.04);
    });
  }

  public playGrandVictory(): void {
    if (this.customCelebrateUrl && this.playCustomUrl(this.customCelebrateUrl)) {
      return;
    }
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const melody = [
      { f: 523.25, t: 0, d: 0.15 },
      { f: 659.25, t: 0.14, d: 0.15 },
      { f: 783.99, t: 0.28, d: 0.15 },
      { f: 1046.5, t: 0.44, d: 0.25 },
      { f: 783.99, t: 0.68, d: 0.15 },
      { f: 1046.5, t: 0.84, d: 0.65 },
    ];
    melody.forEach((n) => {
      const start = now + n.t;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + n.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + n.d + 0.05);
    });
  }

  public playBirdChirp(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.14].forEach((offset, idx) => {
      const start = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const base = idx === 0 ? 1850 : 2100;
      osc.frequency.setValueAtTime(base, start);
      osc.frequency.exponentialRampToValueAtTime(base * 1.38, start + 0.05);
      osc.frequency.exponentialRampToValueAtTime(base * 0.92, start + 0.11);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.045, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.13);
    });
  }

  public playUndoSound(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(300, now + 0.14);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }
}

export const soundEngine = new OrchardSoundEngine();
