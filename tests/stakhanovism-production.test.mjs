import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createState,clickProduce,exportState,hydrateState,getStats,getBusinessEconomy,STAKHANOV_COMMUNISM_COST,STAKHANOV_INCOME_THRESHOLD,STAKHANOV_INCOME_MULTIPLIER} from '../web/runtime-anthem-v15/engine.js';
const NOW=1700000000000;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);
test('Stakhanovist clicks earn roubles and progressively decrease communism without going negative',()=>{
 const s=createState(NOW);s.worldEconomyEnabled=true;s.communism=1;
 assert.equal(STAKHANOV_COMMUNISM_COST,.05);
 for(let i=0;i<10;i++){const result=clickProduce(s);assert.ok(result.earned>0);close(result.communismLost,.05);}
 close(s.communism,.5);
 for(let i=0;i<20;i++)clickProduce(s);
 assert.equal(s.communism,0);
 assert.equal(clickProduce(s).communismLost,0);
 assert.equal(s.clicks,31);
});
test('Stakhanovist political losses survive save and reload even below bonuses earned by owned activities',()=>{
 const s=createState(NOW);s.worldEconomyEnabled=true;s.communism=1;s.owned.matches=5;
 clickProduce(s);clickProduce(s);clickProduce(s);
 close(s.communism,.85);
 const saved=exportState(s,NOW);
 const loaded=hydrateState(saved,NOW);
 close(loaded.communism,.85);
 assert.equal(loaded.owned.matches,5);
 assert.equal(loaded.clicks,3);
});
test('manual production doubles automatic gross turnover above 10 roubles/second',()=>{
 const s=createState(NOW);s.worldEconomyEnabled=true;s.communism=8;s.cash=0;
 s.owned.matches=100;
 const income=getBusinessEconomy(s).grossPerSecond;
 assert.ok(income>10);
 assert.equal(STAKHANOV_INCOME_THRESHOLD,10);
 assert.equal(STAKHANOV_INCOME_MULTIPLIER,2);
 close(getStats(s).productionPerClick,income*2);
 const result=clickProduce(s);
 close(result.earned,income*2);
 close(s.cash,income*2*.7);
 close(s.publicBudget,income*2*.3);
 close(result.communismLost,.05);
 close(s.communism,7.95);
});
test('click keeps the original formula at and below the 10 roubles/second threshold',()=>{
 const s=createState(NOW);s.worldEconomyEnabled=true;
 const noBusiness=getStats(s).productionPerClick;
 close(noBusiness,10);
 s.owned.matches=1;
 const income=getBusinessEconomy(s).netToTreasuryPerSecond;
 assert.ok(income<=10);
 close(getStats(s).productionPerClick,10+Math.round(income/(1-0.30)*.25*100)/100);
 const click=clickProduce(s);
 close(click.earned,getStats(s).productionPerClick);
});
test('higher fiscal rates redistribute more of the same Stakhanovist gross reward',()=>{
 const s=createState(NOW);s.worldEconomyEnabled=true;s.owned.matches=50;
 s.taxPolicy='social';
 const lowerTax=getStats(s).publicPerClick;
 s.taxPolicy='solidarity';
 const higherTax=getStats(s).publicPerClick;
 assert.ok(lowerTax<higherTax);
 close(lowerTax,getBusinessEconomy(s).grossPerSecond*2*.3);
 close(higherTax,getBusinessEconomy(s).grossPerSecond*2*.7);
});
test('legacy non-world engine retains its original click behaviour',()=>{
 const s=createState(NOW);s.communism=2;
 assert.equal(clickProduce(s).communismLost,0);
 assert.equal(s.communism,2);
});
test('Stakhanovist terminology, cost visibility and prior commentary are displayed',()=>{
 const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
 assert.match(html,/>Stakhanovisme</);
 assert.match(html,/>Pousser la production</);
 assert.match(html,/−0,05 communisme \/ clic/);
 assert.match(html,/Le camarade Stakhanov approuverait/);
 assert.ok(html.includes('Au-delà de 10 ₽/s de chiffre d’affaires, chaque clic produit le double de ces revenus'));
});

test('secret listening interaction disables only the political cost of Stakhanovist clicks',()=>{
 const s=createState(NOW);s.worldEconomyEnabled=true;s.communism=5;s.owned.matches=100;
 const normalRevenue=getStats(s).productionPerClick;
 const startingCash=s.cash;
 const playing=clickProduce(s,{anthemPlaying:true});
 close(playing.earned,normalRevenue);
 close(playing.communismLost,0);
 close(s.communism,5);
 close(s.cash,startingCash+normalRevenue*.7);
 close(s.publicBudget,normalRevenue*.3);
 assert.equal(s.clicks,1);
 const paused=clickProduce(s,{anthemPlaying:false});
 close(paused.earned,normalRevenue);
 close(paused.communismLost,.05);
 close(s.communism,4.95);
 const absent=clickProduce(s);
 close(absent.communismLost,.05);
 close(s.communism,4.90);
});
test('listening exemption remains transient and never changes the saved stakhanovist rules',()=>{
 const s=createState(NOW);s.worldEconomyEnabled=true;s.communism=3;
 clickProduce(s,{anthemPlaying:true});
 const reloaded=hydrateState(exportState(s,NOW),NOW);
 assert.equal(reloaded.communism,3);
 close(clickProduce(reloaded).communismLost,.05);
});
test('live player checks real media playback and does not advertise the secret',()=>{
 const app=readFileSync(new URL('../web/runtime-anthem-v15/app.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
 assert.match(app,/!anthemAudio\.paused&&!anthemAudio\.ended&&anthemAudio\.currentTime<ANTHEM_END_SECONDS/);
 assert.match(app,/clickProduce\(state,\{anthemPlaying\}\)/);
 assert.doesNotMatch(html,/Stakhanovisme[^<]*Internationale/i);
});

test('Stakhanovist penalty label disappears only while the anthem really plays',()=>{
 const app=readFileSync(new URL('../web/runtime-anthem-v15/app.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
 assert.match(app,/function syncStakhanovPenaltyVisibility\(\)/);
 assert.match(app,/penalty\.hidden=Boolean\(audio&&!audio\.paused&&!audio\.ended&&audio\.currentTime<ANTHEM_END_SECONDS\)/);
 assert.match(app,/function render\(\) \{\s*syncStakhanovPenaltyVisibility\(\)/);
 assert.match(app,/function updateAnthem\(\) \{\s*syncStakhanovPenaltyVisibility\(\)/);
 assert.match(html,/class="production-ideology-cost">−0,05 communisme \/ clic/);
});
