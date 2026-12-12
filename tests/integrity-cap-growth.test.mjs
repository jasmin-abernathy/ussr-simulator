import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,hydrateState,exportState,getIntegrityInstitutionCaps,publicProjectOffers,spendPublicBudget} from '../web/runtime-anthem-v15/engine.js';
const NOW=1700000000000;
const fresh=()=>{const s=createState(NOW);s.worldEconomyEnabled=true;s.publicBudget=1e12;return s;};
test('economic growth never reopens either unique institution',()=>{
 const s=fresh();
 for(const project of ['transparency','inspectorates'])assert.equal(spendPublicBudget(s,project).ok,true);
 for(const hours of [0,8,14,20,100]){
  s.automaticSeconds=hours*3600;
  assert.deepEqual(getIntegrityInstitutionCaps(s),{transparency:1,inspectorates:1});
  for(const project of ['transparency','inspectorates']){
   assert.equal(publicProjectOffers(s)[project].maxLevel,1);
   assert.equal(publicProjectOffers(s)[project].locked,true);
   assert.equal(spendPublicBudget(s,project).reason,'locked');
  }
 }
});
test('existing saves retain one of each purchased institution without refunds',()=>{
 const s=fresh();s.transparencyHouses=9;s.citizensInspectorates=18;
 const restored=hydrateState(exportState(s,NOW),NOW);
 assert.equal(restored.transparencyHouses,1);assert.equal(restored.citizensInspectorates,1);
 assert.equal(restored.publicBudget,s.publicBudget);
 assert.equal(restored.recovered,false);
 for(const project of ['transparency','inspectorates'])assert.equal(spendPublicBudget(restored,project).reason,'locked');
});
