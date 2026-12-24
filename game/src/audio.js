// Fogbound Isles — generative audio. No files: waves are filtered noise,
// the bell is a stack of detuned partials, gulls are little pitch falls.
// Everything starts on the first user gesture, as browsers require.

let ctx = null;
let master = null;
let started = false;

export function initAudio() {
  if (started) return;
  started = true;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch {
    return;
  }
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  startWaves();
  startPad();
}

function noiseBuffer(seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

// Slow surf: looped noise through a low-pass whose cutoff breathes.
function startWaves() {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(4);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const gain = ctx.createGain();
  gain.gain.value = 0.055;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.09;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 190;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);
  const swell = ctx.createOscillator();
  swell.frequency.value = 0.06;
  const swellGain = ctx.createGain();
  swellGain.gain.value = 0.025;
  swell.connect(swellGain);
  swellGain.connect(gain.gain);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start();
  lfo.start();
  swell.start();
}

// A quiet two-chord pad under everything, fog-coloured.
function startPad() {
  const chords = [
    [110, 164.8, 261.6],
    [98, 146.8, 246.9],
    [87.3, 130.8, 220],
    [98, 164.8, 293.7],
  ];
  let step = 0;
  const playChord = () => {
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const freq of chords[step % chords.length]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.016, t + 2.4);
      gain.gain.linearRampToValueAtTime(0, t + 7.5);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + 7.6);
    }
    step++;
    setTimeout(playChord, 6800);
  };
  playChord();
}

function tone(freq, { type = 'sine', dur = 0.4, vol = 0.12, slide = 0, delay = 0 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export function sfxPickup() {
  tone(880, { dur: 0.18, vol: 0.08 });
  tone(1318, { dur: 0.28, vol: 0.07, delay: 0.07 });
}

export function sfxBottle() {
  tone(659, { type: 'triangle', dur: 0.35, vol: 0.09 });
  tone(988, { type: 'triangle', dur: 0.5, vol: 0.08, delay: 0.1 });
}

export function sfxTalk() {
  tone(523, { type: 'triangle', dur: 0.16, vol: 0.06 });
  tone(587, { type: 'triangle', dur: 0.22, vol: 0.06, delay: 0.09 });
}

export function sfxReef() {
  tone(90, { type: 'sawtooth', dur: 0.35, vol: 0.14, slide: -40 });
  tone(64, { dur: 0.5, vol: 0.16, slide: -20 });
}

export function sfxGull() {
  const base = 1500 + Math.random() * 500;
  tone(base, { type: 'sine', dur: 0.32, vol: 0.028, slide: -650 });
  tone(base * 0.94, { type: 'sine', dur: 0.3, vol: 0.024, slide: -600, delay: 0.22 });
}

// The ninth bell: one deep strike with inharmonic partials, rung when a
// tower catches and again, fuller, at dawn.
export function sfxBell(big = false) {
  if (!ctx) return;
  const base = big ? 196 : 262;
  const partials = [
    [1, 0.22, 3.2], [2.02, 0.12, 2.4], [2.74, 0.08, 1.7],
    [3.76, 0.05, 1.1], [5.4, 0.025, 0.6],
  ];
  for (const [mult, vol, dur] of partials) {
    tone(base * mult, { dur: big ? dur * 1.5 : dur, vol: big ? vol * 1.25 : vol });
  }
  if (big) {
    tone(base / 2, { dur: 4.5, vol: 0.14, delay: 0.05 });
    tone(base * 1.5, { dur: 3.4, vol: 0.07, delay: 0.4 });
  }
}

export function sfxDawn() {
  sfxBell(true);
  [523, 659, 784, 1047].forEach((f, i) =>
    tone(f, { type: 'triangle', dur: 1.4, vol: 0.07, delay: 0.25 + i * 0.22 }));
}
