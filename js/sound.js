// Signal tones via Web Audio, synthesized (no files). 'ambient' session mixes with Spotify instead of pausing it.

let ctx;
let master;

// Must be called from a user tap (iOS audio unlock).
export function unlock() {
  if (navigator.audioSession) navigator.audioSession.type = 'ambient';
  if (!ctx) {
    ctx = new AudioContext();
    // Compressor: loud but no clipping when tones stack.
    master = ctx.createDynamicsCompressor();
    master.connect(ctx.destination);
  }
  if (ctx.state !== 'running') ctx.resume();
}

// One oscillator.
// sustain: hold volume, else decay over dur. warble/rate: vibrato depth (Hz) and speed. filter: lowpass cutoff.
function tone(t, freq, dur, { type = 'sine', to, vol = 0.6, sustain = false, attack = 0.01, warble = 0, rate = 30, filter } = {}) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  if (warble) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = rate;
    depth.gain.value = warble;
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(t);
    lfo.stop(t + dur);
  }
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + attack);
  if (sustain) gain.gain.setValueAtTime(vol, t + dur - 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let out = osc;
  if (filter) {
    const lp = ctx.createBiquadFilter();
    lp.frequency.value = filter;
    out = osc.connect(lp);
  }
  out.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + dur);
}

const S = { sustain: true };
const SAW = { sustain: true, type: 'sawtooth' };

export const SOUNDS = {
  schiffshorn: {
    label: 'Schiffshorn',
    play: (t) => {
      const horn = { ...SAW, attack: 0.15, filter: 700, vol: 0.5 };
      tone(t, 65, 2.5, horn);
      tone(t, 65.6, 2.5, horn);
      tone(t, 98, 2.5, { ...horn, vol: 0.3 });
    },
  },
  stadionhorn: {
    label: 'Stadion-Horn',
    play: (t) => [440, 554, 659].forEach((f) => tone(t, f, 1, { ...SAW, filter: 3000, vol: 0.3 })),
  },
  boxglocke: {
    label: 'Boxring-Glocke',
    play: (t) => {
      for (const at of [0, 0.3, 0.6]) {
        tone(t + at, 1250, 1.2, { vol: 0.5 });
        tone(t + at, 3450, 0.8, { vol: 0.2 });
        tone(t + at, 6750, 0.4, { vol: 0.1 });
      }
    },
  },
  fanfare: {
    label: 'Fanfare',
    play: (t) => {
      const brass = { ...SAW, filter: 2500, vol: 0.35 };
      [523, 659, 784].forEach((f, i) => tone(t + i * 0.13, f, 0.12, brass));
      tone(t + 0.39, 1047, 0.6, brass);
    },
  },
  buzzer: {
    label: 'Buzzer',
    play: (t) => {
      tone(t, 180, 1, { ...S, type: 'square', vol: 0.3 });
      tone(t, 187, 1, { ...S, type: 'square', vol: 0.3 });
    },
  },
  sirene: { label: 'Sirene', play: (t) => tone(t, 900, 1.6, { ...SAW, filter: 2000, warble: 300, rate: 2, vol: 0.4 }) },
  pfiff: { label: 'Pfiff', play: (t) => tone(t, 2800, 0.8, { ...S, vol: 0.4, warble: 200 }) },
  hupe: {
    label: 'Hupe',
    play: (t) => {
      tone(t, 220, 0.9, { ...SAW, vol: 0.3 });
      tone(t, 277, 0.9, { ...SAW, vol: 0.3 });
    },
  },
  gong: {
    label: 'Gong',
    play: (t) => {
      tone(t, 196, 2.5, { vol: 0.7 });
      tone(t, 396, 2, { vol: 0.3 });
      tone(t, 587, 1.5, { vol: 0.2 });
    },
  },
  glocke: {
    label: 'Glocke',
    play: (t) => {
      tone(t, 1568, 1.5, { vol: 0.5 });
      tone(t, 3142, 1, { vol: 0.15 });
    },
  },
  piep: { label: 'Piep', play: (t) => tone(t, 880, 0.4, S) },
  doppel: {
    label: 'Doppelpiep',
    play: (t) => {
      tone(t, 1000, 0.15, S);
      tone(t + 0.22, 1000, 0.15, S);
    },
  },
  hoch: { label: 'Aufsteigend', play: (t) => tone(t, 440, 0.5, { ...S, to: 1320 }) },
  runter: { label: 'Absteigend', play: (t) => tone(t, 1320, 0.6, { ...S, to: 440 }) },
  aus: { label: 'Aus', play: () => {} },
};

export function play(id) {
  if (ctx && SOUNDS[id]) SOUNDS[id].play(ctx.currentTime);
}

// Countdown tick at 3-2-1.
export const tick = () => ctx && tone(ctx.currentTime, 880, 0.15);
