import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, exportState, getStats, hydrateState, reduceInflation } from '../web/runtime-anthem-v15/engine.js';
import { RULES } from '../web/runtime-anthem-v15/game-data.js';

const midnight = new Date(2026, 11, 9).getTime();

test('two clean-ups spend public funds, survive saving and reset at local midnight', () => {
  const beforeMidnight = midnight - 1;
  const state = createState(beforeMidnight);
  Object.assign(state, { worldEconomyEnabled: true, corruption: 25, publicBudget: 60, taxSteps: RULES.taxInflationStep });
  assert.equal(getStats(state, beforeMidnight).cleanupQuota.remaining, 2);

  assert.equal(reduceInflation(state, beforeMidnight).ok, true);
  assert.equal(getStats(state, beforeMidnight).cleanupQuota.remaining, 1);
  assert.equal(reduceInflation(state, beforeMidnight).ok, true);

  const restored = hydrateState(exportState(state, beforeMidnight), beforeMidnight);
  assert.equal(getStats(restored, beforeMidnight).canReduceInflation, false);
  assert.equal(getStats(restored, beforeMidnight).cleanupQuota.remaining, 0);
  assert.equal(reduceInflation(restored, beforeMidnight).reason, 'cleanup-quota');
  assert.equal(restored.publicBudget, 30);
  assert.equal(restored.corruption, 15);

  assert.equal(getStats(restored, midnight).cleanupQuota.remaining, 2);
  assert.equal(reduceInflation(restored, midnight).ok, true);
  assert.equal(getStats(restored, midnight).cleanupQuota.remaining, 1);
  assert.equal(getStats(restored, beforeMidnight).cleanupQuota.remaining, 1);
});

test('old saves get two uses, and only successful clean-ups consume them', () => {
  const old = createState(midnight);
  delete old.cleanupDay;
  delete old.cleanupUses;
  Object.assign(old, { worldEconomyEnabled: true, corruption: 10, publicBudget: 14 });
  const state = hydrateState(old, midnight);
  assert.equal(getStats(state, midnight).cleanupQuota.remaining, 2);
  assert.equal(reduceInflation(state, midnight).reason, 'public-funds');

  Object.assign(state, { corruption: 0, taxSteps: RULES.taxInflationStep });
  assert.equal(reduceInflation(state, midnight).ok, true);
  assert.equal(state.taxSteps, 0);
  assert.equal(getStats(state, midnight).cleanupQuota.remaining, 2);
});
