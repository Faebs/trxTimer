import { buildRound, phaseStartMs, stateAt } from './engine.js';
import { LIMITS, clamp, load, save } from './settings.js';
import { phaseChange, tick, unlock } from './sound.js';
import { VERSION } from './version.js';

const $ = (id) => document.getElementById(id);
const LABEL = { active: 'AKTIV', rest: 'PAUSE', change: 'WECHSEL', explain: 'ERKLÄREN' };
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
  phaseChange();
  keepAwake();
}

// --- signals & screen ---

let last = { key: '', sec: 0 };

// Long tone on phase change, short ticks at 3-2-1.
function signal(key, sec) {
  if (run.status === 'running') {
    if (key !== last.key) phaseChange();
    else if (sec !== last.sec && sec <= 3) tick();
  }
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
  if (status === 'running' || status === 'paused') {
    const s = stateAt(run.phases, elapsedNow());
    if (s.done) {
      finishRound();
      return render();
    }
    const p = run.phases[s.phaseIdx];
    const next = run.phases[s.phaseIdx + 1];
    const sec = Math.ceil(s.remainingMs / 1000);
    signal(`${run.round}:${s.phaseIdx}`, sec);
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
    document.body.dataset.phase = 'idle';
    $('phase-label').textContent = { idle: 'BEREIT', ready: 'BEREIT', finished: 'FERTIG' }[status];
    $('clock').textContent = status === 'finished' ? '✓' : fmt(cfg.rounds[nextRound]);
    $('pos').textContent = status === 'finished' ? 'Alle Durchgänge geschafft' : `${cfg.stations} Stationen × ${cfg.sets} Sätze`;
    $('next').textContent = status === 'ready' ? `Durchgang ${nextRound + 1} starten` : '';
    $('toggle').textContent = status === 'finished' ? 'Neu starten' : 'Start';
  }
  const shownRound = status === 'ready' ? run.round + 1 : run.round;
  $('round').textContent = `Durchgang ${Math.min(shownRound, cfg.rounds.length - 1) + 1}/${cfg.rounds.length}`;
}

// --- settings view ---

const FIELDS = [
  ['stations', 'Stationen', String],
  ['sets', 'Sätze pro Station', String],
  ['restSec', 'Pause zwischen Sätzen', fmt],
  ['changeSec', 'Zirkelwechsel', fmt],
  ['explainSec', 'Erklärpause', fmt],
];

const stepper = (label, value, attrs, extra = '<span class="spacer"></span>') => `
  <div class="row">
    <span class="label">${label}</span>
    <button ${attrs} data-dir="-1">−</button>
    <span class="value">${value}</span>
    <button ${attrs} data-dir="1">+</button>
    ${extra}
  </div>`;

function renderSettings() {
  $('fields').innerHTML = FIELDS.map(([k, label, f]) => stepper(label, f(cfg[k]), `data-field="${k}"`)).join('');
  $('rounds').innerHTML = cfg.rounds
    .map((sec, i) => {
      const remove = `<button data-remove="${i}" aria-label="Entfernen" ${cfg.rounds.length < 2 ? 'disabled' : ''}>✕</button>`;
      return stepper(`Durchgang ${i + 1}`, fmt(sec), `data-round="${i}"`, remove);
    })
    .join('');
}

function onSettingsTap(e) {
  const b = e.target.closest('button');
  if (!b) return;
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
  // Rounds may have been added or removed.
  if (run.status === 'ready' || run.status === 'finished') {
    run.status = run.round + 1 < cfg.rounds.length ? 'ready' : 'finished';
  }
  render();
};
$('settings').addEventListener('click', onSettingsTap);
$('add-round').onclick = addRound;
$('version').textContent = `v${VERSION}`;
document.addEventListener('pointerdown', unlock);
document.addEventListener('visibilitychange', keepAwake);

// Offline cache only when hosted; local dev always loads fresh files.
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator && !isLocal) navigator.serviceWorker.register('sw.js');

render();
setInterval(() => run.status === 'running' && render(), 100);
