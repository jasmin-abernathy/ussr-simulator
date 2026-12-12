import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createState,getPublicCostScale,publicProjectOffers,spendPublicBudget,getBusinessEconomy,
 getCleanupCost,getStats,reduceInflation,exportState,hydrateState,setTaxPolicy} from '../web/runtime-anthem-v15/engine.js';
import {translate} from '../web/runtime-anthem-v15/i18n.js';
const NOW=1700000000000;
const state=(matches=16)=>Object.assign(createState(NOW),{
 worldEconomyEnabled:true,owned:{...createState(NOW).owned,matches},
 publicBudget:1e12,cash:1e12,communism:10000,corruption:10,crisesPending:1,
 crisesGenerated:3,publicNeedsPending:1,taxSteps:3000
});
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
test('all ten public tariffs track turnover at least proportionally above the small-economy floor',()=>{
 const small=state(16),medium=state(160),large=state(1600);
 assert.equal(getBusinessEconomy(small).grossPerSecond,10);
 assert.equal(getBusinessEconomy(medium).grossPerSecond,100);
 assert.equal(getBusinessEconomy(large).grossPerSecond,1000);
 assert.equal(getPublicCostScale(small),1);
 assert.equal(getPublicCostScale(medium),10);
 assert.equal(getPublicCostScale(large),100);
 const a=publicProjectOffers(small,NOW),b=publicProjectOffers(medium,NOW),c=publicProjectOffers(large,NOW);
 assert.equal(Object.keys(a).length,10);
 for(const id of Object.keys(a)){
  if(id==='needs'){
   assert.ok(b[id].cost>=10*a[id].cost);
   assert.ok(c[id].cost>=10*b[id].cost);
  }else{
   assert.ok(Math.abs(b[id].cost-10*a[id].cost)<10,id);
   assert.ok(Math.abs(c[id].cost-100*a[id].cost)<100,id);
  }
 }
 assert.equal(getCleanupCost(small),15);assert.equal(getCleanupCost(medium),150);assert.equal(getCleanupCost(large),1500);
 assert.equal(getPublicCostScale(state(1)),1);
});
test('changing tax policy or moving cash cannot make public works artificially cheaper',()=>{
 const s=state(1600),initial=publicProjectOffers(s,NOW);
 for(const policy of ['social','balanced','solidarity']){
  setTaxPolicy(s,policy);s.cash=policy==='balanced'?0:1e25;
  for(const [name,offer] of Object.entries(publicProjectOffers(s,NOW)))assert.equal(offer.cost,initial[name].cost,name);
 }
});
test('actual public debits, rejection, cleanup and restored saves use the displayed indexed prices',()=>{
 const s=state(160),cash=s.cash;
 for(const id of ['services','solidarity','transport','housing','crisis','audit','transparency','inspectorates','maintenance','needs']){
  const offer=publicProjectOffers(s,NOW)[id];
  const budget=s.publicBudget;
  s.publicBudget=offer.cost-1;
  assert.equal(spendPublicBudget(s,id,NOW).reason,'funds',id);
  s.publicBudget=budget;
  const result=spendPublicBudget(s,id,NOW);
  assert.ok(result.ok,id);assert.equal(result.spent,offer.cost);
  assert.equal(s.publicBudget,budget-offer.cost);assert.equal(s.cash,cash);
 }
 const cleanup=getCleanupCost(s);
 const budget=s.publicBudget;
 s.publicBudget=cleanup-1;
 assert.equal(getStats(s,NOW).canReduceInflation,false);
 assert.equal(reduceInflation(s,NOW).reason,'public-funds');
 s.publicBudget=budget;
 assert.equal(getStats(s,NOW).cleanupCost,cleanup);
 assert.equal(reduceInflation(s,NOW).spent,cleanup);
 assert.equal(s.publicBudget,budget-cleanup);
 const restored=hydrateState(exportState(s,NOW),NOW);
 assert.equal(restored.publicBudget,s.publicBudget);
 assert.equal(getPublicCostScale(restored),getPublicCostScale(s));
 for(const [id,offer] of Object.entries(publicProjectOffers(s,NOW)))assert.equal(publicProjectOffers(restored,NOW)[id].cost,offer.cost,id);
});
test('level progression, repeated audits and crisis workload remain meaningful after indexing',()=>{
 const s=state(1600);
 for(const id of ['services','solidarity','transport','housing']){
  const before=publicProjectOffers(s,NOW)[id].cost;
  assert.ok(spendPublicBudget(s,id,NOW).ok);
  assert.ok(publicProjectOffers(s,NOW)[id].cost>before,id);
 }
 const prior=publicProjectOffers(s,NOW).audit.cost;
 assert.ok(spendPublicBudget(s,'audit',NOW).ok);
 assert.ok(publicProjectOffers(s,NOW).audit.cost>prior);
 const cost=publicProjectOffers(s,NOW).crisis.cost;
 s.crisesPending=3;
 assert.ok(publicProjectOffers(s,NOW).crisis.cost>cost);
});
test('late-game tariffs are finite and scale independently of stored wealth',()=>{
 const s=state(10000);s.owned.cinema=10000;s.owned['virgin-lands']=10000;
 s.publicServicesLevel=15;s.internationalAidLevel=10;s.publicTransportLevel=17;s.publicHousingLevel=15;
 s.corruptionAudits=100000;s.corruption=1e6;
 const scale=getPublicCostScale(s);
 assert.ok(scale>1000);
 for(const [id,offer] of Object.entries(publicProjectOffers(s,NOW))){
  assert.ok(Number.isFinite(offer.cost)&&offer.cost>0,id);
  assert.ok(offer.cost>=scale,id);
 }
 const costs=publicProjectOffers(s,NOW);
 // Days of accumulated money alone cannot increase indexed tariffs.
 s.publicBudget=0;s.cash=0;s.totalEarned=0;
 for(const [id,offer] of Object.entries(publicProjectOffers(s,NOW)))assert.equal(offer.cost,costs[id].cost,id);
});
test('public scale and cleanup price are visible in FR and EN',()=>{
 const app=readFileSync(new URL('../web/runtime-anthem-v15/app.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
 assert.match(html,/id="public-cost-index"/);
 assert.match(app,/format\(stats.publicCostScale\)/);
 assert.match(app,/money\(stats.cleanupCost\)/);
 for(const label of ['Tarifs publics indexés sur le chiffre d’affaires : ×100 (base : 10 ₽/s).','Assainir · 1,500 ₽ de caisse publique','+3 communisme à l’achat · +0.13 communisme/min par établissement','⚠ Corruption : +2 à l’achat, puis +0.1/min par établissement.','Chewing-gum · +0.13 communisme/min · +0.1 corruption/min'])
  assert.notEqual(translate(label),label,label);
});
