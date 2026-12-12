import test from 'node:test';
import assert from 'node:assert/strict';
import { RULES } from '../web/runtime-anthem-v15/game-data.js';
import {
  advance, applyCommunismPenalty, claimPlan, createState, exportState, getStats, hydrateState, startPlan,
} from '../web/runtime-anthem-v15/engine.js';

const now = 1700000000000;

test('a plan stays available below the launch threshold after a political penalty and reload', () => {
  const state = createState(now);
  state.worldEconomyEnabled = true;
  state.cash = state.totalEarned = 1000;
  state.communism = RULES.planUnlock;

  assert.deepEqual(startPlan(state, now), { ok: true, durationMs: RULES.planDurationMs });
  assert.equal(applyCommunismPenalty(state, 1), 1);
  assert.equal(state.communism, RULES.planUnlock - 1);
  assert.equal(getStats(state).plan.unlocked, true);

  const halfway = hydrateState(exportState(state, now), now + RULES.planDurationMs / 2);
  assert.equal(halfway.recovered, false);
  assert.equal(halfway.plan.status, 'running');
  assert.equal(halfway.plan.remainingMs, RULES.planDurationMs / 2);
  assert.equal(getStats(halfway).plan.unlocked, true);
  assert.equal(claimPlan(halfway, halfway.lastUpdate).reason, 'plan-not-ready');

  const end = now + RULES.planDurationMs;
  const offline = hydrateState(exportState(halfway, halfway.lastUpdate), end);
  assert.equal(offline.plan.status, 'ready');
  assert.equal(offline.communism, RULES.planUnlock - 1);

  const ready = hydrateState(exportState(offline, end), end);
  const before = ready.cash;
  assert.equal(ready.recovered, false);
  assert.equal(getStats(ready).plan.unlocked, true);
  assert.equal(getStats(ready).plan.communismReward, RULES.planCommunismReward);
  assert.deepEqual(claimPlan(ready, end), { ok: true, earned: RULES.planReward, communism: RULES.planCommunismReward });
  assert.equal(ready.cash, before + RULES.planReward);

  const claimed = hydrateState(exportState(ready, end), end);
  assert.equal(claimPlan(claimed, end).reason, 'plan-not-ready');
  assert.equal(claimed.cash, before + RULES.planReward);
  assert.equal(claimed.communism, RULES.planUnlock - 1 + RULES.planCommunismReward);
  assert.equal(getStats(claimed).plan.reward, 6000000);
  assert.equal(getStats(claimed).plan.unlocked, true);
  claimed.communism = RULES.planUnlock - 1;
  assert.equal(getStats(claimed).plan.unlocked, false);
  assert.equal(startPlan(claimed, end).reason, 'locked');
  claimed.communism = RULES.planUnlock;
  assert.equal(startPlan(claimed, end).ok, true);
});

test('duration is fixed at launch, rouble rewards grow, and communism rewards stay fixed', () => {
  const state = createState(now);
  state.communism = RULES.planUnlock;
  state.owned.beer = 1;

  const first = startPlan(state, now);
  assert.equal(first.durationMs, RULES.planDurationMs - RULES.beerReductionMs);
  state.owned.beer = 43;
  const running = getStats(state).plan;
  assert.equal(running.durationMs, first.durationMs);
  assert.equal(running.nextDurationMs, RULES.minimumPlanDurationMs);

  const firstEnd = now + first.durationMs;
  advance(state, firstEnd);
  assert.equal(state.plan.status, 'ready');
  assert.deepEqual(claimPlan(state, firstEnd), { ok: true, earned: 5000000, communism: RULES.planCommunismReward });
  assert.equal(startPlan(state, firstEnd).durationMs, RULES.minimumPlanDurationMs);
  assert.deepEqual(claimPlan(state, firstEnd + RULES.minimumPlanDurationMs), { ok: true, earned: 6000000, communism: RULES.planCommunismReward });
  assert.equal(state.communism, RULES.planUnlock + 2 * RULES.planCommunismReward);
});
