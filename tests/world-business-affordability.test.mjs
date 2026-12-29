import test from 'node:test';
import assert from 'node:assert/strict';
import {ACTIVITIES,RULES} from '../web/runtime-anthem-v15/game-data.js';
import {createState,getActivity,activityBusinessRate,getBusinessEconomy,quotePurchase,buyActivity,clickProduce,advance,setTaxPolicy,quoteActivityConversion,BUSINESS_REBALANCE,WORLD_ACTIVITY_TARGET_SECONDS,MAX_INFRASTRUCTURE_PRESSURE,MAX_CORRUPTION_REVENUE_LOSS} from '../web/runtime-anthem-v15/engine.js';
const fresh=()=>Object.assign(createState(1700000000000),{worldEconomyEnabled:true,communism:10000});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8, a+' vs '+b);
test('the first enterprise can be purchased with at most 34 clicks at 30% rather than 67',()=>{
 const s=fresh();
 assert.equal(getActivity(s,'matches').cost,100);
 for(let i=0;i<34;i++)clickProduce(s,{anthemPlaying:true});
 assert.equal(buyActivity(s,'matches').ok,true);
 assert.equal(s.owned.matches,1);
 assert.equal(BUSINESS_REBALANCE,.5);
 close(getBusinessEconomy(s).grossPerSecond,1.25);
});
test('large first purchases are capped against earlier-tier revenue at 90%, without tax-dependent prices',()=>{
 const s=fresh();
 for(let i=1;i<ACTIVITIES.length;i++){
  const item=ACTIVITIES[i];
  const prior=ACTIVITIES.slice(0,i).map(a=>activityBusinessRate(s,a.id).grossPerSecond);
  const gross=Math.max(...prior);
  setTaxPolicy(s,'solidarity');const cost=getActivity(s,item.id).cost;
  assert.ok(cost<=gross*(.9*(1-MAX_CORRUPTION_REVENUE_LOSS)-MAX_INFRASTRUCTURE_PRESSURE)*WORLD_ACTIVITY_TARGET_SECONDS+1e-8,item.id);
  assert.ok(cost<=item.initialPrice*.5,item.id);
  setTaxPolicy(s,'social');
  assert.equal(getActivity(s,item.id).cost,cost);
 }
 const cinema=getActivity(s,'cinema').cost;
 const precursor=activityBusinessRate(s,'virgin-lands').grossPerSecond;
 assert.ok(cinema/(precursor*(.9-MAX_INFRASTRUCTURE_PRESSURE))<=WORLD_ACTIVITY_TARGET_SECONDS);
});
test('price growth, radio discounts, batch purchases and conversions use the same fixed catalog',()=>{
 const s=fresh();s.publicBudget=1e9;
 const first=getActivity(s,'matches').cost;
 const batch=quotePurchase(s,'matches',2);
 close(batch.cost,first*(1+RULES.priceGrowth));
 assert.equal(buyActivity(s,'matches',2).ok,true);
 close(getActivity(s,'matches').cost,first*RULES.priceGrowth**2);
 const conversion=quoteActivityConversion(s,'matches','beer');
 close(conversion.tradeInValue,Math.round(first*RULES.priceGrowth*.4*100)/100);
 s.owned.radio=1;
 close(getActivity(s,'matches').cost,first*RULES.priceGrowth**2/3);
 const old=createState(1700000000000);
 assert.equal(getActivity(old,'matches').cost,200);
});

test('with ongoing infrastructure bills and unresolved crises, a large purchase is attainable at 90% without using citizen money',()=>{
 const now=1700000000000;
 const high=fresh();high.owned['virgin-lands']=1;setTaxPolicy(high,'solidarity');
 const low=structuredClone(high);setTaxPolicy(low,'social');
 for(let i=1;i<=120;i++){
  advance(high,now+i*60000);advance(low,now+i*60000);
 }
 assert.ok(high.crisesPending>0);
 assert.ok(high.infrastructureCosts>0);
 assert.equal(getActivity(high,'cinema').canBuy,true);
 assert.equal(getActivity(low,'cinema').canBuy,false);
 const citizens=high.cash;
 assert.equal(buyActivity(high,'cinema').ok,true);
 assert.equal(high.cash,citizens);
});
