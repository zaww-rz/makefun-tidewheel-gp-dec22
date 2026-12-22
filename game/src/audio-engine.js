// audio-engine.js — all sound is procedural WebAudio: engine hum pitched
// by speed, drift screech, item chimes, boost whoosh, countdown beeps and
// a finish fanfare. No audio files, nothing loaded. M mutes.

export function createAudio() {
  return {
    ctx: null,
    master: null,
    engineOsc: null,
    engineGain: null,
    engineFilter: null,
    muted: false,
    started: false,
  };
}

/** Create the context on the first user gesture (browser policy). */
export function ensureAudio(audio) {
  if (audio.started) {
    if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audio.ctx = new AC();
  audio.master = audio.ctx.createGain();
  audio.master.gain.value = audio.muted ? 0 : 0.5;
  audio.master.connect(audio.ctx.destination);

  // Engine: sawtooth through a lowpass, pitch follows speed each frame.
  audio.engineOsc = audio.ctx.createOscillator();
  audio.engineOsc.type = 'sawtooth';
  audio.engineOsc.frequency.value = 70;
  audio.engineFilter = audio.ctx.createBiquadFilter();
  audio.engineFilter.type = 'lowpass';
  audio.engineFilter.frequency.value = 520;
  audio.engineGain = audio.ctx.createGain();
  audio.engineGain.gain.value = 0;
  audio.engineOsc.connect(audio.engineFilter);
  audio.engineFilter.connect(audio.engineGain);
  audio.engineGain.connect(audio.master);
  audio.engineOsc.start();
  audio.started = true;
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
  return audio.muted;
}

/** Per-frame engine update: speedRatio 0..1.3, boosting lifts the pitch. */
export function updateEngine(audio, speedRatio, racing, boosting) {
  if (!audio.started) return;
  const t = audio.ctx.currentTime;
  const freq = 65 + speedRatio * 235 + (boosting ? 46 : 0);
  audio.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
  audio.engineFilter.frequency.setTargetAtTime(420 + speedRatio * 1500, t, 0.08);
  audio.engineGain.gain.setTargetAtTime(racing ? 0.055 : 0.0, t, 0.12);
}

function tone(audio, { freq, freqEnd, type = 'sine', dur = 0.18, gain = 0.16, delay = 0 }) {
  if (!audio.started || audio.muted) return;
  const t0 = audio.ctx.currentTime + delay;
  const osc = audio.ctx.createOscillator();
  const g = audio.ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g);
  g.connect(audio.master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(audio, { dur = 0.3, gain = 0.14, filterFreq = 1200, delay = 0 }) {
  if (!audio.started || audio.muted) return;
  const t0 = audio.ctx.currentTime + delay;
  const length = Math.max(1, Math.floor(audio.ctx.sampleRate * dur));
  const buffer = audio.ctx.createBuffer(1, length, audio.ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const source = audio.ctx.createBufferSource();
  source.buffer = buffer;
  const filter = audio.ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  filter.Q.value = 0.9;
  const g = audio.ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  source.connect(filter);
  filter.connect(g);
  g.connect(audio.master);
  source.start(t0);
}

/** Named sound effects, one per race event type. */
export const sfx = {
  pickup(audio) {
    tone(audio, { freq: 880, type: 'triangle', dur: 0.12, gain: 0.14 });
    tone(audio, { freq: 1318, type: 'triangle', dur: 0.16, gain: 0.14, delay: 0.07 });
  },
  boost(audio, tier) {
    noiseBurst(audio, { dur: tier === 'gold' ? 0.65 : 0.42, gain: 0.2, filterFreq: 900 });
    tone(audio, { freq: 320, freqEnd: tier === 'gold' ? 980 : 760, type: 'sawtooth', dur: 0.4, gain: 0.07 });
  },
  driftCharge(audio, tier) {
    tone(audio, { freq: tier === 'gold' ? 1560 : 1174, type: 'square', dur: 0.09, gain: 0.05 });
  },
  spin(audio) {
    tone(audio, { freq: 720, freqEnd: 140, type: 'square', dur: 0.55, gain: 0.1 });
  },
  shieldBlock(audio) {
    tone(audio, { freq: 520, freqEnd: 880, type: 'sine', dur: 0.22, gain: 0.14 });
  },
  conchFire(audio) {
    tone(audio, { freq: 440, freqEnd: 1320, type: 'triangle', dur: 0.3, gain: 0.12 });
  },
  anchor(audio) {
    tone(audio, { freq: 196, freqEnd: 98, type: 'sine', dur: 0.5, gain: 0.2 });
    noiseBurst(audio, { dur: 0.2, gain: 0.1, filterFreq: 300 });
  },
  contact(audio) {
    noiseBurst(audio, { dur: 0.12, gain: 0.16, filterFreq: 500 });
  },
  countdownBeep(audio, final) {
    tone(audio, { freq: final ? 1046 : 659, type: 'square', dur: final ? 0.42 : 0.16, gain: 0.12 });
  },
  lap(audio) {
    tone(audio, { freq: 784, type: 'triangle', dur: 0.14, gain: 0.13 });
    tone(audio, { freq: 1046, type: 'triangle', dur: 0.2, gain: 0.13, delay: 0.11 });
  },
  finish(audio, won) {
    const notes = won ? [523, 659, 784, 1046, 1318] : [523, 659, 784, 1046];
    notes.forEach((freq, i) => {
      tone(audio, { freq, type: 'triangle', dur: 0.34, gain: 0.16, delay: i * 0.14 });
    });
  },
  click(audio) {
    tone(audio, { freq: 740, type: 'triangle', dur: 0.07, gain: 0.1 });
  },
};
