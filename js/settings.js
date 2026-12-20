// Config: defaults, limits, persistence.

import { SOUNDS } from './sound.js';

const KEY = 'trxTimer.config';

export const DEFAULTS = {
  prepSec: 5,
  stations: 6,
  sets: 2,
  restSec: 15,
  changeSec: 30,
  explainSec: 120,
  rounds: [45, 40, 30],
  startSound: 'boxglocke',
  endSound: 'schiffshorn',
  tapJump: false,
};

// field: [min, max, step]
export const LIMITS = {
  prepSec: [0, 60, 5],
  stations: [1, 20, 1],
  sets: [1, 10, 1],
  restSec: [0, 600, 5],
  changeSec: [0, 600, 5],
  explainSec: [0, 1800, 15],
  active: [5, 1800, 5],
};

export const clamp = (v, [min, max]) => Math.min(max, Math.max(min, Math.round(Number(v)) || 0));

export function normalize(raw) {
  const cfg = { ...DEFAULTS, ...raw };
  const out = {};
  for (const k of ['prepSec', 'stations', 'sets', 'restSec', 'changeSec', 'explainSec']) out[k] = clamp(cfg[k], LIMITS[k]);
  const rounds = Array.isArray(cfg.rounds) && cfg.rounds.length ? cfg.rounds : DEFAULTS.rounds;
  out.rounds = rounds.slice(0, 20).map((s) => clamp(s, LIMITS.active));
  out.tapJump = cfg.tapJump === true;
  for (const k of ['startSound', 'endSound']) out[k] = Object.hasOwn(SOUNDS, cfg[k]) ? cfg[k] : DEFAULTS[k];
  return out;
}

export function load() {
  try {
    return normalize(JSON.parse(localStorage.getItem(KEY)) ?? {});
  } catch {
    return normalize({});
  }
}

export function save(cfg) {
  localStorage.setItem(KEY, JSON.stringify(cfg));
}
