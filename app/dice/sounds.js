// All sounds are synthesised with WebAudio, so there are no audio assets.

let ctx = null;
let master = null;

// Volume 0..1 and mute, remembered between sessions.
const STORAGE_KEY = 'dnd-dice-sound';
const loadSettings = () => {
  try {
    return { volume: 0.6, muted: false, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
  } catch (e) {
    return { volume: 0.6, muted: false };
  }
};
let settings = loadSettings();
const settingsListeners = new Set();
const applyVolume = () => {
  if (master) master.gain.value = settings.muted ? 0 : settings.volume * 0.9;
};

export const getSoundSettings = () => settings;
export const setSoundSettings = next => {
  settings = { ...settings, ...next };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  applyVolume();
  settingsListeners.forEach(fn => fn(settings));
};
export const onSoundSettings = fn => {
  settingsListeners.add(fn);
  return () => settingsListeners.delete(fn);
};

// Tests can silence the scene without touching the user's settings.
let suspended = false;
export const suspendSounds = value => {
  suspended = value;
};

const audio = () => {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    applyVolume();
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
};

let noiseBuffer = null;
const noise = () => {
  const ac = audio();
  if (!noiseBuffer) {
    noiseBuffer = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  }
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer;
  return src;
};

const envGain = (t, attack, peak, decay) => {
  const g = audio().createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  return g;
};

const tone = (freq, t, { type = 'sine', attack = 0.005, decay = 0.3, peak = 0.3, glideTo = null } = {}) => {
  const ac = audio();
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t + attack + decay);
  const g = envGain(t, attack, peak, decay);
  osc.connect(g);
  g.connect(master);
  osc.start(t);
  osc.stop(t + attack + decay + 0.05);
};

const burst = (t, { freq = 3000, q = 4, decay = 0.05, peak = 0.5, type = 'bandpass' } = {}) => {
  const ac = audio();
  const src = noise();
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = envGain(t, 0.002, peak, decay);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t, Math.random());
  src.stop(t + decay + 0.05);
};

/**
 * One die hitting the table or another die: a short, dry tap (two filtered
 * noise clicks a few ms apart, like resin on wood) with a soft body thump.
 * `strength` 0..1.
 */
export const clack = (strength = 1, delay = 0) => {
  if (suspended || settings.muted) return;
  const t = audio().currentTime + delay;
  const s = Math.max(0.06, Math.min(1, strength));
  const pitch = 1800 + Math.random() * 1600;
  burst(t, { freq: pitch, q: 2.5, decay: 0.012 + 0.012 * s, peak: 0.55 * s });
  burst(t + 0.004 + Math.random() * 0.006, { freq: pitch * 1.6, q: 3, decay: 0.01, peak: 0.25 * s });
  burst(t, { freq: 420, q: 0.9, decay: 0.03 + 0.02 * s, peak: 0.3 * s, type: 'lowpass' });
};

/** Dice shaken in a hand before the throw. */
export const shake = (dice = 1) => {
  const count = 6 + dice * 2;
  for (let i = 0; i < count; i += 1) {
    const t = audio().currentTime + i * 0.035 + Math.random() * 0.02;
    burst(t, { freq: 3500 + Math.random() * 2000, q: 8, decay: 0.025, peak: 0.18 });
  }
};

export const reveal = () => {
  const t = audio().currentTime;
  tone(784, t, { type: 'triangle', decay: 0.35, peak: 0.12 });
  tone(1175, t + 0.07, { type: 'sine', decay: 0.5, peak: 0.1 });
};

export const critical = () => {
  const t = audio().currentTime;
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
    tone(f, t + i * 0.08, { type: 'triangle', decay: 0.6, peak: 0.16 });
    tone(f * 2, t + i * 0.08, { type: 'sine', decay: 0.4, peak: 0.05 });
  });
  for (let i = 0; i < 14; i += 1) {
    tone(2000 + Math.random() * 3000, t + 0.4 + i * 0.04, { decay: 0.15, peak: 0.04 });
  }
  burst(t, { freq: 120, q: 0.7, decay: 0.5, peak: 0.5, type: 'lowpass' });
};

export const fumble = () => {
  const t = audio().currentTime;
  [[311, 293], [293, 277], [277, 262], [262, 185]].forEach(([from, to], i) => {
    tone(from, t + i * 0.32, {
      type: 'sawtooth',
      attack: 0.02,
      decay: i === 3 ? 0.9 : 0.28,
      peak: 0.08,
      glideTo: to
    });
  });
};

/** Getting hit: a heavy thud, a crunch and a sub-bass drop. Scales with damage. */
export const hurt = (severity = 0.5) => {
  const t = audio().currentTime;
  const s = Math.min(1, Math.max(0.2, severity));
  tone(140, t, { type: 'sine', decay: 0.45 + s * 0.3, peak: 0.6 * s + 0.2, glideTo: 38 });
  burst(t, { freq: 700, q: 0.8, decay: 0.18 + s * 0.2, peak: 0.55, type: 'lowpass' });
  burst(t + 0.01, { freq: 2600, q: 1.5, decay: 0.08, peak: 0.25 * s });
  if (s > 0.6) {
    tone(90, t + 0.12, { type: 'square', decay: 0.25, peak: 0.08, glideTo: 45 });
  }
};

export const heal = () => {
  const t = audio().currentTime;
  [659.25, 783.99, 987.77, 1318.5, 1567.98].forEach((f, i) => {
    tone(f, t + i * 0.07, { type: 'sine', attack: 0.02, decay: 0.7, peak: 0.08 });
  });
  for (let i = 0; i < 10; i += 1) {
    tone(2500 + Math.random() * 2500, t + 0.2 + i * 0.05, { decay: 0.2, peak: 0.025 });
  }
};

export const heartbeat = (beats = 3) => {
  const t0 = audio().currentTime;
  for (let i = 0; i < beats; i += 1) {
    const t = t0 + i * 0.85;
    tone(70, t, { decay: 0.18, peak: 0.6, glideTo: 45 });
    tone(62, t + 0.22, { decay: 0.22, peak: 0.45, glideTo: 40 });
  }
};
