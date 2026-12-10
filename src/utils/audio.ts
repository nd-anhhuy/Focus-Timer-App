import { AlarmSoundType, Phase, SoundType } from '../types';

class AudioEngine {
  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private activeSound: SoundType = 'off';
  private crackleInterval: number | null = null;
  private rainDropInterval: number | null = null;
  private coffeeInterval: number | null = null;

  public ensureContext(): AudioContext | null {
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  public stopAmbience(): void {
    if (this.crackleInterval !== null) {
      window.clearInterval(this.crackleInterval);
      this.crackleInterval = null;
    }
    if (this.rainDropInterval !== null) {
      window.clearInterval(this.rainDropInterval);
      this.rainDropInterval = null;
    }
    if (this.coffeeInterval !== null) {
      window.clearInterval(this.coffeeInterval);
      this.coffeeInterval = null;
    }
    this.activeNodes.forEach((n) => {
      try {
        if ('stop' in n && typeof (n as AudioScheduledSourceNode).stop === 'function') {
          (n as AudioScheduledSourceNode).stop();
        }
        n.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    });
    this.activeNodes = [];
    this.activeSound = 'off';
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // Ignore
      }
      this.masterGain = null;
    }
  }

  private createNoiseBuffer(ctx: AudioContext, type: 'brown' | 'pink'): AudioBuffer {
    const seconds = 4;
    const bufferSize = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (type === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut * 3.2;
      }
    } else {
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
        b6 = white * 0.115926;
      }
    }
    return buffer;
  }

  public syncAmbience(params: {
    sound: SoundType;
    volume: number;
    focusOnlyAudio: boolean;
    running: boolean;
    phase: Phase;
  }): void {
    const { sound, volume, focusOnlyAudio, running, phase } = params;
    const shouldPlay = sound !== 'off' && (!focusOnlyAudio || (running && phase === 'focus'));

    if (!shouldPlay) {
      this.stopAmbience();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (this.masterGain && this.activeSound === sound) {
      this.masterGain.gain.setTargetAtTime(volume * 0.6, ctx.currentTime, 0.08);
      return;
    }

    this.stopAmbience();
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(volume * 0.6, ctx.currentTime + 0.35);
    gain.connect(ctx.destination);

    this.masterGain = gain;
    this.activeSound = sound;
    const nodes: AudioNode[] = [];

    if (sound === 'brown') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'brown');
      src.loop = true;

      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 340;

      src.connect(lpf);
      lpf.connect(gain);
      src.start();
      nodes.push(src, lpf);
    } else if (sound === 'rain') {
      const deepSrc = ctx.createBufferSource();
      deepSrc.buffer = this.createNoiseBuffer(ctx, 'brown');
      deepSrc.loop = true;

      const deepHpf = ctx.createBiquadFilter();
      deepHpf.type = 'highpass';
      deepHpf.frequency.value = 65;

      const deepLpf = ctx.createBiquadFilter();
      deepLpf.type = 'lowpass';
      deepLpf.frequency.value = 420;

      const deepGain = ctx.createGain();
      deepGain.gain.value = 0.78;

      const washSrc = ctx.createBufferSource();
      washSrc.buffer = this.createNoiseBuffer(ctx, 'pink');
      washSrc.loop = true;

      const washHpf = ctx.createBiquadFilter();
      washHpf.type = 'highpass';
      washHpf.frequency.value = 200;

      const washLpf = ctx.createBiquadFilter();
      washLpf.type = 'lowpass';
      washLpf.frequency.value = 1850;

      const washGain = ctx.createGain();
      washGain.gain.value = 0.42;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.08;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.09;
      lfo.connect(lfoGain);
      lfoGain.connect(washGain.gain);

      deepSrc.connect(deepHpf);
      deepHpf.connect(deepLpf);
      deepLpf.connect(deepGain);
      deepGain.connect(gain);

      washSrc.connect(washHpf);
      washHpf.connect(washLpf);
      washLpf.connect(washGain);
      washGain.connect(gain);

      deepSrc.start();
      washSrc.start(0, 1.1);
      lfo.start();
      nodes.push(deepSrc, deepHpf, deepLpf, deepGain, washSrc, washHpf, washLpf, washGain, lfo, lfoGain);

      const dropBuf = this.createNoiseBuffer(ctx, 'pink');
      this.rainDropInterval = window.setInterval(() => {
        if (!this.masterGain || !this.audioCtx || this.activeSound !== 'rain') return;
        const drops = Math.random() > 0.45 ? 2 : 1;
        for (let i = 0; i < drops; i++) {
          const dropSrc = ctx.createBufferSource();
          dropSrc.buffer = dropBuf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 650 + Math.random() * 1450;
          bp.Q.value = 1.8 + Math.random() * 1.4;

          const g = ctx.createGain();
          const now = ctx.currentTime + Math.random() * 0.05;
          const amp = 0.035 + Math.random() * 0.065;
          const dur = 0.024 + Math.random() * 0.025;
          g.gain.setValueAtTime(0.001, now);
          g.gain.exponentialRampToValueAtTime(amp, now + 0.005);
          g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

          dropSrc.connect(bp);
          bp.connect(g);
          if (typeof ctx.createStereoPanner === 'function') {
            const pan = ctx.createStereoPanner();
            pan.pan.value = Math.random() * 1.4 - 0.7;
            g.connect(pan);
            pan.connect(this.masterGain);
          } else {
            g.connect(this.masterGain);
          }
          dropSrc.start(now, Math.random() * 2.5, dur + 0.01);
        }
      }, 95);
    } else if (sound === 'cabin') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'brown');
      src.loop = true;

      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 240;

      const airSrc = ctx.createBufferSource();
      airSrc.buffer = this.createNoiseBuffer(ctx, 'pink');
      airSrc.loop = true;
      const airBp = ctx.createBiquadFilter();
      airBp.type = 'bandpass';
      airBp.frequency.value = 1100;
      airBp.Q.value = 0.7;
      const airGain = ctx.createGain();
      airGain.gain.value = 0.18;

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 92;
      const oscGain = ctx.createGain();
      oscGain.gain.value = 0.06;

      src.connect(lpf);
      lpf.connect(gain);
      airSrc.connect(airBp);
      airBp.connect(airGain);
      airGain.connect(gain);
      osc.connect(oscGain);
      oscGain.connect(gain);

      src.start();
      airSrc.start();
      osc.start();
      nodes.push(src, lpf, airSrc, airBp, airGain, osc, oscGain);
    } else if (sound === 'pink') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'pink');
      src.loop = true;

      const lpf = ctx.createBiquadFilter();
      lpf.type = 'lowpass';
      lpf.frequency.value = 6000;

      src.connect(lpf);
      lpf.connect(gain);
      src.start();
      nodes.push(src, lpf);
    } else if (sound === 'fireplace') {
      const rumbleSrc = ctx.createBufferSource();
      rumbleSrc.buffer = this.createNoiseBuffer(ctx, 'brown');
      rumbleSrc.loop = true;

      const rumbleLpf = ctx.createBiquadFilter();
      rumbleLpf.type = 'lowpass';
      rumbleLpf.frequency.value = 260;

      const rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0.85;

      rumbleSrc.connect(rumbleLpf);
      rumbleLpf.connect(rumbleGain);
      rumbleGain.connect(gain);
      rumbleSrc.start();
      nodes.push(rumbleSrc, rumbleLpf, rumbleGain);

      const crackleBuf = this.createNoiseBuffer(ctx, 'pink');
      this.crackleInterval = window.setInterval(() => {
        if (!this.masterGain || !this.audioCtx || this.activeSound !== 'fireplace') return;
        if (Math.random() > 0.62) return;
        const popSrc = ctx.createBufferSource();
        popSrc.buffer = crackleBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1800 + Math.random() * 2400;
        bp.Q.value = 2.5;
        const g = ctx.createGain();
        const now = ctx.currentTime;
        const amp = 0.08 + Math.random() * 0.16;
        g.gain.setValueAtTime(0.001, now);
        g.gain.exponentialRampToValueAtTime(amp, now + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
        popSrc.connect(bp);
        bp.connect(g);
        g.connect(this.masterGain);
        popSrc.start(now, Math.random() * 2, 0.07);
      }, 180);
    } else if (sound === 'wind') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'pink');
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 520;
      bp.Q.value = 1.1;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.7;

      const lfoFreq = ctx.createOscillator();
      lfoFreq.frequency.value = 0.09;
      const lfoFreqGain = ctx.createGain();
      lfoFreqGain.gain.value = 240;
      lfoFreq.connect(lfoFreqGain);
      lfoFreqGain.connect(bp.frequency);

      const lfoAmp = ctx.createOscillator();
      lfoAmp.frequency.value = 0.13;
      const lfoAmpGain = ctx.createGain();
      lfoAmpGain.gain.value = 0.25;
      lfoAmp.connect(lfoAmpGain);
      lfoAmpGain.connect(windGain.gain);

      src.connect(bp);
      bp.connect(windGain);
      windGain.connect(gain);
      src.start();
      lfoFreq.start();
      lfoAmp.start();
      nodes.push(src, bp, windGain, lfoFreq, lfoFreqGain, lfoAmp, lfoAmpGain);
    } else if (sound === 'binaural') {
      const merger = ctx.createChannelMerger(2);
      const oscL = ctx.createOscillator();
      const oscR = ctx.createOscillator();
      oscL.type = 'sine';
      oscR.type = 'sine';
      oscL.frequency.value = 200;
      oscR.frequency.value = 240;

      const toneGain = ctx.createGain();
      toneGain.gain.value = 0.16;

      oscL.connect(merger, 0, 0);
      oscR.connect(merger, 0, 1);
      merger.connect(toneGain);
      toneGain.connect(gain);

      const padSrc = ctx.createBufferSource();
      padSrc.buffer = this.createNoiseBuffer(ctx, 'brown');
      padSrc.loop = true;
      const padLpf = ctx.createBiquadFilter();
      padLpf.type = 'lowpass';
      padLpf.frequency.value = 260;
      const padGain = ctx.createGain();
      padGain.gain.value = 0.55;

      padSrc.connect(padLpf);
      padLpf.connect(padGain);
      padGain.connect(gain);

      oscL.start();
      oscR.start();
      padSrc.start();
      nodes.push(oscL, oscR, merger, toneGain, padSrc, padLpf, padGain);
    } else if (sound === 'coffee') {
      const roomSrc = ctx.createBufferSource();
      roomSrc.buffer = this.createNoiseBuffer(ctx, 'pink');
      roomSrc.loop = true;

      const roomHpf = ctx.createBiquadFilter();
      roomHpf.type = 'highpass';
      roomHpf.frequency.value = 160;

      const roomLpf = ctx.createBiquadFilter();
      roomLpf.type = 'lowpass';
      roomLpf.frequency.value = 1350;

      const roomGain = ctx.createGain();
      roomGain.gain.value = 0.65;

      const chatterSrc = ctx.createBufferSource();
      chatterSrc.buffer = this.createNoiseBuffer(ctx, 'pink');
      chatterSrc.loop = true;

      const chatterBp = ctx.createBiquadFilter();
      chatterBp.type = 'bandpass';
      chatterBp.frequency.value = 680;
      chatterBp.Q.value = 1.3;

      const chatterGain = ctx.createGain();
      chatterGain.gain.value = 0.28;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.14;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.11;
      lfo.connect(lfoGain);
      lfoGain.connect(chatterGain.gain);

      roomSrc.connect(roomHpf);
      roomHpf.connect(roomLpf);
      roomLpf.connect(roomGain);
      roomGain.connect(gain);

      chatterSrc.connect(chatterBp);
      chatterBp.connect(chatterGain);
      chatterGain.connect(gain);

      roomSrc.start();
      chatterSrc.start(0, 1.5);
      lfo.start();
      nodes.push(roomSrc, roomHpf, roomLpf, roomGain, chatterSrc, chatterBp, chatterGain, lfo, lfoGain);

      const steamBuf = this.createNoiseBuffer(ctx, 'pink');
      this.coffeeInterval = window.setInterval(() => {
        if (!this.masterGain || !this.audioCtx || this.activeSound !== 'coffee') return;
        const r = Math.random();
        const now = ctx.currentTime;
        if (r < 0.35) {
          const baseF = 2100 + Math.random() * 900;
          [baseF, baseF * 1.52].forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq;
            g.gain.setValueAtTime(0.001, now);
            g.gain.exponentialRampToValueAtTime(idx === 0 ? 0.032 : 0.016, now + 0.004);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
            osc.connect(g);
            if (this.masterGain) g.connect(this.masterGain);
            osc.start(now);
            osc.stop(now + 0.11);
          });
        } else if (r < 0.55) {
          const sSrc = ctx.createBufferSource();
          sSrc.buffer = steamBuf;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 2600;
          bp.Q.value = 1.1;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.045, now + 0.09);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
          sSrc.connect(bp);
          bp.connect(g);
          if (this.masterGain) g.connect(this.masterGain);
          sSrc.start(now, Math.random() * 2, 0.4);
        }
      }, 1900);
    }

    this.activeNodes = nodes;
  }

  public playAlarm(alarmSound: AlarmSoundType, alarmVolume: number, phase: Phase): void {
    if (alarmSound === 'mute' || alarmVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.02, alarmVolume * 0.32);

    if (alarmSound === 'chime') {
      const freqs = phase === 'focus' ? [523.25, 659.25, 783.99] : [587.33, 440];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = f;
        g.gain.setValueAtTime(0.001, now + idx * 0.15);
        g.gain.exponentialRampToValueAtTime(vol * 0.75, now + idx * 0.15 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.15 + 0.95);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + idx * 0.15);
        osc.stop(now + idx * 0.15 + 1.0);
      });
    } else if (alarmSound === 'bell') {
      [0, 0.38].forEach((off) => {
        const osc = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc2.type = 'triangle';
        osc.frequency.value = 1046.5;
        osc2.frequency.value = 2093;
        g.gain.setValueAtTime(0.001, now + off);
        g.gain.exponentialRampToValueAtTime(vol * 0.8, now + off + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.65);
        osc.connect(g);
        osc2.connect(g);
        g.connect(ctx.destination);
        osc.start(now + off);
        osc2.start(now + off);
        osc.stop(now + off + 0.7);
        osc2.stop(now + off + 0.7);
      });
    } else {
      const offsets = [0, 0.16, 0.52, 0.68];
      const freq = phase === 'focus' ? 980 : 780;
      offsets.forEach((off) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.001, now + off);
        g.gain.exponentialRampToValueAtTime(vol, now + off + 0.012);
        g.gain.setValueAtTime(vol, now + off + 0.09);
        g.gain.exponentialRampToValueAtTime(0.0001, now + off + 0.115);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + off);
        osc.stop(now + off + 0.13);
      });
    }
  }
}

export const audioEngine = new AudioEngine();
