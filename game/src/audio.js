// audio.js — tiny WebAudio chimes, no audio files. A soft pluck for a
// card played, a thud for combat, a rising arpeggio for victory.
let ctx = null;
let muted = false;

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, delay = 0) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  play() { tone(523, 0.16, 'triangle'); tone(784, 0.2, 'triangle', 0.09, 0.06); },
  draw() { tone(880, 0.09, 'sine', 0.06); },
  hit() { tone(140, 0.22, 'sawtooth', 0.14); tone(90, 0.28, 'square', 0.08, 0.02); },
  spell() { tone(659, 0.3, 'sine', 0.1); tone(988, 0.34, 'sine', 0.08, 0.08); },
  heal() { tone(587, 0.3, 'sine', 0.09); tone(880, 0.36, 'sine', 0.08, 0.1); },
  turn() { tone(392, 0.18, 'triangle', 0.08); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'triangle', 0.12, i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.55, 'triangle', 0.11, i * 0.16)); },
};

export function toggleMute() {
  muted = !muted;
  return muted;
}
export function isMuted() { return muted; }
