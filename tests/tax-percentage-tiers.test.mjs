import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 createState,hydrateState,exportState,setTaxPolicy,setCustomTaxRate,getTaxRate,clickProduce,TAX_POLICIES,
 activityBusinessRate,getBusinessEconomy,getBusinessEconomyForPolicy,
} from '../web/runtime-anthem-v15/engine.js';
const NOW=1700000000000;
const fresh=()=>{const s=createState(NOW);s.worldEconomyEnabled=true;s.owned.matches=2;s.owned.beer=1;return s;};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);
test('taxation policies are actual percentages of each company turnover',()=>{
 assert.deepEqual(TAX_POLICIES,{social:30,balanced:60,solidarity:90});
 for(const [name,rate] of Object.entries(TAX_POLICIES)){
  const s=fresh();
  assert.equal(setTaxPolicy(s,name),true);
  for(const id of ['matches','beer','us-imports']){
   const business=activityBusinessRate(s,id);
   assert.equal(business.taxRate,rate);
   close(business.taxesPerSecond,business.grossPerSecond*rate/100);
   close(business.treasuryPerSecond,business.grossPerSecond*(1-rate/100));
  }
 }
});
test('tax policy moves public collections and commercial revenue in opposing directions',()=>{
 const s=fresh();
 const light=getBusinessEconomyForPolicy(s,'social');
 const medium=getBusinessEconomyForPolicy(s,'balanced');
 const strong=getBusinessEconomyForPolicy(s,'solidarity');
 assert.ok(light.taxesCollectedPerSecond<medium.taxesCollectedPerSecond);
 assert.ok(medium.taxesCollectedPerSecond<strong.taxesCollectedPerSecond);
 assert.ok(light.businessIncomePerSecond>medium.businessIncomePerSecond);
 assert.ok(medium.businessIncomePerSecond>strong.businessIncomePerSecond);
 assert.equal(getBusinessEconomy(s).taxPolicy,'social');
 assert.equal(setTaxPolicy(s,'not-a-policy'),false);
});
test('existing saves retain the chosen named tax policy',()=>{
 const s=fresh();setTaxPolicy(s,'solidarity');
 const restored=hydrateState(exportState(s,NOW),NOW);
 assert.equal(restored.taxPolicy,'solidarity');
 assert.equal(activityBusinessRate(restored,'matches').taxRate,90);
});
test('the three UI cards show % prominently and rouble estimates only as secondary info',()=>{
 const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../web/runtime-anthem-v15/app.js',import.meta.url),'utf8');
 for(const [name,rate] of Object.entries(TAX_POLICIES)){
  assert.match(html,new RegExp('data-policy-preview="'+name+'">'+rate+' %'));
  assert.match(html,new RegExp('data-policy-estimate="'+name+'"'));
 }
 assert.match(app,/TAX_POLICIES\[button.dataset.taxPolicy\]/);
});

test('custom whole-number tax rates are persisted, with full range and named shortcuts',()=>{
 for(const rate of [0,1,37,83,100]){
  const s=fresh();
  assert.equal(setCustomTaxRate(s,rate),true);
  assert.equal(getTaxRate(s),rate);
  assert.equal(getBusinessEconomy(s).taxRate,rate);
  const restored=hydrateState(exportState(s,NOW),NOW);
  assert.equal(restored.taxPolicy,'custom');
  close(activityBusinessRate(restored,'matches').taxRate,rate);
  assert.equal(setTaxPolicy(restored,'balanced'),true);
  assert.equal(getTaxRate(restored),60);
 }
 const s=fresh();
 for(const rate of [-1,101,2.5,NaN,Infinity,'37',null])assert.equal(setCustomTaxRate(s,rate),false);
 assert.equal(getTaxRate(s),30);
});
test('custom rate applies to every Stakhanovism click, including zero and all tax',()=>{
 for(const rate of [0,37,100]){
  const s=createState(NOW);s.worldEconomyEnabled=true;setCustomTaxRate(s,rate);
  const result=clickProduce(s,{anthemPlaying:true});
  close(s.publicBudget,result.gross*rate/100);
  close(s.cash,result.gross*(1-rate/100));
 }
});
test('custom rate control takes a whole number and keeps the three presets',()=>{
 const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../web/runtime-anthem-v15/app.js',import.meta.url),'utf8');
 assert.match(html,/id="custom-tax-rate"[^>]+min="0" max="100" step="1"/);
 assert.match(app,/setCustomTaxRate\(state,rate\)/);
});

test('old named selections retain their actual rate as a custom rate',()=>{
 for(const [name,rate] of [['balanced',50],['solidarity',70]]){
  const s=fresh();setTaxPolicy(s,name);
  const old=exportState(s,NOW);delete old.taxPresetVersion;
  const restored=hydrateState(old,NOW);
  assert.equal(restored.taxPolicy,'custom');
  assert.equal(getTaxRate(restored),rate);
  assert.equal(getTaxRate(hydrateState(exportState(restored,NOW),NOW)),rate);
 }
});
