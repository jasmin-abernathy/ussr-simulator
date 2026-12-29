import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {getNativeUpdater,runNativeUpdate} from '../web/runtime-anthem-v15/native-updater.js';
const fake=(overrides={})=>{
 const calls=[];
 const plugin={
  status:async()=>({allowed:true,versionCode:38,busy:false,...overrides}),
  requestPermission:async()=>{calls.push('permission');},
  prepare:async args=>{calls.push(['prepare',args]);return {status:'ready'};},
  install:async args=>{calls.push(['install',args]);return {status:'submitted'};}
 };
 return {plugin,calls};
};
test('native updater is not exposed to the browser or a missing plugin',()=>{
 const plugin={};const cap={Plugins:{CwsUpdater:plugin},isPluginAvailable:()=>true};
 assert.equal(getNativeUpdater(cap,false),null);
 assert.equal(getNativeUpdater({...cap,isPluginAvailable:()=>false},true),null);
 assert.equal(getNativeUpdater(cap,true),plugin);
});
test('automatic update downloads, saves successfully, then submits the verified version',async()=>{
 const {plugin,calls}=fake();
 const result=await runNativeUpdate({plugin,versionCode:39,automatic:true,save:()=>{calls.push('save');return true;}});
 assert.equal(result,'submitted');
 assert.deepEqual(calls,[['prepare',{versionCode:39}],'save',['install',{versionCode:39}]]);
});
test('cannot install without a successful save, or after the opt-in is revoked or the app is hidden',async()=>{
 for(const mode of ['save','cancel']){
  const {plugin,calls}=fake();let count=0;
  const result=await runNativeUpdate({plugin,versionCode:39,canContinue:()=>mode==='save'||++count===1,save:()=>false});
  assert.equal(result,mode==='save'?'save-failed':'deferred');
  assert.deepEqual(calls,[['prepare',{versionCode:39}]]);
 }
});
test('only explicit manual action can open Android install permission settings',async()=>{
 const {plugin,calls}=fake({allowed:false});
 assert.equal(await runNativeUpdate({plugin,versionCode:39,automatic:true,save:()=>true}),'permission');
 assert.deepEqual(calls,[]);
 assert.equal(await runNativeUpdate({plugin,versionCode:39,save:()=>true}),'permission');
 assert.deepEqual(calls,['permission']);
});
test('current version or busy installer cannot start another download',async()=>{
 for(const [overrides,expected] of [[{versionCode:39},'current'],[{busy:true},'busy']]){
  const {plugin,calls}=fake(overrides);
  assert.equal(await runNativeUpdate({plugin,versionCode:39,save:()=>true}),expected);
  assert.deepEqual(calls,[]);
 }
});
test('native registration works twice on a generated Capacitor layout, with private callback',()=>{
 const dir=mkdtempSync(join(tmpdir(),'cws-updater-'));
 try{
  const main=join(dir,'android/app/src/main'),java=join(main,'java/org/lepotager/communistworld');
  mkdirSync(java,{recursive:true});
  writeFileSync(join(java,'MainActivity.java'),'package org.lepotager.communistworld;\npublic class MainActivity extends BridgeActivity {}\n');
  writeFileSync(join(main,'AndroidManifest.xml'),'<manifest><application></application></manifest>');
  const script=fileURLToPath(new URL('../scripts/android-updater/install-native.mjs',import.meta.url));
  for(let i=0;i<2;i++)assert.equal(spawnSync(process.execPath,[script],{cwd:dir}).status,0);
  const a=readFileSync(join(java,'MainActivity.java'),'utf8'),m=readFileSync(join(main,'AndroidManifest.xml'),'utf8');
  assert.equal(a.match(/registerPlugin\(CwsUpdater.class\)/g).length,1);
  assert.ok(a.indexOf('registerPlugin')<a.indexOf('super.onCreate'));
  assert.equal(m.match(/REQUEST_INSTALL_PACKAGES/g).length,1);
  assert.equal(m.match(/UPDATE_PACKAGES_WITHOUT_USER_ACTION/g).length,1);
  assert.match(m,/CwsUpdater\$InstallResultReceiver" android:exported="false"/);
  assert.ok(readFileSync(join(java,'CwsUpdater.java'),'utf8').includes('USER_ACTION_NOT_REQUIRED'));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('native APK validation pins the publisher, package, version, SHA and current certificate before PackageInstaller',()=>{
 const java=readFileSync(new URL('../scripts/android-updater/CwsUpdater.java',import.meta.url),'utf8');
 assert.match(java,/https:\/\/github\.com\/jasmin-abernathy\/ussr-simulator\/releases\/download\/android-latest/);
 assert.match(java,/hash\.equals\(digest\(file\)\)/);
 assert.match(java,/current\.packageName\.equals\(archive\.packageName\)/);
 assert.match(java,/expected <= version\(current\)/);
 assert.match(java,/signers\(current\)\.equals\(signers\(archive\)\)/);
 assert.match(java,/STATUS_PENDING_USER_ACTION/);
 assert.match(java,/params\.setRequireUserAction\(PackageInstaller\.SessionParams\.USER_ACTION_NOT_REQUIRED\)/);
 assert.match(java,/verify\(file, requested, preparedHash\);/);
});
