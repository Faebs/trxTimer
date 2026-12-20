import { buildRound, phaseStartMs, seekIndex, slotAt, slotCount, slotInfo, stateAt } from './engine.js';
import { LIMITS, clamp, load, save } from './settings.js';
import { SOUNDS, play, tick, unlock } from './sound.js';
import { VERSION } from './version.js';

const $ = (id) => document.getElementById(id);
const LABEL = { prep: 'FERTIG MACHEN', active: 'AKTIV', rest: 'PAUSE', change: 'WECHSEL' };
const fmt = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

const cfg = load();

// status: idle | running | paused | ready (round done, waiting) | finished
const run = { status: 'idle', round: 0, phases: [], elapsed: 0, since: 0 };

const elapsedNow = () => run.elapsed + (run.status === 'running' ? Date.now() - run.since : 0);

function setElapsed(ms) {
  run.elapsed = ms;
  run.since = Date.now();
}

function startRound(idx) {
  run.round = idx;
  run.phases = buildRound(cfg, idx);
  run.status = 'running';
  last.key = '';
  setElapsed(0);
}

function finishRound() {
  run.status = run.round + 1 < cfg.rounds.length ? 'ready' : 'finished';
  run.elapsed = 0;
  play(cfg.endSound);
  keepAwake();
}

// --- signals & screen ---

let last = { key: '', sec: 0 };

// Start tone when work begins, end tone when it stops, ticks at 3-2-1. Prep starts silent.
// Only tracked while running: a phase reached while paused gets its tone on resume.
function signal(key, sec, type) {
  if (run.status !== 'running') return;
  if (key !== last.key) {
    if (type === 'active') play(cfg.startSound);
    else if (type !== 'prep') play(cfg.endSound);
  }
  else if (sec !== last.sec && sec <= 3) tick();
  last = { key, sec };
}

let wakeLock = null;

async function keepAwake() {
  const want = ['running', 'paused', 'ready'].includes(run.status) && document.visibilityState === 'visible';
  try {
    if (want && !wakeLock && 'wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.onrelease = () => (wakeLock = null);
    } else if (!want && wakeLock) {
      await wakeLock.release();
    }
  } catch {
    // Not available (e.g. plain http): iPad auto-lock must be off.
  }
}

// --- controls ---

function toggle() {
  if (run.status === 'running') {
    run.elapsed = elapsedNow();
    run.status = 'paused';
  } else if (run.status === 'paused') {
    run.status = 'running';
    run.since = Date.now();
  } else if (run.status === 'ready') {
    startRound(run.round + 1);
  } else {
    startRound(0);
  }
  keepAwake();
  render();
}

function jump(delta) {
  if (run.status !== 'running' && run.status !== 'paused') return;
  const { phaseIdx } = stateAt(run.phases, elapsedNow());
  const intoPhase = elapsedNow() - phaseStartMs(run.phases, phaseIdx);
  // Back: restart current phase, or go to previous if just started.
  const target = delta > 0 ? phaseIdx + 1 : intoPhase > 2000 ? phaseIdx : Math.max(0, phaseIdx - 1);
  if (target >= run.phases.length) finishRound();
  else setElapsed(phaseStartMs(run.phases, target));
  last.key = ''; // lands on a phase start: give it its tone, also when restarting the same phase
  render();
}

// Jump to a set (any round). Keeps running if running, otherwise waits paused there.
function seek(slot) {
  const { round, station, set } = slotInfo(cfg, slot);
  run.round = round;
  run.phases = buildRound(cfg, round);
  if (run.status !== 'running') run.status = 'paused';
  setElapsed(phaseStartMs(run.phases, seekIndex(run.phases, station, set)));
  last.key = ''; // lands on a set start: give it its tone, also when restarting the same set
  keepAwake();
  render();
}

function reset() {
  Object.assign(run, { status: 'idle', round: 0, phases: [], elapsed: 0 });
  keepAwake();
  render();
}

// --- run view ---

function render() {
  const { status } = run;
  const perRound = cfg.stations * cfg.sets;
  let at = 0; // timeline position in slots
  if (status === 'running' || status === 'paused') {
    const s = stateAt(run.phases, elapsedNow());
    if (s.done) {
      finishRound();
      return render();
    }
    const p = run.phases[s.phaseIdx];
    const next = run.phases[s.phaseIdx + 1];
    const sec = Math.ceil(s.remainingMs / 1000);
    signal(`${run.round}:${s.phaseIdx}`, sec, p.type);
    const slot = slotAt(cfg, run.round, run.phases, s.phaseIdx);
    if (p.type === 'active') at = slot + 1 - s.remainingMs / (p.sec * 1000);
    else at = slot;
    document.body.dataset.phase = p.type;
    $('phase-label').textContent = LABEL[p.type] + (status === 'paused' ? ' · PAUSIERT' : '');
    $('clock').textContent = fmt(sec);
    $('pos').textContent =
      p.type === 'change'
        ? `Weiter zu Station ${p.station + 1}/${cfg.stations}`
        : `Station ${p.station}/${cfg.stations} · Satz ${p.set}/${cfg.sets}`;
    $('next').textContent = next ? `Danach: ${LABEL[next.type]} ${fmt(next.sec)}` : 'Danach: Durchgang fertig';
    $('toggle').textContent = status === 'paused' ? 'Weiter' : 'Pause';
  } else {
    const nextRound = status === 'ready' ? run.round + 1 : 0;
    at = status === 'finished' ? slotCount(cfg) : nextRound * perRound;
    document.body.dataset.phase = 'idle';
    $('phase-label').textContent = { idle: 'BEREIT', ready: 'BEREIT', finished: 'FERTIG' }[status];
    $('clock').textContent = status === 'finished' ? '✓' : fmt(cfg.rounds[nextRound]);
    $('pos').textContent = status === 'finished' ? 'Alle Durchgänge geschafft' : `${cfg.stations} Stationen × ${cfg.sets} Sätze`;
    $('next').textContent = status === 'ready' ? `Durchgang ${nextRound + 1} starten` : '';
    $('toggle').textContent = status === 'finished' ? 'Neu starten' : 'Start';
  }
  const shownRound = status === 'ready' ? run.round + 1 : run.round;
  $('round').textContent = `Durchgang ${Math.min(shownRound, cfg.rounds.length - 1) + 1}/${cfg.rounds.length}`;
  $('scrub-fill').style.height = $('scrub-mark').style.top = pct(Math.min(at, slotCount(cfg)));
}

// --- timeline ---

const pct = (slot) => `${(slot / slotCount(cfg)) * 100}%`;

// Round dividers with number, a tick per station, a short tick per set.
function renderTrack() {
  const perRound = cfg.stations * cfg.sets;
  let html = '';
  for (let r = 0; r < cfg.rounds.length; r++) {
    const top = pct(r * perRound);
    html += `<div class="tick round" style="top:${top}"></div><div class="round-label" style="top:${top}">${r + 1}</div>`;
    for (let i = 1; i < perRound; i++) {
      const cls = i % cfg.sets ? 'tick set' : 'tick';
      html += `<div class="${cls}" style="top:${pct(r * perRound + i)}"></div>`;
    }
  }
  $('scrub-track').innerHTML = html;
}

// Drag shows a bubble with the target, jump on release. Tap jumps only if enabled.
const DRAG_PX = 10;
let drag = null; // { y0, moved }
let dragSlot = null;

function preview(e) {
  const r = $('scrub').getBoundingClientRect();
  const n = slotCount(cfg);
  dragSlot = Math.min(n - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * n)));
  const { round, station, set } = slotInfo(cfg, dragSlot);
  const b = $('scrub-bubble');
  b.textContent = `Durchgang ${round + 1} · Station ${station} · Satz ${set}`;
  b.style.top = pct(dragSlot + 0.5);
  b.hidden = false;
}

function onScrubDown(e) {
  $('scrub').setPointerCapture(e.pointerId);
  drag = { y0: e.clientY, moved: false };
  if (cfg.tapJump) preview(e);
}

function onScrubMove(e) {
  if (!drag) return;
  if (!drag.moved && Math.abs(e.clientY - drag.y0) < DRAG_PX) return;
  drag.moved = true;
  preview(e);
}

function endDrag() {
  drag = null;
  dragSlot = null;
  $('scrub-bubble').hidden = true;
}

// --- settings view ---

const FIELDS = [
  ['prepSec', 'Einzählen vor Satz 1', fmt],
  ['stations', 'Stationen', String],
  ['sets', 'Sätze pro Station', String],
  ['restSec', 'Pause zwischen Sätzen', fmt],
  ['changeSec', 'Zirkelwechsel', fmt],
];

const stepper = (label, value, attrs, extra = '<span class="spacer"></span>') => `
  <div class="row">
    <span class="label">${label}</span>
    <button ${attrs} data-dir="-1">−</button>
    <span class="value">${value}</span>
    <button ${attrs} data-dir="1">+</button>
    ${extra}
  </div>`;

const SOUND_FIELDS = [
  ['startSound', 'Startton', 'Belastung beginnt'],
  ['endSound', 'Endton', 'Belastung endet'],
];

const options = (selected) =>
  Object.entries(SOUNDS)
    .map(([id, s]) => `<option value="${id}" ${id === selected ? 'selected' : ''}>${s.label}</option>`)
    .join('');

function renderSettings() {
  $('sounds').innerHTML = SOUND_FIELDS.map(
    ([k, label, sub]) => `
    <div class="row">
      <span class="label">${label}<span class="sub">${sub}</span></span>
      <select data-sound="${k}">${options(cfg[k])}</select>
      <button data-preview="${k}" aria-label="Anhören">▶</button>
    </div>`,
  ).join('');
  for (const el of document.querySelectorAll('[data-flag]')) el.checked = cfg[el.dataset.flag];
  // Locked: what the running round is built from, and rounds already run (removing them shifts run.round).
  const inRound = run.status === 'running' || run.status === 'paused';
  const ran = (i) => run.status !== 'idle' && i <= run.round;
  $('fields').innerHTML = FIELDS.map(([k, label, f]) => {
    const lock = inRound && (k === 'stations' || k === 'sets') ? ' disabled' : '';
    return stepper(label, f(cfg[k]), `data-field="${k}"${lock}`);
  }).join('');
  $('rounds').innerHTML = cfg.rounds
    .map((sec, i) => {
      const lock = cfg.rounds.length < 2 || ran(i) ? 'disabled' : '';
      const remove = `<button data-remove="${i}" aria-label="Entfernen" ${lock}>✕</button>`;
      return stepper(`Durchgang ${i + 1}`, fmt(sec), `data-round="${i}"`, remove);
    })
    .join('');
}

function onSettingsTap(e) {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.preview) return play(cfg[b.dataset.preview]);
  const dir = Number(b.dataset.dir);
  if (b.dataset.field) {
    const k = b.dataset.field;
    cfg[k] = clamp(cfg[k] + dir * LIMITS[k][2], LIMITS[k]);
  } else if (b.dataset.round) {
    const i = Number(b.dataset.round);
    cfg.rounds[i] = clamp(cfg.rounds[i] + dir * LIMITS.active[2], LIMITS.active);
  } else if (b.dataset.remove && cfg.rounds.length > 1) {
    cfg.rounds.splice(Number(b.dataset.remove), 1);
  } else return;
  save(cfg);
  renderSettings();
}

function onSettingsChange(e) {
  const { sound, flag } = e.target.dataset;
  if (sound) {
    cfg[sound] = e.target.value;
    play(cfg[sound]);
  } else if (flag) {
    cfg[flag] = e.target.checked;
  } else return;
  save(cfg);
}

function addRound() {
  if (cfg.rounds.length >= 20) return;
  cfg.rounds.push(cfg.rounds.at(-1));
  save(cfg);
  renderSettings();
}

// --- wiring ---

$('toggle').onclick = toggle;
$('skip').onclick = () => jump(1);
$('back').onclick = () => jump(-1);
$('reset').onclick = reset;
$('open-settings').onclick = () => {
  renderSettings();
  $('settings').hidden = false;
};
$('close-settings').onclick = () => {
  $('settings').hidden = true;
  renderTrack();
  // Rounds may have been added or removed.
  if (run.status === 'ready' || run.status === 'finished') {
    run.status = run.round + 1 < cfg.rounds.length ? 'ready' : 'finished';
  }
  render();
};
$('settings').addEventListener('click', onSettingsTap);
$('settings').addEventListener('change', onSettingsChange);
$('add-round').onclick = addRound;
$('scrub').addEventListener('pointerdown', onScrubDown);
$('scrub').addEventListener('pointermove', onScrubMove);
$('scrub').addEventListener('pointerup', () => {
  if (dragSlot !== null) seek(dragSlot);
  endDrag();
});
$('scrub').addEventListener('pointercancel', endDrag);
$('version').textContent = `v${VERSION}`;
document.addEventListener('pointerdown', unlock);
document.addEventListener('visibilitychange', keepAwake);

// Ask the browser not to evict saved settings.
navigator.storage?.persist?.()?.catch(() => {});

// Offline cache only when hosted; local dev always loads fresh files.
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator && !isLocal) navigator.serviceWorker.register('sw.js');

renderTrack();
render();
setInterval(() => run.status === 'running' && render(), 100);
