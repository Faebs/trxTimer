import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, normalize } from '../js/settings.js';
import { SOUNDS } from '../js/sound.js';

test('empty input gives defaults', () => {
  assert.deepEqual(normalize({}), DEFAULTS);
});

test('removed fields from old saves are dropped', () => {
  assert.equal('explainSec' in normalize({ explainSec: 120 }), false);
});

test('values are clamped and rounded', () => {
  const c = normalize({ prepSec: 30, stations: 0, sets: 99, restSec: -5, changeSec: 12.6, rounds: [1, 'x', 50] });
  assert.equal(c.prepSec, 10);
  assert.equal(c.stations, 1);
  assert.equal(c.sets, 10);
  assert.equal(c.restSec, 0);
  assert.equal(c.changeSec, 13);
  assert.deepEqual(c.rounds, [5, 5, 50]);
});

test('default sounds exist', () => {
  assert.ok(SOUNDS[DEFAULTS.startSound] && SOUNDS[DEFAULTS.endSound]);
});

test('sounds: valid kept, unknown falls back', () => {
  const c = normalize({ startSound: 'gong', endSound: 'nope' });
  assert.equal(c.startSound, 'gong');
  assert.equal(c.endSound, DEFAULTS.endSound);
});

test('tapJump only true when explicitly true', () => {
  assert.equal(normalize({ tapJump: true }).tapJump, true);
  assert.equal(normalize({ tapJump: 'yes' }).tapJump, false);
});

test('empty rounds fall back to defaults', () => {
  assert.deepEqual(normalize({ rounds: [] }).rounds, DEFAULTS.rounds);
});
