// Tiny WebAudio synth — no samples, everything is oscillators + noise.
let ctx = null, muted = false;
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export const isMuted = () => muted;
export function toggleMute() { muted = !muted; return muted; }
function tone(freq, dur, type = 'sine', vol = 0.12, slide = 0, delay = 0) {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.1, freq = 1200, delay = 0) {
  if (muted) return; const c = ac(); if (!c) return;
  const t = c.currentTime + delay, len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(c.destination); src.start(t);
}
export const sfx = {
  click: () => tone(660, 0.06, 'triangle', 0.06),
  select: () => { tone(520, 0.07, 'triangle', 0.07); tone(780, 0.09, 'triangle', 0.06, 0, 0.05); },
  step: () => noise(0.05, 0.03, 500),
  swing: () => noise(0.16, 0.1, 2400),
  bow: () => { noise(0.1, 0.07, 3200); tone(900, 0.12, 'sine', 0.04, -500); },
  hit: () => { noise(0.14, 0.14, 700); tone(140, 0.16, 'square', 0.07, -70); },
  crit: () => { noise(0.2, 0.16, 1800); tone(1180, 0.22, 'sawtooth', 0.06, -700); },
  miss: () => noise(0.14, 0.05, 3000),
  fire: () => { noise(0.45, 0.15, 420); tone(90, 0.4, 'sawtooth', 0.05, 60); },
  heal: () => [523, 659, 784].forEach((f, i) => tone(f, 0.28, 'sine', 0.07, 0, i * 0.09)),
  death: () => tone(300, 0.5, 'triangle', 0.1, -220),
  turn: () => { tone(392, 0.14, 'triangle', 0.08); tone(587, 0.2, 'triangle', 0.08, 0, 0.1); },
  enemyTurn: () => { tone(330, 0.16, 'triangle', 0.08); tone(220, 0.24, 'triangle', 0.08, 0, 0.11); },
  boon: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.08, 0, i * 0.1)),
  victory: () => [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.5, 'triangle', 0.09, 0, i * 0.14)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.55, 'triangle', 0.09, 0, i * 0.2)),
};
