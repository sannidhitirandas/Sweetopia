// Sweetopia's sound, generated in code with the Web Audio API (no audio files to download).
//
// Browsers keep audio locked until the player interacts with the page, so the AudioContext is
// created on the first click / tap / key press (see unlock()). Until then every call is a no-op.
// Mute is remembered in localStorage; if storage is blocked it just lasts for this visit.
const MUTE_KEY = 'sweetopia.muted';

let ctx = null;
let master = null;
let sfxBus = null;
let musicBus = null;
let muted = readMuted();
const muteListeners = new Set();

function readMuted() {
  try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; }
}
function writeMuted(value) {
  try { localStorage.setItem(MUTE_KEY, value ? '1' : '0'); } catch { /* lasts this visit only */ }
}

// ---------------------------------------------------------------- core

export function unlock() {
  if (!ctx) {
    const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioContextClass) return;
    try { ctx = new AudioContextClass(); } catch { ctx = null; return; }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.55;
    sfxBus.connect(master);
    musicBus = ctx.createGain();
    musicBus.gain.value = 0.16;
    musicBus.connect(master);
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (musicWanted && !muted) startScheduler();
}

export function isMuted() { return muted; }
export function onMuteChange(callback) { muteListeners.add(callback); return () => muteListeners.delete(callback); }

export function setMuted(value) {
  muted = Boolean(value);
  writeMuted(muted);
  if (master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.03);
  if (muted) stopScheduler();
  else if (musicWanted) startScheduler();
  muteListeners.forEach((callback) => callback(muted));
}
export function toggleMuted() { setMuted(!muted); }

// Pause everything while the tab is hidden so nothing plays (or piles up) in the background.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else ctx.resume().catch(() => {});
  });
}

// One oscillator note with a quick attack and an exponential fade. `at` is in AudioContext seconds.
function tone({ freq, at, dur = 0.2, type = 'sine', gain = 0.25, attack = 0.006, slideTo = null, bus = sfxBus }) {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  amp.gain.setValueAtTime(0.0001, at);
  amp.gain.exponentialRampToValueAtTime(gain, at + attack);
  amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(amp);
  amp.connect(bus);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

// Runs a sound effect only when audio is unlocked and not muted.
function play(effect) {
  if (!ctx || muted) return;
  effect(ctx.currentTime);
}

// ---------------------------------------------------------------- sound effects

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0]; // C D E G A
let lastLand = -Infinity;

export const sfx = {
  jump() {
    play((t) => tone({ freq: 330, slideTo: 640, at: t, dur: 0.15, type: 'triangle', gain: 0.22 }));
  },
  // strength: 0 (tiny drop) to 1 (long fall).
  land(strength = 0.5) {
    play((t) => {
      if (t - lastLand < 0.12) return;
      lastLand = t;
      tone({ freq: 150, slideTo: 60, at: t, dur: 0.16, gain: 0.14 + 0.26 * Math.min(Math.max(strength, 0), 1) });
    });
  },
  // count: how many candies are collected, so the pickup chime climbs the scale as you go.
  candy(count = 0) {
    play((t) => {
      const root = PENTATONIC[Math.abs(count) % PENTATONIC.length] * 2;
      tone({ freq: root, at: t, dur: 0.28, gain: 0.2 });
      tone({ freq: root * 1.5, at: t + 0.07, dur: 0.3, type: 'triangle', gain: 0.16 });
    });
  },
  checkpoint() {
    play((t) => [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      tone({ freq, at: t + i * 0.09, dur: 0.4, type: 'triangle', gain: 0.2 });
    }));
  },
  respawn() {
    play((t) => tone({ freq: 520, slideTo: 180, at: t, dur: 0.35, gain: 0.18 }));
  },
  select() {
    play((t) => {
      tone({ freq: 659.25, at: t, dur: 0.12, gain: 0.18 });
      tone({ freq: 987.77, at: t + 0.08, dur: 0.2, gain: 0.18 });
    });
  },
  complete() {
    play((t) => [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568.0].forEach((freq, i, all) => {
      tone({ freq, at: t + 0.25 + i * 0.11, dur: i === all.length - 1 ? 0.9 : 0.3, type: 'triangle', gain: 0.2 });
    }));
  }
};

// ---------------------------------------------------------------- music

// A slow, gentle music-box loop: soft pad chords + a pentatonic bell melody, 4 bars (about 10 s).
const STEP = 0.3; // seconds per eighth note
const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66]; // C D E G A C D
const CHORDS = [
  [261.63, 329.63, 392.0], // C
  [220.0, 261.63, 329.63], // Am
  [174.61, 220.0, 261.63], // F
  [196.0, 246.94, 293.66]  // G
];
// One entry per eighth note (8 per bar); numbers index SCALE, -1 is a rest.
const MELODY = [
  2, -1, 4, -1, 3, -1, 2, 0,
  0, -1, 2, -1, 4, -1, 3, -1,
  3, -1, 4, 5, 4, -1, 2, -1,
  2, -1, 3, -1, 1, -1, 0, -1
];
const LOOKAHEAD = 0.25;
let musicWanted = false;
let musicTimer = null;
let nextNoteTime = 0;
let step = 0;

function scheduleStep(at, index) {
  const bar = Math.floor(index / 8) % CHORDS.length;
  if (index % 8 === 0) {
    CHORDS[bar].forEach((freq) => tone({ freq, at, dur: 2.6, attack: 0.5, gain: 0.07, bus: musicBus }));
    tone({ freq: CHORDS[bar][0] / 2, at, dur: 2.2, type: 'triangle', attack: 0.05, gain: 0.1, bus: musicBus });
  }
  const note = MELODY[index % MELODY.length];
  if (note >= 0) {
    const freq = SCALE[note];
    tone({ freq, at, dur: 0.9, gain: 0.13, bus: musicBus });
    tone({ freq: freq * 2, at, dur: 0.4, gain: 0.04, bus: musicBus }); // bright overtone
  }
}

function tick() {
  if (!ctx || muted) return;
  if (nextNoteTime < ctx.currentTime) nextNoteTime = ctx.currentTime + 0.05; // recover after a stall
  while (nextNoteTime < ctx.currentTime + LOOKAHEAD) {
    scheduleStep(nextNoteTime, step);
    step = (step + 1) % MELODY.length;
    nextNoteTime += STEP;
  }
}

function startScheduler() {
  if (musicTimer !== null || !ctx) return;
  nextNoteTime = ctx.currentTime + 0.1;
  musicTimer = setInterval(tick, 60);
}
function stopScheduler() {
  if (musicTimer === null) return;
  clearInterval(musicTimer);
  musicTimer = null;
}

// Ask for the music to play. It begins as soon as audio is unlocked and unmuted.
export function startMusic() {
  musicWanted = true;
  if (ctx && !muted) startScheduler();
}
