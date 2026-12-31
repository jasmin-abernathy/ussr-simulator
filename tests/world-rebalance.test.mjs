import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createState,quoteActivityConversion,convertActivity,getCorruptionSources,exportState,hydrateState} from '../web/runtime-anthem-v15/engine.js';
import {createWorld,chooseCountry,getCampaignWaves,getCooperation,cooperate,hydrateWorld,ensureWaveCommunismAnchor,getPoliticalDifficulty,getConfidence,getBilateralOffer,buyBilateralAgreement,convertBilateralAgreement,convertUSImports,buyUSImports,USA_COUNTRY_ID,USA_COOPERATION_COST} from '../web/runtime-anthem-v15/world.js';
const start=()=>{const s=createState(1700000000000),w=createWorld();s.worldEconomyEnabled=true;s.communism=1e9;s.publicBudget=1e12;chooseCountry(w,'0');return {s,w};};
const base=c=>c.id===USA_COUNTRY_ID?USA_COOPERATION_COST:Math.round((1500+getPoliticalDifficulty(c).threshold*6.5)/50)*50;
test('next wave adds the highest actual paid price, including after reload and solidarity changes',()=>{
 const {s,w}=start(),waves=getCampaignWaves(w);
 for(const wave of waves.slice(0,3)){
  const countries=wave.filter(c=>c.id!==w.origin);
  // Finish each wave by purchasing its cheapest country last on purpose.
  countries.sort((a,b)=>base(b)-base(a));
  for(const country of countries){
   const offer=getCooperation(w,s,country.id);
   s.communism=Math.max(s.communism,offer.threshold);
   assert.equal(cooperate(w,s,country.id).ok,true);
   assert.equal(w.cooperationPrices[country.id],offer.cost);
  }
  const paid=Math.max(...countries.map(c=>w.cooperationPrices[c.id]));
  assert.ok(paid>w.cooperationPrices[w.partners.at(-1)]);
  const next=waves[waves.indexOf(wave)+1][0];
  const saved=hydrateWorld(JSON.parse(JSON.stringify(w)));
  assert.equal(getCooperation(saved,s,next.id).cost,paid+Math.ceil(2*(waves.indexOf(wave)+2)**2*base(next)*(1-Math.min(.40,s.internationalAidLevel*.05))));
  s.internationalAidLevel++;
  assert.equal(getCooperation(w,s,next.id).cost,paid+Math.ceil(2*(waves.indexOf(wave)+2)**2*base(next)*(1-s.internationalAidLevel*.05)));
  assert.ok(getCooperation(w,s,next.id).cost>paid);
 }
});
test('old saves reconstruct cumulative offsets without changing existing ownership',()=>{
 const {s,w}=start();const [first,second]=getCampaignWaves(w);
 w.partners=first.filter(c=>c.id!==w.origin).map(c=>c.id);
 delete w.cooperationPrices;
 const restored=hydrateWorld(w);
 assert.deepEqual(restored.partners,w.partners);
 assert.equal(getCooperation(restored,s,second[0].id).cost,2*Math.max(...first.filter(c=>c.id!==w.origin).map(base))+8*base(second[0]));
});
test('corruption caps confidence even with huge stored communism, and audit recovery restores it',()=>{
 const {s,w}=start();s.corruption=650;
 assert.ok(Math.abs(getConfidence(s)-1000/1650)<1e-10);
 const id=getCampaignWaves(w)[0][1].id;
 assert.equal(cooperate(w,s,id).reason,'corruption');
 s.corruption=100;assert.ok(getConfidence(s)>.85);
 assert.equal(cooperate(w,s,id).ok,true);
 s.communism=0;s.corruption=1;assert.equal(getConfidence(s),0);
 s.corruption=0;assert.equal(getConfidence(s),1);
});
test('every special corrupt investment can be converted and stops its active risk after reload',()=>{
 const {s,w}=start();
 for(const [id,field] of [['bureaucracy','bureaucracyOffices'],['propaganda','propagandaAgencies'],['mobilization','mobilizationHouses'],['institute','ideologyInstitutes']]){
  s[field]=1;const before=s.corruption=50;
  assert.ok(getCorruptionSources(s).length);
  assert.equal(quoteActivityConversion(s,id,'matches').ok,true);
  assert.equal(convertActivity(s,id,'matches').ok,true);
  assert.equal(s[field],0);assert.equal(s.corruption,before);
  assert.equal(getCorruptionSources(s).length,0);
  assert.equal(hydrateState(exportState(s,1700000000000),1700000000000)[field],0);
 }
 assert.equal(buyUSImports(w,s).ok,true);
 assert.equal(convertUSImports(w,s,'matches',convertActivity).ok,true);
 assert.equal(w.usImports,0);assert.equal(s.importsOwned,0);
 const id=getCampaignWaves(w)[0][1].id;
 assert.equal(buyBilateralAgreement(w,s,id).ok,true);
 assert.equal(convertBilateralAgreement(w,s,'999','matches',convertActivity).ok,false);
 assert.equal(convertBilateralAgreement(w,s,id,'matches',convertActivity).ok,true);
 assert.equal(s.bilateralAgreements,0);assert.deepEqual(w.bilateral,[]);
 assert.equal(getCorruptionSources(s).length,0);
});
test('ownership selector, common confidence and separated investment benefit/risk are wired into the live UI',()=>{
 const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../web/runtime-anthem-v15/app.js',import.meta.url),'utf8');
 assert.match(html,/id="world-ownership-filter"/);
 assert.match(app,/worldOwnershipFilter==='owned'/);
 assert.match(app,/worldOwnershipFilter!=='unowned'/);
 assert.match(app,/const worldTrust=getConfidence\(state\)/);
 assert.match(app,/const trust=getConfidence\(state\)/);
 assert.match(app,/stats\.replaceChildren\(\.\.\.cells,benefit,risk\)/);
 assert.match(app,/setText\(risk,offer\?politicalRiskText\(offer\)/);
 assert.match(app,/convertBilateralAgreement\(world,state,agreementSelect.value/);
});

test('existing wave with a huge surplus is locked once on migration and stays reachable',()=>{
 const {s,w}=start();const waves=getCampaignWaves(w);
 w.partners=waves.slice(0,3).flat().filter(c=>c.id!==w.origin).map(c=>c.id);
 const restored=hydrateWorld(w);
 assert.equal(ensureWaveCommunismAnchor(restored,s),true);
 const next=waves[3].map(c=>getCooperation(restored,s,c.id));
 assert.ok(next.every(o=>o.unlocked&&!o.available&&o.threshold>s.communism));
 const cheapest=next.sort((a,b)=>a.threshold-b.threshold)[0];
 s.communism=cheapest.threshold;
 const reloaded=hydrateWorld(JSON.parse(JSON.stringify(restored)));
 assert.equal(ensureWaveCommunismAnchor(reloaded,s),false);
 assert.equal(getCooperation(reloaded,s,cheapest.id).threshold,cheapest.threshold);
 assert.equal(cooperate(reloaded,s,cheapest.id).ok,true);
});
