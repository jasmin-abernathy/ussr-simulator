import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkUpdateNotice} from '../web/runtime-anthem-v15/update-notice.js';
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}};
const fetcher=({version=40,installed=39,notice=null}={})=>async url=>({ok:true,json:async()=>String(url).endsWith('android-version.json')?{versionCode:version}:String(url).endsWith('native-version.json')?{versionCode:installed}:notice});
const news={id:'a',versionCode:40,fr:'Nouvelle économie',en:'New economy',url:'https://example.invalid'};
test('only an older installed native version gets a direct signed APK download link',async()=>{
 const store=storage(),fetch=fetcher();
 const result=await checkUpdateNotice({native:true,storage:store,fetcher:fetch});
 assert.equal(result.id,'apk:40');
 assert.equal(result.version,'0.1.40');
 assert.equal(result.url,'https://github.com/jasmin-abernathy/ussr-simulator/releases/download/android-latest/communist-world-simulator.apk');
 store.setItem('cws:dismissed-update:'+result.id,'1');
 assert.equal(await checkUpdateNotice({native:true,storage:store,fetcher:fetch}),null);
 assert.equal((await checkUpdateNotice({native:true,storage:store,fetcher:fetcher({version:41})})).id,'apk:41');
});
test('up-to-date, newer or unknown installed versions never show an update banner, even with news',async()=>{
 for(const installed of [40,41,null,0,-1,'39',39.5]){
  assert.equal(await checkUpdateNotice({native:true,storage:storage(),fetcher:fetcher({installed,notice:news})}),null);
 }
 for(const version of [null,0,'40',40.5]){
  assert.equal(await checkUpdateNotice({native:true,storage:storage(),fetcher:fetcher({version,notice:news})}),null);
 }
});
test('bilingual text accompanies only its matching newer release and cannot set the link',async()=>{
 const store=storage();
 const result=await checkUpdateNotice({native:true,storage:store,fetcher:fetcher({notice:news})});
 assert.equal(result.id,'apk:40');assert.equal(result.message.fr,news.fr);
 assert.match(result.url,/github\.com\/jasmin-abernathy\/ussr-simulator\/releases\/download/);
 assert.equal((await checkUpdateNotice({native:true,storage:store,fetcher:fetcher({notice:{...news,versionCode:39}})})).message,null);
 assert.equal((await checkUpdateNotice({native:true,storage:store,fetcher:fetcher({notice:{...news,versionCode:undefined}})})).message,null);
});
test('web visits are not installed APK versions and do not fetch or display Android announcements',async()=>{
 const store=storage();store.setItem('cws:last-web-release','39');
 assert.equal(await checkUpdateNotice({storage:store,fetcher:async()=>assert.fail('web should not check Android updates')}),null);
 assert.equal(await checkUpdateNotice({storage:store,fetcher:fetcher({notice:news})}),null);
});
test('network failures and a missing installed metadata file do not trigger false alerts',async()=>{
 assert.equal(await checkUpdateNotice({native:true,storage:storage(),fetcher:async()=>{throw Error('offline')}}),null);
 const fetch=fetcher({notice:news});
 assert.equal(await checkUpdateNotice({native:true,storage:storage(),fetcher:async url=>String(url).endsWith('native-version.json')?{ok:false}:fetch(url)}),null);
});
test('UI hides stale alerts and uses the update-only download action',()=>{
 const app=readFileSync(new URL('../web/runtime-anthem-v15/app.js',import.meta.url),'utf8');
 assert.match(app,/if\(!result\)\{panel\.hidden=true;currentUpdate=null;\$\('update-notice-action'\)\.removeAttribute\('href'\)/);
 assert.match(app,/setText\(action,'Télécharger la mise à jour Android'\)/);
 const workflow=readFileSync(new URL('../.github/workflows/android-debug.yml',import.meta.url),'utf8');
 assert.match(workflow,/'web\/\*\*'\s*\n\s*- '!web\/update-news\.json'/);
});
