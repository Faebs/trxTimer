import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, normalize } from '../js/settings.js';

test('empty input gives defaults', () => {
  assert.deepEqual(normalize({}), DEFAULTS);
});

test('values are clamped and rounded', () => {
  const c = normalize({ stations: 0, sets: 99, restSec: -5, explainSec: 12.6, rounds: [1, 'x', 50] });
  assert.equal(c.stations, 1);
  assert.equal(c.sets, 10);
  assert.equal(c.restSec, 0);
  assert.equal(c.explainSec, 13);
  assert.deepEqual(c.rounds, [5, 5, 50]);
});

test('empty rounds fall back to defaults', () => {
  assert.deepEqual(normalize({ rounds: [] }).rounds, DEFAULTS.rounds);
});
