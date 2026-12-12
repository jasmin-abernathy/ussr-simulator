import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createState,hydrateState,exportState,advance,publicProjectOffers,spendPublicBudget,
 corruptionPerMinute,corruptionGrossPerMinute,getCorruptionBreakdown} from '../web/runtime-anthem-v15/engine.js';
const NOW=1700000000000;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);
const world=()=>{const s=createState(NOW);s.worldEconomyEnabled=true;s.publicBudget=1e9;s.owned.matches=12;return s;};
test('unique civic institutions cost the original first purchase price and give no passive protection',()=>{
 const s=world(); s.corruption=2;
 const budget=s.publicBudget;
 for(const [project,cost] of [['transparency',480],['inspectorates',700]]){
  assert.equal(publicProjectOffers(s)[project].cost,cost);
  assert.equal(spendPublicBudget(s,project).ok,true);
  assert.equal(spendPublicBudget(s,project).reason,'locked');
 }
 assert.equal(s.publicBudget,budget-1180);
 assert.equal(s.transparencyHouses,1);
 assert.equal(s.citizensInspectorates,1);
 const b=getCorruptionBreakdown(s);
 close(b.prevention,0); close(b.inspectorateReduction,0);
 close(b.net,.72);
 advance(s,NOW+60000);
 close(s.corruption,2+.72);
 const restored=hydrateState(exportState(s,NOW+60000),NOW+120000);
 close(restored.corruption,2+2*.72);
 assert.equal(restored.transparencyHouses,1);
 assert.equal(restored.citizensInspectorates,1);
});
test('unavailable funds reject without changing civic institutions',()=>{
 const s=world();s.publicBudget=0;
 for(const project of ['transparency','inspectorates'])
  assert.equal(spendPublicBudget(s,project).reason,'funds');
 assert.equal(s.transparencyHouses,0);assert.equal(s.citizensInspectorates,0);
});
test('older save files have zero institutions by default',()=>{
 const raw=exportState(world(),NOW);
 delete raw.transparencyHouses;delete raw.citizensInspectorates;
 const restored=hydrateState(raw,NOW);
 assert.equal(restored.transparencyHouses,0);assert.equal(restored.citizensInspectorates,0);
 close(corruptionPerMinute(restored),corruptionGrossPerMinute(restored));
});
test('public budget cards and integrity status are wired through the live UI',()=>{
 const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../web/runtime-anthem-v15/app.js',import.meta.url),'utf8');
 assert.match(html,/id="public-project-transparency"/);
 assert.match(html,/id="public-project-inspectorates"/);
 assert.match(html,/id="public-integrity-status"/);
 assert.match(html,/Aucun effet passif sur la corruption/);
 assert.match(app,/Requis pour certains événements diplomatiques/);
 assert.match(app,/stats.corruptionBreakdown/);
 assert.match(app,/for\(const project of \['services','solidarity','crisis','transport','housing','audit','maintenance','needs','transparency','inspectorates'\]\)/);
});
