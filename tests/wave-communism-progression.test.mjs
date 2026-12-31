import test from 'node:test';
import assert from 'node:assert/strict';
import * as live from '../web/runtime-anthem-v15/world.js';
import * as legacy from '../web/world.js';
import {createState} from '../web/runtime-anthem-v15/engine.js';

const rich=()=>Object.assign(createState(1700000000000),{communism:1e9,cash:1e12});
for(const [name,api] of [['live',live],['legacy',legacy]]){
 test(`${name}: all origins have cumulative, strictly separated wave thresholds`,()=>{
  for(const origin of api.START_COUNTRIES){
   const w=api.createWorld(),s=rich();api.chooseCountry(w,origin.id);
   let previousPeak=0;
   let previousCostPeak=0;
   for(const [i,wave] of api.getCampaignWaves(w).entries()){
    const others=wave.filter(c=>c.id!==origin.id);
    const offers=others.map(c=>api.getCooperation(w,s,c.id));
    for(const offer of offers){
     const base=api.getPoliticalDifficulty(offer).threshold;
     assert.equal(offer.threshold,previousPeak+(name==='live'?2*(i+1):1)*base,offer.name);
     if(offer.id!==api.USA_COUNTRY_ID)assert.equal(offer.cost,(name==='live'?previousCostPeak:0)+(name==='live'?2*(i+1)**2:1)*Math.round((1500+base*6.5)/50)*50,offer.name);
     assert.ok(offer.threshold>previousPeak,offer.name);
    }
    previousPeak=Math.max(...offers.map(o=>o.threshold));
    previousCostPeak=Math.max(...offers.map(o=>o.cost));
   }
   assert.equal(api.getCooperation(w,s,api.USA_COUNTRY_ID).threshold,previousPeak);
  }
 });
 test(`${name}: finishing the hardest previous country does not unlock the next wave at the old communism level`,()=>{
  const w=api.createWorld(),s=rich();api.chooseCountry(w,'0');
  const waves=api.getCampaignWaves(w);
  for(let i=0;i<waves.length-1;i++){
   const current=waves[i].filter(c=>c.id!==w.origin);
   const sorted=current.map(c=>api.getCooperation(w,s,c.id)).sort((a,b)=>a.threshold-b.threshold);
   const last=sorted.pop();
   w.partners.push(...sorted.map(c=>c.id));
   s.communism=last.threshold;
   if(name==='live'){
    api.ensureWaveCommunismAnchor(w,s);
    s.communism=api.getCooperation(w,s,last.id).threshold;
   }
   assert.equal(api.cooperate(w,s,last.id).ok,true);
   const nextOffers=waves[i+1].filter(c=>c.id!==api.USA_COUNTRY_ID).map(c=>api.getCooperation(w,s,c.id));
   assert.ok(nextOffers.every(o=>o.unlocked&&!o.available));
   const cheapest=nextOffers.sort((a,b)=>a.threshold-b.threshold)[0];
   assert.equal(api.cooperate(w,s,cheapest.id).reason,'locked');
   s.communism=cheapest.threshold;
   assert.equal(api.getCooperation(w,s,cheapest.id).available,true);
  }
 });
 test(`${name}: thresholds survive reload and cannot be reduced by completing the easiest country last`,()=>{
  const w=api.createWorld(),s=rich();api.chooseCountry(w,'0');
  const [first,next]=api.getCampaignWaves(w);
  const sorted=first.filter(c=>c.id!==w.origin).map(c=>api.getCooperation(w,s,c.id)).sort((a,b)=>b.threshold-a.threshold);
  assert.ok(sorted[0].threshold>sorted.at(-1).threshold);
  const expected=api.getCooperation(w,s,next[0].id).threshold;
  const last=sorted.pop();
  w.partners.push(...sorted.map(c=>c.id));
  if(name==='live'){
   api.ensureWaveCommunismAnchor(w,s);
   s.communism=api.getCooperation(w,s,last.id).threshold;
  }
  assert.equal(api.cooperate(w,s,last.id).ok,true);
  const restored=api.hydrateWorld(JSON.parse(JSON.stringify(w)));
  assert.deepEqual(restored.partners,w.partners);
  assert.equal(api.getCooperation(restored,s,next[0].id).threshold,name==='live'?Math.max(sorted[0].threshold,restored.cooperationPace.politicalFloor)+4*api.getPoliticalDifficulty(next[0]).threshold:expected);
  assert.ok(api.getCooperation(restored,s,next[0].id).threshold>sorted[0].threshold);
 });
}
