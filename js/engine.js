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

// --- Slots: one per set, across all rounds (for the timeline). ---

export const slotCount = (cfg) => cfg.rounds.length * cfg.stations * cfg.sets;

export const slotOf = (cfg, round, station, set) => (round * cfg.stations + station - 1) * cfg.sets + set - 1;

export function slotInfo(cfg, slot) {
  const st = Math.floor(slot / cfg.sets);
  return { round: Math.floor(st / cfg.stations), station: (st % cfg.stations) + 1, set: (slot % cfg.sets) + 1 };
}

// Slot of phase idx: its own set, or the next set during a pause. Explain → last set of the round.
export function slotAt(cfg, round, phases, idx) {
  const p = phases.slice(idx).find((x) => x.type === 'active') ?? { station: cfg.stations, set: cfg.sets };
  return slotOf(cfg, round, p.station, p.set);
}

// Phase index to seek to for a set. Round start includes the count-in.
export function seekIndex(phases, station, set) {
  const i = phases.findIndex((p) => p.type === 'active' && p.station === station && p.set === set);
  return i === 1 && phases[0].type === 'prep' ? 0 : i;
}
