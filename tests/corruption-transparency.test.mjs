import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ACTIVITIES} from '../web/runtime-anthem-v15/game-data.js';
import {
 createState,buyActivity,convertActivity,advance,exportState,hydrateState,clickProduce,
 getActivityCorruptionRate,getActivityPoliticalOffer,getCommunismPerMinute,getCorruptionBreakdown,getCorruptionSources,corruptionPerMinute,
 getIdeologyInstitutionOffer,buyIdeologyInstitution,buyPropagandaAgency,getPropagandaOffer,
 publicProjectOffers,spendPublicBudget,advanceDiplomacy,getDiplomaticCrisis,resolveDiplomaticCrisis,
 setTaxPolicy,startPlan,claimPlan
} from '../web/runtime-anthem-v15/engine.js';
import {
 createWorld,chooseCountry,getVisibleCountries,getUSImportOffer,buyUSImports,getBureaucracyOffer,buyBureaucracy,
 getBilateralOffer,buyBilateralAgreement,cooperate,COUNTRIES,USA_COUNTRY_ID,rewardAnthem,ensureWaveCommunismAnchor,getCooperation
} from '../web/runtime-anthem-v15/world.js';
import {translate} from '../web/runtime-anthem-v15/i18n.js';
const NOW=1700000000000;
const ready=()=>Object.assign(createState(NOW),{worldEconomyEnabled:true,cash:1e20,communism:1e7,publicBudget:1e12});
const close=(actual,expected,message='')=>assert.ok(Math.abs(actual-expected)<1e-8,`${message}: ${actual} != ${expected}`);
// Independent explicit allowlist: any additional purchase or rate fails this test.
const risks={gum:[2,.1],trading:[.5,.025],'black-market':[2,.1],posters:[2,.1]};
function checkSources(s,gross){
 const b=getCorruptionBreakdown(s);
 close(b.gross,gross);
 close(b.sources.reduce((sum,r)=>sum+r.rate,0),gross);
 close(b.net,gross*(1-b.totalPrevention));
 assert.deepEqual(b.sources,getCorruptionSources(s));
 for(const source of b.sources){
  assert.ok(source.name); assert.ok(source.rate>0);
  close(source.rate,source.count*source.perMinute);
 }
}
test('all 22 activities, multi-purchases, clicks with/without anthem, idle and offline use only explicit risks',()=>{
 assert.equal(ACTIVITIES.length,22);
 for(const {id} of ACTIVITIES){
  const s=ready();
  const [immediate,minute]=risks[id]??[0,0];
  close(getActivityCorruptionRate(id),minute,id);
  const previous=s.communism,political=getActivityPoliticalOffer(s,id);
  assert.equal(buyActivity(s,id,3).bought,3,id);
  close(s.communism,previous+3*political.communismOnPurchase,id);
  close(getCommunismPerMinute(s),3*political.communismPerMinute,id);
  if(minute>0){assert.ok(political.communismPerMinute>minute,id);assert.ok(political.communismOnPurchase>immediate,id);}
  close(s.corruption,3*immediate,id);
  checkSources(s,3*minute);
  for(const anthemPlaying of [true,false]){
   for(let i=0;i<25;i++)clickProduce(s,{anthemPlaying});
   close(s.corruption,3*immediate,id);
  }
  advance(s,NOW+60000);close(s.corruption,3*(immediate+minute),id);
  const restored=hydrateState(exportState(s,NOW+60000),NOW+120000);
  close(restored.corruption,3*(immediate+2*minute),id);
  checkSources(restored,3*minute);
 }
});
test('all 462 distinct activity conversions expose only the target recurring risk, no hidden one-time penalty',()=>{
 let count=0;
 for(const source of ACTIVITIES)for(const target of ACTIVITIES){
  if(source.id===target.id)continue;
  const s=ready();
  assert.equal(buyActivity(s,source.id).ok,true);
  const before=s.corruption,priorCommunism=s.communism;
  assert.equal(convertActivity(s,source.id,target.id).ok,true,`${source.id}->${target.id}`);
  close(s.corruption,before);
  close(s.communism,priorCommunism);
  const targetRate=getActivityPoliticalOffer(s,target.id).communismPerMinute;
  close(getCommunismPerMinute(s),targetRate);
  const rate=risks[target.id]?.[1]??0;
  checkSources(s,rate);
  advance(s,NOW+60000);
  close(s.corruption,before+rate);
  close(s.communism,priorCommunism+targetRate);
  count++;
 }
 assert.equal(count,462);
});
test('each special investment matches its displayed purchase and recurring risks exactly',()=>{
 const fixtures=[
  ['imports',5,.15,(s,w)=>getUSImportOffer(w,s),(s,w)=>buyUSImports(w,s)],
  ['bureaucracy',2,.09,s=>getBureaucracyOffer(s),s=>buyBureaucracy(s)],
  ['bilateral',4,.1,(s,w)=>getBilateralOffer(w,s,getVisibleCountries(w).find(c=>c.id!==w.origin&&c.id!==USA_COUNTRY_ID).id),(s,w)=>buyBilateralAgreement(w,s,getVisibleCountries(w).find(c=>c.id!==w.origin&&c.id!==USA_COUNTRY_ID).id)],
  ['mobilization',1,.18,s=>getIdeologyInstitutionOffer(s,'mobilization'),s=>buyIdeologyInstitution(s,'mobilization')],
  ['institute',3,.42,s=>getIdeologyInstitutionOffer(s,'institute'),s=>buyIdeologyInstitution(s,'institute')],
  ['propaganda',3,.12,s=>getPropagandaOffer(s),s=>buyPropagandaAgency(s)],
 ];
 for(const [id,immediate,rate,quote,buy] of fixtures){
  const s=ready(),w=createWorld();chooseCountry(w,'0');
  const offer=quote(s,w);
  close(offer.corruptionOnPurchase,immediate,id);
  close(offer.corruptionPerMinute,rate,id);
  const before=s.communism;
  assert.ok(offer.communismOnPurchase>immediate,id);
  assert.ok(offer.communismPerMinute>rate,id);
  assert.ok(buy(s,w).ok,id);
  close(s.communism,before+offer.communismOnPurchase,id);
  close(getCommunismPerMinute(s),offer.communismPerMinute,id);
  close(s.corruption,immediate,id);checkSources(s,rate);
  assert.equal(getCorruptionSources(s)[0].id,id);
  advance(s,NOW+60000);close(s.corruption,immediate+rate,id);
  close(s.communism,before+offer.communismOnPurchase+offer.communismPerMinute,id);
  checkSources(hydrateState(exportState(s,NOW+60000),NOW+60000),rate);
 }
});
test('international cooperation removes corruption from the former capitalist partner',()=>{
 const s=ready(),w=createWorld();chooseCountry(w,'0');
 const first=getVisibleCountries(w).find(c=>c.id!==w.origin&&c.id!==USA_COUNTRY_ID).id;
 assert.ok(buyBilateralAgreement(w,s,first).ok);checkSources(s,.1);
 assert.ok(cooperate(w,s,first).ok);checkSources(s,0);
 assert.ok(buyUSImports(w,s).ok);checkSources(s,.15);
 w.partners=COUNTRIES.filter(c=>c.id!==w.origin&&c.id!==USA_COUNTRY_ID).map(c=>c.id);
 assert.equal(ensureWaveCommunismAnchor(w,s),true);
 assert.equal(cooperate(w,s,USA_COUNTRY_ID).reason,'locked');
 s.communism=getCooperation(w,s,USA_COUNTRY_ID).threshold;
 assert.ok(cooperate(w,s,USA_COUNTRY_ID).ok);checkSources(s,0);
 assert.equal(getUSImportOffer(w,s).corruptionOnPurchase,0);
 assert.ok(buyUSImports(w,s).ok);checkSources(s,0);
 close(s.corruption,9);
});
test('ordinary public spending, taxes, anthem and plans do not generate corruption',()=>{
 const s=ready(),w=createWorld();chooseCountry(w,'0');
 for(const project of ['services','solidarity','transport','housing','transparency','inspectorates']){
  assert.ok(spendPublicBudget(s,project,NOW).ok,project);
  assert.equal(s.corruption,0);checkSources(s,0);
 }
 for(const policy of ['social','balanced','solidarity'])setTaxPolicy(s,policy);
 rewardAnthem(w,s);
 assert.ok(startPlan(s,NOW).ok);
 advance(s,NOW+s.plan.durationMs);
 assert.ok(claimPlan(s,s.lastUpdate).ok);
 assert.equal(s.corruption,0);
 checkSources(s,0);
});
test('economic crisis adds exactly one point at onset and nothing passively',()=>{
 const s=ready();assert.ok(buyActivity(s,'matches').ok);
 advance(s,NOW+899000);close(s.corruption,0);
 assert.equal(advance(s,NOW+900000).crisesCreated,1);
 close(s.corruption,1);checkSources(s,0);
 advance(s,NOW+960000);close(s.corruption,1);
 assert.ok(spendPublicBudget(s,'crisis',NOW+960000).ok);close(s.corruption,0);
});
test('all nine diplomatic scenarios expose the exact rate in the source list and stop on resolution',()=>{
 let count=0;
 for(const [partners,complete] of [[1,false],[30,false],[194,true]])for(const roll of [0,.5,.99]){
  const s=ready();
  advanceDiplomacy(s,partners,complete,NOW,()=>0);
  const due=s.diplomacy.nextAt;
  advance(s,due);
  assert.ok(advanceDiplomacy(s,partners,complete,due,()=>roll));
  const crisis=getDiplomaticCrisis(s);
  checkSources(s,crisis.corruptionPerMinute);
  assert.equal(getCorruptionSources(s)[0].name,crisis.name);
  advance(s,due+60000);close(s.corruption,crisis.corruptionPerMinute);
  for(const {item,level} of crisis.requirements){
   if(Object.hasOwn(s.owned,item))s.owned[item]=level;
   else s[item]=level;
  }
  assert.ok(resolveDiplomaticCrisis(s,due+60000,()=>0));checkSources(s,0);
  count++;
 }
 assert.equal(count,9);
});
test('FR/EN displays exact source rate, emergency risks, aggregate and no-risk labels in live interface',()=>{
 const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
 const app=readFileSync(new URL('../web/runtime-anthem-v15/app.js',import.meta.url),'utf8');
 for(const id of ['home-corruption-details','home-corruption-rate','corruption-sources','corruption-gross-label','public-needs-risk','public-needs-total-risk'])
  assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(app,/maximumFractionDigits: 6/);
 assert.match(app,/integrity\.sources\.map/);
 assert.match(app,/formatCorruptionRate\(source\.rate\)/);
 assert.match(app,/formatCorruptionRate\(needs\.corruptionPerMinute\)/);
 assert.match(app,/formatCorruptionRate\(needs\.pendingCorruptionPerMinute\)/);
 for(const label of ['Origine de la corruption','Sources brutes par minute, avant prévention :','Ce besoin ne génère aucune corruption.','⚠ Ce besoin non financé : +0.06 corruption/min.','Nouveau besoin : Moderniser les réseaux d’eau · +0.06 corruption/min tant qu’il reste en attente.','Tous les besoins en attente : +0.12 corruption/min (brute).','Nouvelle crise économique : +1 corruption · consulte la caisse.']){
  assert.notEqual(translate(label),label,label);
 }
});
