import test from 'node:test';
import assert from 'node:assert/strict';
import {createState,buyActivity,clickProduce,getActivity,quotePurchase,getBusinessEconomy,setTaxPolicy,advance,exportState,hydrateState,corruptionReserveLossRate,corruptionTaxLeakage,MAX_CORRUPTION_REVENUE_LOSS,setCustomTaxRate} from '../web/runtime-anthem-v15/engine.js';
import {createWorld,chooseCountry,getCitizenCount,cooperate,getCooperation,CITIZENS_PER_COUNTRY} from '../web/runtime-anthem-v15/world.js';
const now=1700000000000;
const fresh=()=>Object.assign(createState(now),{worldEconomyEnabled:true,communism:10000});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
test('citizen income is not spendable; the state alone buys enterprises and conversions',()=>{
 const s=fresh();s.cash=1e9;
 assert.equal(getActivity(s,'matches').canBuy,false);
 assert.equal(quotePurchase(s,'matches','max').ok,false);
 assert.equal(buyActivity(s,'matches').ok,false);
 s.publicBudget=getActivity(s,'matches').cost;
 assert.equal(buyActivity(s,'matches').ok,true);close(s.publicBudget,0);
 assert.equal(s.cash,1e9);assert.ok(s.publicSpent>0);
});
test('click taxes fill the public purse before the first business and higher rates accelerate purchases',()=>{
 for(const [policy,rate] of [['social',.3],['balanced',.6],['solidarity',.9]]){
  const s=fresh();setTaxPolicy(s,policy);
  const c=clickProduce(s,{anthemPlaying:true});
  close(c.gross,10);close(s.publicBudget,10*rate);close(s.cash,10*(1-rate));
  close(s.publicTaxesCollected,10*rate);close(s.totalEarned,10);
 }
});
test('ownership, prior state reserve and formerly spendable cash survive a one-time migration',()=>{
 const s=fresh();s.cash=500;s.publicBudget=200;s.owned.matches=2;s.taxPolicy='balanced';
 const old=exportState(s,now);delete old.publicFundingVersion;
 const migrated=hydrateState(old,now);
 assert.equal(migrated.owned.matches,2);assert.equal(migrated.taxPolicy,'social');
 assert.equal(migrated.publicBudget,700);assert.equal(migrated.cash,0);
 migrated.cash=25;
 const reloaded=hydrateState(exportState(migrated,now),now);
 assert.equal(reloaded.publicBudget,700);assert.equal(reloaded.cash,25);
});
test('corruption cannot consume public reserves when there is no state revenue, or citizens’ past income',()=>{
 const clean=fresh(),corrupt=fresh();clean.publicBudget=corrupt.publicBudget=10000;
 corrupt.corruption=100;corrupt.cash=500;
 assert.equal(corruptionTaxLeakage(clean),0);
 assert.ok(corruptionReserveLossRate(corrupt)>0&&corruptionReserveLossRate(corrupt)<.0015);
 advance(clean,now+60000);advance(corrupt,now+60000);
 close(clean.publicBudget,10000);close(corrupt.publicBudget,10000);
 assert.equal(corrupt.cash,500);
 close(hydrateState(exportState(corrupt,now+60000),now+60000).corruptionLoss,0);
});
test('actual boosted turnover splits between nominal tax and citizen income, with tax leakage separate',()=>{
 const s=fresh();s.owned.matches=50;s.publicTransportLevel=12;s.bilateralAgreements=5;
 s.publicServicesLevel=16;setTaxPolicy(s,'solidarity');
 const economy=getBusinessEconomy(s);close(economy.grossPerSecond,economy.taxesPerSecond+economy.businessIncomePerSecond);
 close(economy.taxesPerSecond,economy.grossPerSecond*.9);
 assert.ok(economy.taxesCollectedPerSecond<=economy.taxesPerSecond);
});
test('the simulated citizen count grows once per cooperating country',()=>{
 const s=fresh(),w=createWorld();assert.equal(getCitizenCount(w),0);
 chooseCountry(w,'0');assert.equal(getCitizenCount(w),CITIZENS_PER_COUNTRY);
 s.publicBudget=getCooperation(w,s,'1').cost;
 assert.equal(cooperate(w,s,'1').ok,true);assert.equal(getCitizenCount(w),2*CITIZENS_PER_COUNTRY);
 assert.equal(cooperate(w,s,'1').ok,false);assert.equal(getCitizenCount(w),2*CITIZENS_PER_COUNTRY);
});

test('tax leakage and reserve leakage together never exceed 15% of state revenue before corruption',()=>{
 for(const level of [0,1,100,1000,1e6]){
  for(const policy of ['social','balanced','solidarity']){
   const s=fresh();s.owned.matches=20;s.publicBudget=1e9;s.corruption=level;setTaxPolicy(s,policy);
   s.crisesPending=2;s.publicNeedsPending=1;
   const f=getBusinessEconomy(s);
   assert.ok(f.corruptionLossPerSecond<=f.revenueBeforeCorruptionPerSecond*MAX_CORRUPTION_REVENUE_LOSS+1e-8);
   assert.ok(f.taxesCollectedPerSecond-f.corruptionReserveLossPerSecond>=f.revenueBeforeCorruptionPerSecond*.85-1e-8);
   const result=advance(s,now+1000);
   close(result.corruptionLoss,f.corruptionLossPerSecond);
   assert.ok(result.corruptionLoss<=f.revenueBeforeCorruptionPerSecond*.15+1e-8);
  }
 }
});
test('with zero tax, even a large reserve cannot erode due to corruption',()=>{
 const s=fresh();s.owned.matches=10;s.publicBudget=1e9;s.corruption=1e6;setCustomTaxRate(s,0);
 const f=getBusinessEconomy(s);close(f.corruptionLossPerSecond,0);
 close(advance(s,now+60000).corruptionLoss,0);
});
test('Stakhanovism uses the same 15% cap and preserves citizens’ share',()=>{
 for(const rate of [0,30,70,100]){
  const s=fresh();s.corruption=1e6;setCustomTaxRate(s,rate);
  const c=clickProduce(s,{anthemPlaying:true}),tax=c.gross*rate/100;
  assert.ok(c.taxCollected>=tax*.85-1e-8);
  close(s.corruptionLoss,tax-c.taxCollected);
  close(s.cash,c.gross-tax);
 }
});
