import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,getCommunismPerMinute,getPlanCommunismReward,getBusinessEconomy,setTaxPolicy} from '../web/runtime-anthem-v15/engine.js';
import {createWorld,chooseCountry,getCampaignWaves,getWorldStage,getVisibleCountries,getCooperation,cooperate,hydrateWorld,ensureWaveCommunismAnchor,rankCountriesByCooperationCost} from '../web/runtime-anthem-v15/world.js';
const fresh=()=>{const s=createState(1700000000000),w=createWorld();chooseCountry(w,'0');s.worldEconomyEnabled=true;s.publicBudget=1e12;return {s,w};};
const available=(w,s)=>getVisibleCountries(w).map(c=>getCooperation(w,s,c.id)).filter(o=>!o.home&&!o.joined).sort((a,b)=>a.threshold-b.threshold);
test('first five partners keep the introductory prices and thresholds',()=>{
 const {w,s}=fresh();s.communism=1e6;
 for(let i=0;i<5;i++){
  const offer=available(w,s)[0];
  assert.equal(offer.available,true);
  assert.equal(cooperate(w,s,offer.id).ok,true);
  if(i<4)assert.equal(w.cooperationPace,null);
 }
 assert.equal(w.cooperationPace.partners,5);
 assert.equal(available(w,s)[0].available,false);
});
test('wave four migration fixes a fresh target and never confiscates existing progress',()=>{
 const {w,s}=fresh();w.partners=getCampaignWaves(w).slice(0,3).flat().filter(c=>c.id!==w.origin).map(c=>c.id);
 w.waveCommunismAnchors[4]=100000;s.communism=400000;s.owned.matches=10000;
 const owned=[...w.partners],balance=s.publicBudget;
 const old=hydrateWorld(JSON.parse(JSON.stringify(w)));
 assert.equal(getWorldStage(old),4);
 assert.equal(ensureWaveCommunismAnchor(old,s),true);
 assert.equal(old.cooperationPace.politicalFloor,Math.ceil(400000+Math.max(360*getCommunismPerMinute(s),8*getPlanCommunismReward(s))));
 assert.equal(old.cooperationPace.fundingFloor,Math.ceil(getBusinessEconomy(s).grossPerSecond*.45*14400));
 assert.deepEqual(old.partners,owned);assert.equal(s.communism,400000);assert.equal(s.publicBudget,balance);
 const offer=available(old,s)[0];
 assert.equal(cooperate(old,s,offer.id).reason,'locked');
 const restored=hydrateWorld(JSON.parse(JSON.stringify(old)));
 s.owned.matches=5000;setTaxPolicy(s,'solidarity');s.communism+=10000;
 assert.equal(ensureWaveCommunismAnchor(restored,s),false);
 assert.deepEqual(restored.cooperationPace,old.cooperationPace);
 assert.equal(getCooperation(restored,s,offer.id).threshold,offer.threshold);
 assert.equal(getCooperation(restored,s,offer.id).cost,offer.cost);
});
test('an arbitrarily large balance cannot buy the next country immediately; passive wave-four pace is at most four per day',()=>{
 const {w,s}=fresh();w.partners=getCampaignWaves(w).slice(0,3).flat().filter(c=>c.id!==w.origin).map(c=>c.id);
 s.communism=1e7;s.owned.matches=10000;
 ensureWaveCommunismAnchor(w,s);
 const rate=getCommunismPerMinute(s);
 let count=0,time=0;
 while(getWorldStage(w)===4){
  const first=available(w,s)[0];
  const elapsed=Math.ceil((first.threshold-s.communism)/rate);
  assert.ok(elapsed>=360);
  if(time+elapsed>1440)break;
  time+=elapsed;s.communism+=elapsed*rate;
  assert.equal(cooperate(w,s,first.id).ok,true);
  count++;
  assert.equal(available(w,s).some(o=>o.available),false);
 }
 assert.ok(count>0&&count<=4,`purchased ${count} partners in 24h`);
});
test('funding floor plus scaled base retains sorting, applies solidarity only to the base and records actual payment',()=>{
 const {w,s}=fresh();w.partners=getCampaignWaves(w).slice(0,3).flat().filter(c=>c.id!==w.origin).map(c=>c.id);
 s.communism=400000;s.owned.matches=10000;ensureWaveCommunismAnchor(w,s);
 const candidates=getVisibleCountries(w).filter(c=>!w.partners.includes(c.id)&&c.id!==w.origin);
 const ranked=rankCountriesByCooperationCost(w,s,candidates);
 const costs=ranked.map(c=>getCooperation(w,s,c.id).cost);
 assert.deepEqual(costs,[...costs].sort((a,b)=>a-b));
 const id=ranked[0].id,before=getCooperation(w,s,id);
 s.internationalAidLevel=8;
 const offer=getCooperation(w,s,id);
 assert.ok(offer.cost<before.cost);
 assert.ok(offer.cost>w.cooperationPace.fundingFloor);
 s.communism=offer.threshold;s.publicBudget=offer.cost;
 assert.equal(cooperate(w,s,id).ok,true);
 assert.equal(s.publicBudget,0);
 assert.equal(getCooperation(hydrateWorld(JSON.parse(JSON.stringify(w))),s,id).cost,offer.cost);
});
