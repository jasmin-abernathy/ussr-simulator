import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createState,buyActivity,getCommunismPerMinute,exportState,hydrateState,MIXED_ACTIVITY_POLITICS,getActivityPoliticalOffer} from '../web/runtime-anthem-v15/engine.js';
const NOW=1700000000000;
const start=()=>{const s=createState(NOW);s.worldEconomyEnabled=true;s.communism=500;s.publicBudget=1000000000;return s;};
test('black market provides positive communism, but also explicit corruption',()=>{
 const s=start();const before=s.communism;
 assert.equal(buyActivity(s,'black-market').ok,true);
 assert.equal(s.communism,before+5);
 assert.equal(s.owned['black-market'],1);
 assert.equal(s.corruption,2);
 assert.equal(getCommunismPerMinute(s),.18);
 assert.equal(hydrateState(exportState(s,NOW),NOW).communism,before+5);
});
test('every mixed business has larger positive support than corruption on purchase and per minute',()=>{
 for(const id of Object.keys(MIXED_ACTIVITY_POLITICS)){
  const s=start(),before=s.communism;
  const offer=getActivityPoliticalOffer(s,id);
  assert.ok(offer.communismOnPurchase>offer.corruptionOnPurchase);
  assert.ok(offer.communismPerMinute>offer.corruptionPerMinute);
  assert.equal(buyActivity(s,id).ok,true,id);
  assert.equal(s.communism,before+offer.communismOnPurchase,id);
  assert.equal(getCommunismPerMinute(s),offer.communismPerMinute,id);
 }
});
test('ordinary cooperative enterprises still award purchase and passive communism',()=>{
 const s=start();const before=s.communism;
 assert.equal(buyActivity(s,'matches').ok,true);
 assert.equal(s.communism,before+1);
 assert.equal(getCommunismPerMinute(s),.01);
});
test('mixed cards display both benefits and costs, warning spans both columns and idle conversion is hidden',()=>{
 const app=readFileSync(new URL('../web/runtime-anthem-v15/app.js',import.meta.url),'utf8');
 const css=readFileSync(new URL('../web/runtime-anthem-v15/styles.css',import.meta.url),'utf8');
 assert.match(app,/politicalBenefitText\(political\)/);
 assert.match(app,/politicalRiskText\(political\)/);
 assert.match(app,/refs.conversionBox.hidden=!convertible\|\|item.owned===0/);
 assert.match(css,/\.activity-card \.activity-effects \.activity-corruption/);
 assert.match(css,/grid-column:1\/-1/);
});
