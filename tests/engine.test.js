import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRound, phaseStartMs, seekIndex, slotAt, slotCount, slotInfo, slotOf, stateAt } from '../js/engine.js';

const cfg = { prepSec: 0, stations: 2, sets: 2, restSec: 10, changeSec: 20, explainSec: 60, rounds: [45, 30] };
const types = (phases) => phases.map((p) => p.type);

test('order: sets with rest, change between stations, explain at end', () => {
  const p = buildRound(cfg, 0);
  assert.deepEqual(types(p), ['active', 'rest', 'active', 'change', 'active', 'rest', 'active', 'explain']);
  assert.deepEqual(p.at(-1), { type: 'explain', sec: 60, station: 2, set: 2 });
  assert.deepEqual(p[3], { type: 'change', sec: 20, station: 1, set: 2 });
});

test('prep phase counts in before first set', () => {
  const p = buildRound({ ...cfg, prepSec: 5 }, 1);
  assert.deepEqual(p[0], { type: 'prep', sec: 5, station: 1, set: 1 });
  assert.equal(p[1].type, 'active');
  assert.equal(p.filter((x) => x.type === 'prep').length, 1);
});

test('active time per round', () => {
  assert.ok(buildRound(cfg, 0).filter((p) => p.type === 'active').every((p) => p.sec === 45));
  assert.ok(buildRound(cfg, 1).filter((p) => p.type === 'active').every((p) => p.sec === 30));
});

test('single station, single set: active then explain', () => {
  const p = buildRound({ ...cfg, stations: 1, sets: 1 }, 0);
  assert.deepEqual(types(p), ['active', 'explain']);
});

test('zero-second phases are dropped', () => {
  const p = buildRound({ ...cfg, restSec: 0, changeSec: 0, explainSec: 0 }, 0);
  assert.deepEqual(types(p), ['active', 'active', 'active', 'active']);
});

test('stateAt walks phases', () => {
  const p = buildRound(cfg, 0);
  assert.deepEqual(stateAt(p, 0), { phaseIdx: 0, remainingMs: 45000, done: false });
  assert.deepEqual(stateAt(p, 44999), { phaseIdx: 0, remainingMs: 1, done: false });
  assert.deepEqual(stateAt(p, 45000), { phaseIdx: 1, remainingMs: 10000, done: false });
  assert.equal(stateAt(p, phaseStartMs(p, 3)).phaseIdx, 3);
  const total = phaseStartMs(p, p.length);
  assert.equal(stateAt(p, total).done, true);
  assert.equal(stateAt(p, total - 1).done, false);
});

test('phaseStartMs sums previous phases', () => {
  const p = buildRound(cfg, 0);
  assert.equal(phaseStartMs(p, 0), 0);
  assert.equal(phaseStartMs(p, 2), 55000);
});

test('slots map round/station/set both ways', () => {
  const c = { ...cfg, stations: 3, sets: 2, rounds: [45, 30] };
  assert.equal(slotCount(c), 12);
  assert.equal(slotOf(c, 0, 1, 1), 0);
  assert.equal(slotOf(c, 1, 2, 2), 9);
  for (let i = 0; i < 12; i++) {
    const { round, station, set } = slotInfo(c, i);
    assert.equal(slotOf(c, round, station, set), i);
  }
});

test('slotAt: pause points to next set, explain to last', () => {
  const p = buildRound({ ...cfg, prepSec: 5 }, 1); // prep a r a c a r a e
  assert.equal(slotAt(cfg, 1, p, 0), 4); // prep -> set 1
  assert.equal(slotAt(cfg, 1, p, 2), 5); // rest -> set 2
  assert.equal(slotAt(cfg, 1, p, 4), 6); // change -> station 2 set 1
  assert.equal(slotAt(cfg, 1, p, p.length - 1), 7); // explain -> last
});

test('seekIndex: active phase, round start with count-in', () => {
  const p = buildRound({ ...cfg, prepSec: 5 }, 0);
  assert.equal(seekIndex(p, 1, 1), 0);
  assert.equal(p[seekIndex(p, 2, 1)].type, 'active');
  assert.deepEqual([p[seekIndex(p, 2, 1)].station, p[seekIndex(p, 2, 1)].set], [2, 1]);
  assert.equal(seekIndex(buildRound(cfg, 0), 1, 1), 0);
});
