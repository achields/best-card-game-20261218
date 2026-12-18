// fx-and-sound.js — the feel layer: a WebAudio synthesiser (no audio files) for card slaps,
// blade hits, spell chimes, the victory fanfare and a slow lantern-lit ambient pad, plus the
// DOM effects the table uses — floating damage numbers, particle bursts and screen shake.
// Everything degrades silently if the browser has not unlocked audio yet.

export class SoundBoard {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.ambientNodes = null;
  }
  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  tone(freq, { type = 'sine', dur = 0.18, gain = 0.2, slideTo = null, delay = 0 } = {}) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }
  noiseBurst({ dur = 0.16, gain = 0.22, lowpass = 1800, delay = 0 } = {}) {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const env = ctx.createGain();
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    source.connect(filter).connect(env).connect(this.master);
    source.start(t0);
  }
  // Named cues the game calls; each is a small composed gesture, not a single beep.
  play(cue) {
    if (!this.enabled) return;
    switch (cue) {
      case 'click': this.tone(660, { type: 'triangle', dur: 0.07, gain: 0.1 }); break;
      case 'draw': this.noiseBurst({ dur: 0.09, gain: 0.08, lowpass: 3200 }); break;
      case 'playCard':
        this.noiseBurst({ dur: 0.1, gain: 0.16, lowpass: 2400 });
        this.tone(180, { type: 'triangle', dur: 0.14, gain: 0.18, slideTo: 90 });
        break;
      case 'summon':
        this.tone(392, { type: 'triangle', dur: 0.22, gain: 0.14 });
        this.tone(587, { type: 'triangle', dur: 0.26, gain: 0.12, delay: 0.07 });
        break;
      case 'attack':
        this.noiseBurst({ dur: 0.14, gain: 0.2, lowpass: 4200 });
        this.tone(220, { type: 'sawtooth', dur: 0.12, gain: 0.07, slideTo: 70 });
        break;
      case 'hit':
        this.tone(120, { type: 'square', dur: 0.13, gain: 0.14, slideTo: 55 });
        this.noiseBurst({ dur: 0.1, gain: 0.14, lowpass: 900 });
        break;
      case 'heroHit':
        this.tone(82, { type: 'sine', dur: 0.34, gain: 0.3, slideTo: 44 });
        this.noiseBurst({ dur: 0.2, gain: 0.18, lowpass: 700 });
        break;
      case 'spell':
        [523, 659, 784].forEach((f, i) => this.tone(f, { type: 'sine', dur: 0.3, gain: 0.11, delay: i * 0.06 }));
        break;
      case 'heal':
        [440, 554, 659].forEach((f, i) => this.tone(f, { type: 'sine', dur: 0.34, gain: 0.1, delay: i * 0.08 }));
        break;
      case 'freeze':
        this.tone(1568, { type: 'sine', dur: 0.4, gain: 0.12, slideTo: 2093 });
        this.noiseBurst({ dur: 0.24, gain: 0.06, lowpass: 6000 });
        break;
      case 'death':
        this.tone(330, { type: 'triangle', dur: 0.36, gain: 0.16, slideTo: 82 });
        this.noiseBurst({ dur: 0.26, gain: 0.12, lowpass: 600 });
        break;
      case 'aegis':
        this.tone(1175, { type: 'sine', dur: 0.28, gain: 0.13 });
        this.tone(1760, { type: 'sine', dur: 0.32, gain: 0.09, delay: 0.05 });
        break;
      case 'turn': this.tone(494, { type: 'triangle', dur: 0.16, gain: 0.1 }); break;
      case 'error': this.tone(196, { type: 'square', dur: 0.14, gain: 0.08 }); break;
      case 'victory':
        [392, 523, 659, 784, 1047].forEach((f, i) =>
          this.tone(f, { type: 'triangle', dur: 0.55, gain: 0.16, delay: i * 0.13 }));
        break;
      case 'defeat':
        [392, 330, 262, 196].forEach((f, i) =>
          this.tone(f, { type: 'triangle', dur: 0.6, gain: 0.15, delay: i * 0.17 }));
        break;
      case 'reward':
        [659, 784, 988].forEach((f, i) => this.tone(f, { type: 'sine', dur: 0.4, gain: 0.12, delay: i * 0.09 }));
        break;
      default: break;
    }
  }
  // A slow two-oscillator pad in D minor; toggled with the sound button, never autoplays
  // before the first user gesture (browsers forbid it, and so does good manners).
  startAmbient() {
    if (!this.enabled || this.ambientNodes) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const gain = ctx.createGain();
    gain.gain.value = 0.0;
    gain.gain.linearRampToValueAtTime(0.045, ctx.currentTime + 2.5);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 720;
    const oscs = [146.83, 220, 293.66].map((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 2 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = i * 4 - 4;
      osc.connect(filter);
      osc.start();
      return osc;
    });
    filter.connect(gain).connect(this.master);
    this.ambientNodes = { oscs, gain };
  }
  stopAmbient() {
    if (!this.ambientNodes) return;
    const { oscs, gain } = this.ambientNodes;
    gain.gain.linearRampToValueAtTime(0.0001, this.ctx.currentTime + 0.6);
    setTimeout(() => oscs.forEach(o => { try { o.stop(); } catch { /* already stopped */ } }), 700);
    this.ambientNodes = null;
  }
}

// ---- DOM effects ------------------------------------------------------------------------------
// Floating combat text anchored at stage coordinates (the stage is a fixed 1280x800 plane).
export function spawnFloatingText(layer, x, y, text, className = 'dmg') {
  const el = document.createElement('div');
  el.className = `float-text ${className}`;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1150);
  return el;
}

export function burstParticles(layer, x, y, color = '#ffd98a', count = 14) {
  for (let i = 0; i < count; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const dist = 34 + Math.random() * 62;
    p.style.left = `${x}px`;
    p.style.top = `${y}px`;
    p.style.background = color;
    p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    p.style.setProperty('--dy', `${Math.sin(angle) * dist - 22}px`);
    layer.appendChild(p);
    setTimeout(() => p.remove(), 820);
  }
}

export function shakeStage(stage, strength = 1) {
  stage.classList.remove('shake');
  stage.style.setProperty('--shake', `${6 * strength}px`);
  void stage.offsetWidth; // restart the animation
  stage.classList.add('shake');
  setTimeout(() => stage.classList.remove('shake'), 420);
}

// Centre of an element in stage coordinates, for anchoring floating text and particles.
export function stagePointOf(el, stage) {
  const r = el.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  const scaleX = 1280 / s.width;
  const scaleY = 800 / s.height;
  return { x: (r.left + r.width / 2 - s.left) * scaleX, y: (r.top + r.height / 2 - s.top) * scaleY };
}
