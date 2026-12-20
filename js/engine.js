// Pure timer logic: no DOM, no clock.

// Phase list for one round (Durchgang). Phases with 0 s are dropped.
export function buildRound(cfg, roundIdx) {
  const active = cfg.rounds[roundIdx];
  const phases = [];
  const add = (type, sec, station, set) => {
    if (sec > 0) phases.push({ type, sec, station, set });
  };
  add('prep', cfg.prepSec, 1, 1);
  for (let station = 1; station <= cfg.stations; station++) {
    for (let set = 1; set <= cfg.sets; set++) {
      add('active', active, station, set);
      if (set < cfg.sets) add('rest', cfg.restSec, station, set);
      else if (station < cfg.stations) add('change', cfg.changeSec, station, set);
      else add('explain', cfg.explainSec, station, set);
    }
  }
  return phases;
}

// Offset (ms) at which phase idx starts.
export function phaseStartMs(phases, idx) {
  let ms = 0;
  for (let i = 0; i < idx && i < phases.length; i++) ms += phases[i].sec * 1000;
  return ms;
}

// Where are we after elapsedMs?
export function stateAt(phases, elapsedMs) {
  let t = Math.max(0, elapsedMs);
  for (let i = 0; i < phases.length; i++) {
    const ms = phases[i].sec * 1000;
    if (t < ms) return { phaseIdx: i, remainingMs: ms - t, done: false };
    t -= ms;
  }
  return { phaseIdx: phases.length - 1, remainingMs: 0, done: true };
}
