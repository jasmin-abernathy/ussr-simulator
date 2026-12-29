import test from 'node:test';
import assert from 'node:assert/strict';
import {checkUpdateNotice} from '../web/runtime-anthem-v15/update-notice.js';
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}};
const fetcher=({version=40,installed=39,notice=null}={})=>async url=>({ok:true,json:async()=>String(url).endsWith('android-version.json')?{versionCode:version}:String(url).endsWith('native-version.json')?{versionCode:installed}:notice});
test('native notices link only to signed public releases, then respect dismissal',async()=>{
 const store=storage(),fetch=fetcher();
 const result=await checkUpdateNotice({native:true,storage:store,fetcher:fetch});
 assert.equal(result.id,'apk:40');assert.match(result.url,/releases\/download\/android-latest/);
 store.setItem('cws:dismissed-update:'+result.id,'1');
 assert.equal(await checkUpdateNotice({native:true,storage:store,fetcher:fetch}),null);
 assert.equal(await checkUpdateNotice({native:true,storage:store,fetcher:fetcher({version:39,installed:40})}),null);
});
test('manual bilingual update news is independently dismissible and cannot supply arbitrary URLs',async()=>{
 const store=storage(),news={id:'a',fr:'Nouvelle économie',en:'New economy',url:'https://example.invalid'};
 const result=await checkUpdateNotice({storage:store,fetcher:fetcher({notice:news})});
 assert.equal(result.id,'news:a');assert.equal(result.message.fr,news.fr);assert.match(result.url,/github\.com\/jasmin-abernathy/);
 store.setItem('cws:dismissed-update:news:a','1');
 assert.equal(await checkUpdateNotice({storage:store,fetcher:fetcher({notice:news})}),null);
});
test('later published web releases are announced, while network errors are harmless',async()=>{
 const store=storage();assert.equal(await checkUpdateNotice({storage:store,fetcher:fetcher({version:40})}),null);
 assert.equal((await checkUpdateNotice({storage:store,fetcher:fetcher({version:41})})).id,'web:41');
 assert.equal(await checkUpdateNotice({storage:store,fetcher:async()=>{throw Error('offline')}}),null);
});
