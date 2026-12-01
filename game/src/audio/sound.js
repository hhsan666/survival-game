// Every sound in Gloamfen is synthesised here with Web Audio: chops, hits, howls, fire, wind and frogs.

export function unlockAudio() {
  if (ac || muted) return;
  try {
    ac = new AudioContext();
    master = ac.createGain();
    master.gain.value = 0.5;
    master.connect(ac.destination);
    const noise = noiseBuffer(2);
    windGain = loopNoise(noise, 'lowpass', 420, 0);
    fireGain = loopNoise(noise, 'bandpass', 1800, 0);
  } catch {
    ac = null;
  }
}

export function setMuted(on) {
  muted = on;
  if (master) master.gain.value = on ? 0 : 0.5;
}

function noiseBuffer(seconds) {
  const b = ac.createBuffer(1, ac.sampleRate * seconds, ac.sampleRate);
  const d = b.getChannelData(0);
  let s = 1;
  for (let i = 0; i < d.length; i += 1) {
    s = (s * 16807) % 2147483647;
    d[i] = (s / 2147483647) * 2 - 1;
  }
  return b;
}

function loopNoise(buffer, type, freq, gain) {
  const src = ac.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = ac.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(master);
  src.start();
  return g;
}

function tone({ freq = 440, to = null, dur = 0.2, type = 'sine', vol = 0.3, attack = 0.005, delay = 0 }) {
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

function burst({ dur = 0.12, freq = 1200, type = 'bandpass', vol = 0.4, delay = 0 }) {
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(dur + 0.05);
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t0);
}

/** One-shot effects by name. */
export function play(name) {
  if (!ac || muted) return;
  switch (name) {
    case 'chop': burst({ freq: 900, dur: 0.08, vol: 0.5 }); tone({ freq: 180, to: 90, dur: 0.1, type: 'triangle', vol: 0.25 }); break;
    case 'pick': tone({ freq: 660, to: 990, dur: 0.12, type: 'triangle', vol: 0.2 }); tone({ freq: 990, dur: 0.12, type: 'sine', vol: 0.12, delay: 0.07 }); break;
    case 'build': burst({ freq: 300, dur: 0.25, type: 'lowpass', vol: 0.6 }); tone({ freq: 110, to: 70, dur: 0.3, type: 'sine', vol: 0.4 }); break;
    case 'swing': burst({ freq: 2400, dur: 0.12, vol: 0.18 }); break;
    case 'hit': burst({ freq: 700, dur: 0.1, vol: 0.6 }); tone({ freq: 140, to: 60, dur: 0.15, type: 'square', vol: 0.15 }); break;
    case 'hurt': tone({ freq: 320, to: 120, dur: 0.3, type: 'sawtooth', vol: 0.22 }); burst({ freq: 500, dur: 0.15, vol: 0.4 }); break;
    case 'howl': tone({ freq: 380, to: 620, dur: 0.7, type: 'sawtooth', vol: 0.08, attack: 0.2 }); tone({ freq: 620, to: 300, dur: 1.1, type: 'sine', vol: 0.12, delay: 0.6, attack: 0.1 }); break;
    case 'eat': for (let i = 0; i < 3; i += 1) burst({ freq: 1500, dur: 0.05, vol: 0.25, delay: i * 0.09 }); break;
    case 'stoke': burst({ freq: 600, dur: 0.5, type: 'lowpass', vol: 0.5 }); tone({ freq: 90, to: 160, dur: 0.5, type: 'sine', vol: 0.2 }); break;
    case 'dusk': tone({ freq: 392, dur: 1.4, type: 'sine', vol: 0.18, attack: 0.05 }); tone({ freq: 311, dur: 1.6, type: 'sine', vol: 0.14, delay: 0.35 }); break;
    case 'night': tone({ freq: 196, dur: 2, type: 'triangle', vol: 0.2, attack: 0.3 }); tone({ freq: 233, dur: 2, type: 'triangle', vol: 0.12, delay: 0.5, attack: 0.3 }); break;
    case 'dawn': [523, 659, 784].forEach((f, i) => tone({ freq: f, dur: 0.6, type: 'sine', vol: 0.15, delay: i * 0.15 })); break;
    case 'snare': burst({ freq: 2000, dur: 0.06, vol: 0.5 }); tone({ freq: 500, to: 200, dur: 0.2, type: 'square', vol: 0.12 }); break;
    case 'craft': tone({ freq: 523, dur: 0.1, type: 'triangle', vol: 0.18 }); tone({ freq: 784, dur: 0.18, type: 'triangle', vol: 0.15, delay: 0.08 }); break;
    case 'error': tone({ freq: 200, dur: 0.15, type: 'square', vol: 0.1 }); break;
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone({ freq: f, dur: 0.5, type: 'triangle', vol: 0.18, delay: i * 0.13 })); break;
    case 'fall': [392, 330, 262, 196].forEach((f, i) => tone({ freq: f, dur: 0.6, type: 'sine', vol: 0.18, delay: i * 0.22 })); break;
    case 'breach': burst({ freq: 200, dur: 0.4, type: 'lowpass', vol: 0.8 }); break;
    default: break;
  }
}

/** Ambient bed each frame: wind rises at night and in rain, fire crackles near a lit fire, frogs chirp after dark. */
export function ambience(run, nearFire) {
  if (!ac || muted) return;
  const night = 1 - run.clock.sun;
  windGain.gain.value = 0.05 + night * 0.05 + (run.weatherNow === 'drizzle' ? 0.08 : 0);
  fireGain.gain.value = nearFire * 0.07 * (0.7 + Math.random() * 0.6);
  if (night > 0.5 && Math.random() < 0.02) tone({ freq: 900 + Math.random() * 300, to: 700, dur: 0.08, type: 'triangle', vol: 0.05 });
  if (nearFire > 0.3 && Math.random() < 0.05) burst({ freq: 3000, dur: 0.03, vol: 0.15 });
}

// Module state: the audio graph, made on the first key press or click.
let ac = null;
let master = null;
let windGain = null;
let fireGain = null;
let muted = false;
