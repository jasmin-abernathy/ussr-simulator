import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createState, hydrateState, exportState, advance, corruptionGrossPerMinute, spendPublicBudget,
  advanceDiplomacy, getDiplomaticCrisis, getDiplomaticCrises, resolveDiplomaticCrisis,
} from '../web/runtime-anthem-v15/engine.js';
import { chooseCountry, cooperate, getCooperation, ensureWaveCommunismAnchor, COUNTRIES, createWorld, getWorldStats, USA_COUNTRY_ID } from '../web/runtime-anthem-v15/world.js';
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
  assert.equal(reopened.diplomacy.nextAt, reopened.lastUpdate + 20 * minute);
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
  assert.equal(corruptionGrossPerMinute(reopened), 0);
  assert.equal(reopened.diplomacy.nextAt, due + 20 * minute);

  const next = hydrateState(exportState(reopened, reopened.lastUpdate), reopened.diplomacy.nextAt);
  assert.equal(next.diplomacy.lastId, 'local-revolt');
  assert.equal(advanceDiplomacy(next, 1, false, next.lastUpdate, firstRoll), true);
  assert.equal(getDiplomaticCrisis(next).id, 'short-supply');
});

test('an existing campaign keeps its appointment and switches to the worldwide pool at 195 countries', () => {
  const state = Object.assign(fresh(), { publicBudget: 100_000_000, communism: 100_000 });
  const world = createWorld();
  chooseCountry(world, '0');
  world.partners = COUNTRIES.filter(country => country.id !== world.origin && country.id !== USA_COUNTRY_ID).map(country => country.id);
  assert.equal(getWorldStats(world).totalJoined, 194);
  advanceDiplomacy(state, world.partners.length, false, now, firstRoll);
  const due = state.diplomacy.nextAt;
  ensureWaveCommunismAnchor(world,state);
  state.communism = getCooperation(world,state,USA_COUNTRY_ID).threshold;
  state.publicBudget = getCooperation(world,state,USA_COUNTRY_ID).cost;
  assert.equal(cooperate(world, state, USA_COUNTRY_ID).ok, true);
  const complete = getWorldStats(world).totalJoined === COUNTRIES.length;
  assert.equal(complete, true);
  assert.equal(advanceDiplomacy(state, world.partners.length, complete, due - 1, firstRoll), false);
  assert.equal(advanceDiplomacy(state, world.partners.length, complete, due, firstRoll), true);
  assert.equal(getDiplomaticCrisis(state).id, 'exit-movement');
  state.owned.dissidence = 6;
  state.publicServicesLevel = 8;
  state.citizensInspectorates = 1;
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

test('all four civic crises resolve with one of each required institution, without consuming it',()=>{
  const state=fresh();state.publicBudget=1e9;
  for(const id of ['conflicting-news','public-contracts','exit-movement','solidarity-budget']){
    state.diplomacy.activeId=id;
    const crisis=getDiplomaticCrisis(state);
    for(const {item,level} of crisis.requirements){
      if(item==='transparencyHouses'||item==='citizensInspectorates'){
        assert.equal(level,1);
        const project=item==='transparencyHouses'?'transparency':'inspectorates';
        if(!state[item]){
          assert.equal(getDiplomaticCrisis(state).ready,false);
          assert.equal(spendPublicBudget(state,project).ok,true);
        }
      } else if(Object.hasOwn(state,item)) state[item]=level;
      else state.owned[item]=level;
    }
    assert.equal(getDiplomaticCrisis(state).ready,true);
    assert.equal(resolveDiplomaticCrisis(state,now,firstRoll),true);
    assert.equal(state.transparencyHouses,1);
    if(id!=='conflicting-news')assert.equal(state.citizensInspectorates,1);
  }
});

test('multiple partner countries independently receive and resolve crises, surviving reload',()=>{
 const state=fresh(),partners=['4','8','15','22'];
 advanceDiplomacy(state,partners,false,now,firstRoll);
 for(let i=0;i<3;i++)assert.equal(advanceDiplomacy(state,partners,false,state.diplomacy.nextAt,firstRoll),true);
 assert.equal(advanceDiplomacy(state,partners,false,state.diplomacy.nextAt,firstRoll),false);
 const active=getDiplomaticCrises(state);
 assert.deepEqual(active.map(c=>c.countryId),['4','8','15']);
 assert.equal(new Set(active.map(c=>c.key)).size,3);
 const restored=hydrateState(exportState(state,now),now);
 assert.deepEqual(getDiplomaticCrises(restored).map(c=>c.key),active.map(c=>c.key));
 assert.ok(Math.abs(corruptionGrossPerMinute(restored)-active.reduce((a,c)=>a+c.corruptionPerMinute,0))<1e-10);
 const chosen=getDiplomaticCrises(restored)[1];
 for(const requirement of chosen.requirements){
  if(Object.hasOwn(restored,requirement.item))restored[requirement.item]=requirement.level;
  else restored.owned[requirement.item]=requirement.level;
 }
 assert.equal(resolveDiplomaticCrisis(restored,now,firstRoll,chosen.key),true);
 assert.deepEqual(getDiplomaticCrises(restored).map(c=>c.countryId),['4','15']);
});
