import test from 'node:test';
import assert from 'node:assert/strict';
import { RULES } from '../web/runtime-anthem-v15/game-data.js';
import {
  advance, applyCommunismPenalty, claimPlan, createState, exportState, getStats, hydrateState, startPlan, getPlanCommunismReward,
} from '../web/runtime-anthem-v15/engine.js';

import {getAnthemReward} from '../web/runtime-anthem-v15/world.js';

const now = 1700000000000;

test('a plan stays available below the launch threshold after a political penalty and reload', () => {
  const state = createState(now);
  state.worldEconomyEnabled = true;
  state.publicBudget = state.totalEarned = 1000;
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
  const before = ready.publicBudget;
  assert.equal(ready.recovered, false);
  assert.equal(getStats(ready).plan.unlocked, true);
  assert.equal(getStats(ready).plan.communismReward, RULES.planCommunismReward);
  assert.deepEqual(claimPlan(ready, end), { ok: true, earned: RULES.planReward, communism: RULES.planCommunismReward });
  assert.equal(ready.publicBudget, before + RULES.planReward);

  const claimed = hydrateState(exportState(ready, end), end);
  assert.equal(claimPlan(claimed, end).reason, 'plan-not-ready');
  assert.equal(claimed.publicBudget, before + RULES.planReward);
  assert.equal(claimed.communism, RULES.planUnlock - 1 + RULES.planCommunismReward);
  assert.equal(getStats(claimed).plan.reward, 6000000);
  assert.equal(getStats(claimed).plan.unlocked, true);
  claimed.communism = RULES.planUnlock - 1;
  assert.equal(getStats(claimed).plan.unlocked, false);
  assert.equal(startPlan(claimed, end).reason, 'locked');
  claimed.communism = RULES.planUnlock;
  assert.equal(startPlan(claimed, end).ok, true);
});

test('duration is fixed at launch, rouble rewards grow, and communism rewards retain their minimum at low production', () => {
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

test('plan communism reward is five anthem bonuses above 100 and at least 500 otherwise',()=>{
 const s=createState(now);s.worldEconomyEnabled=true;s.communism=RULES.planUnlock;
 for(const [count,anthem,plan] of [[0,10,500],[2400,96,500],[2500,100,500],[2501,100,500],[2513,101,505],[4000,200,1000],[6000,360,1800]]){
  s.owned.matches=count;
  assert.ok(Math.abs(getAnthemReward(s)-anthem)<1e-9);
  assert.ok(Math.abs(getPlanCommunismReward(s)-plan)<1e-9);
  assert.ok(Math.abs(getStats(s,now).plan.communismReward-plan)<1e-9);
 }
});

test('already running plans keep their duration and use the latest anthem bonus when claimed after reload',()=>{
 const s=createState(now);s.worldEconomyEnabled=true;s.communism=RULES.planUnlock;
 s.owned.matches=2400;
 const plan=startPlan(s,now);
 assert.equal(getStats(s,now).plan.communismReward,500);
 s.owned.matches=6000;
 assert.equal(getStats(s,now).plan.communismReward,1800);
 assert.equal(getStats(s,now).plan.durationMs,plan.durationMs);
 const end=now+plan.durationMs;
 advance(s,end);
 const loaded=hydrateState(exportState(s,end),end);
 const before=loaded.communism;
 assert.equal(getStats(loaded,end).plan.communismReward,1800);
 assert.deepEqual(claimPlan(loaded,end),{ok:true,earned:RULES.planReward,communism:1800});
 assert.equal(loaded.communism,before+1800);
 assert.equal(claimPlan(loaded,end).ok,false);
});
