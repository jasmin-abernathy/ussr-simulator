import test from 'node:test';
import assert from 'node:assert/strict';
import {
 createState,buyActivity,applyCommunismPenalty,getActivityPoliticalOffer,
 buyPropagandaAgency,exportState,hydrateState,getCommunismPerMinute,advance,
} from '../web/runtime-anthem-v15/engine.js';
import {
 createWorld,chooseCountry,buyBureaucracy,buyBilateralAgreement,buyUSImports,
 getBureaucracyOffer,getBilateralOffer,getUSImportOffer
} from '../web/runtime-anthem-v15/world.js';
const NOW=1700000000000;
const fresh=()=>{const s=createState(NOW);s.worldEconomyEnabled=true;s.publicBudget=1e12;s.communism=5000;return s;};
const origin=()=>{const w=createWorld();assert.equal(chooseCountry(w,'0').ok,true);return w;};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);
test('dubious and ordinary shops award their quoted positive communism on purchase',()=>{
 const s=fresh();
 for(const id of ['gum','trading','black-market','posters','matches']){
  const before=s.communism;
  const offer=getActivityPoliticalOffer(s,id);
  assert.ok(buyActivity(s,id).ok,id);
  close(s.communism,before+offer.communismOnPurchase);
  assert.ok(offer.communismOnPurchase>offer.corruptionOnPurchase);
 }
});
test('political compromises award positive support immediately and passively, never on rejected purchase',()=>{
 const s=fresh(),w=origin();
 const before=s.communism;
 assert.equal(getUSImportOffer(w,s).communismOnPurchase,6);
 assert.equal(buyUSImports(w,s).communismGained,6);
 assert.equal(s.communism,before+6);
 assert.equal(getBureaucracyOffer(s).communismOnPurchase,3);
 assert.equal(buyBureaucracy(s).communismGained,3);
 assert.equal(getBilateralOffer(w,s,'1').communismOnPurchase,5);
 assert.equal(buyBilateralAgreement(w,s,'1').communismGained,5);
 const already=s.communism;
 assert.equal(buyBilateralAgreement(w,s,'1').ok,false);
 assert.equal(s.communism,already);
 assert.equal(buyPropagandaAgency(s).communismGained,4);
 assert.equal(s.communism,before+18);
 close(getCommunismPerMinute(s),.24+.14+.16+.18);
 advance(s,NOW+60000);close(s.communism,before+18+.72);
});
test('communism loss is capped at available balance and never goes negative',()=>{
 const s=fresh();s.communism=2;
 assert.equal(applyCommunismPenalty(s,6),2);
 assert.equal(s.communism,0);
 assert.equal(applyCommunismPenalty(s,6),0);
 assert.equal(s.communism,0);
});
test('political gains apply only to new actions, and saved amounts are preserved',()=>{
 const s=fresh();
 assert.ok(buyActivity(s,'gum').ok);
 const previous=s.communism;
 const restored=hydrateState(exportState(s,NOW),NOW);
 assert.equal(restored.communism,previous);
 assert.equal(restored.owned.gum,s.owned.gum);
 close(getCommunismPerMinute(restored),.13);
});
