import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, hydrateState, exportState, advance, corruptionGrossPerMinute } from '../web/runtime-anthem-v15/engine.js';
import { advanceDiplomacy, getDiplomaticCrisis, resolveDiplomaticCrisis } from '../web/runtime-anthem-v15/diplomacy.js';
import { chooseCountry, cooperate, COUNTRIES, createWorld, getWorldStats, USA_COUNTRY_ID } from '../web/runtime-anthem-v15/world.js';
import { translate } from '../web/runtime-anthem-v15/i18n.js';
import { EN } from '../web/runtime-anthem-v15/translations-en.js';

const now = 1_700_000_000_000;
const minute = 60_000;
const firstRoll = () => 0;
const fresh = () => Object.assign(createState(now), { worldEconomyEnabled: true });

test('a saved deadline starts with the first alliance and an overdue crisis opens only on return', () => {
  const state = fresh();
  const oldSave = exportState(state, now);
  delete oldSave.diplomacy;
  const restored = hydrateState(oldSave, now);
  assert.equal(restored.recovered, false);

  assert.equal(advanceDiplomacy(restored, 0, false, now, firstRoll), false);
  assert.equal(restored.diplomacy.nextAt, 0);
  assert.equal(advanceDiplomacy(restored, 1, false, now, firstRoll), false);
  const due = now + 8 * minute;
  assert.equal(restored.diplomacy.nextAt, due);
  assert.equal(advanceDiplomacy(restored, 1, false, due - 1, firstRoll), false);

  const reopened = hydrateState(exportState(restored, now), due + 60 * minute);
  assert.equal(reopened.corruption, 0);
  assert.equal(advanceDiplomacy(reopened, 1, false, reopened.lastUpdate, firstRoll), true);
  assert.equal(getDiplomaticCrisis(reopened).id, 'local-revolt');
  assert.equal(reopened.diplomacy.nextAt, 0);
  assert.equal(advanceDiplomacy(reopened, 1, false, reopened.lastUpdate, firstRoll), false);
});

test('all levels are required and resolving a saved crisis stops its corruption without consuming the items', () => {
  const state = fresh();
  advanceDiplomacy(state, 1, false, now, firstRoll);
  const due = state.diplomacy.nextAt;
  advance(state, due);
  assert.equal(advanceDiplomacy(state, 1, false, due, firstRoll), true);
  const reopened = hydrateState(exportState(state, due), due + minute);

  assert.equal(getDiplomaticCrisis(reopened).id, 'local-revolt');
  assert.ok(Math.abs(reopened.corruption - .08) < 1e-10);
  assert.equal(corruptionGrossPerMinute(reopened), .08);
  assert.equal(resolveDiplomaticCrisis(reopened, reopened.lastUpdate, firstRoll), false);
  reopened.publicServicesLevel = 1;
  assert.equal(getDiplomaticCrisis(reopened).ready, false);
  assert.equal(resolveDiplomaticCrisis(reopened, reopened.lastUpdate, firstRoll), false);
  reopened.owned.dissidence = 1;
  assert.equal(getDiplomaticCrisis(reopened).ready, true);
  assert.equal(resolveDiplomaticCrisis(reopened, reopened.lastUpdate, firstRoll), true);
  assert.equal(resolveDiplomaticCrisis(reopened, reopened.lastUpdate, firstRoll), false);
  assert.equal(reopened.owned.dissidence, 1);
  assert.equal(reopened.publicServicesLevel, 1);
  assert.equal(corruptionGrossPerMinute(reopened), .06);
  assert.equal(reopened.diplomacy.nextAt, reopened.lastUpdate + 20 * minute);

  const next = hydrateState(exportState(reopened, reopened.lastUpdate), reopened.diplomacy.nextAt);
  assert.equal(next.diplomacy.lastId, 'local-revolt');
  assert.equal(advanceDiplomacy(next, 1, false, next.lastUpdate, firstRoll), true);
  assert.equal(getDiplomaticCrisis(next).id, 'short-supply');
});

test('an existing campaign keeps its appointment and switches to the worldwide pool at 195 countries', () => {
  const state = Object.assign(fresh(), { cash: 100_000_000, communism: 100_000 });
  const world = createWorld();
  chooseCountry(world, '0');
  world.partners = COUNTRIES.filter(country => country.id !== world.origin && country.id !== USA_COUNTRY_ID).map(country => country.id);
  assert.equal(getWorldStats(world).totalJoined, 194);
  advanceDiplomacy(state, world.partners.length, false, now, firstRoll);
  const due = state.diplomacy.nextAt;
  assert.equal(cooperate(world, state, USA_COUNTRY_ID).ok, true);
  const complete = getWorldStats(world).totalJoined === COUNTRIES.length;
  assert.equal(complete, true);
  assert.equal(advanceDiplomacy(state, world.partners.length, complete, due - 1, firstRoll), false);
  assert.equal(advanceDiplomacy(state, world.partners.length, complete, due, firstRoll), true);
  assert.equal(getDiplomaticCrisis(state).id, 'exit-movement');
  state.owned.dissidence = 6;
  state.publicServicesLevel = 8;
  state.citizensInspectorates = 5;
  assert.equal(resolveDiplomaticCrisis(state, due, firstRoll), true);
  assert.equal(advanceDiplomacy(state, world.partners.length, complete, state.diplomacy.nextAt, firstRoll), true);
  assert.equal(getDiplomaticCrisis(state).id, 'solidarity-budget');
  assert.equal(getWorldStats(world).totalJoined, 195);
});

test('all nine randomly selectable scenarios have distinct requirements and English copy', () => {
  const seen = new Set();
  const requirements = new Set();
  for (const [partners, complete] of [[1, false], [30, false], [194, true]]) {
    for (const roll of [0, .5, .99]) {
      const state = fresh();
      advanceDiplomacy(state, partners, complete, now, firstRoll);
      advanceDiplomacy(state, partners, complete, state.diplomacy.nextAt, () => roll);
      const crisis = getDiplomaticCrisis(state);
      seen.add(crisis.id);
      requirements.add(JSON.stringify(crisis.requirements.map(({ item, level }) => [item, level])));
      assert.ok(crisis.requirements.length >= 2);
      assert.equal(new Set(crisis.requirements.map(item => item.item)).size, crisis.requirements.length);
      for (const item of crisis.requirements) {
        assert.ok(item.name);
        assert.ok(Object.hasOwn(EN, item.name), item.name);
      }
      assert.notEqual(translate(crisis.name), crisis.name);
      assert.notEqual(translate(crisis.description), crisis.description);
    }
  }
  assert.equal(seen.size, 9);
  assert.equal(requirements.size, 9);
});
