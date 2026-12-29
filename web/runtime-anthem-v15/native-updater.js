// The bridge is only present in the packaged Android interface; no URL or
// filesystem path from JavaScript is ever passed to the native installer.
export function getNativeUpdater(capacitor, native){
 if(!native||!capacitor)return null;
 try{
  if(typeof capacitor.isPluginAvailable==='function'&&!capacitor.isPluginAvailable('CwsUpdater'))return null;
  return capacitor.Plugins?.CwsUpdater??capacitor.registerPlugin?.('CwsUpdater')??null;
 }catch{return null;}
}

export async function runNativeUpdate({plugin,versionCode,automatic=false,canContinue=()=>true,save,onStatus=()=>{}}){
 if(!plugin||!Number.isSafeInteger(versionCode)||versionCode<=0||!canContinue())return 'deferred';
 const status=await plugin.status();
 if(status.busy)return 'busy';
 if(!Number.isSafeInteger(status.versionCode)||status.versionCode>=versionCode)return 'current';
 if(!status.allowed){
  if(!automatic){await plugin.requestPermission();onStatus('permission');}
  return 'permission';
 }
 onStatus('downloading');
 const prepared=await plugin.prepare({versionCode});
 if(prepared.status!=='ready')return prepared.status;
 if(!canContinue())return 'deferred';
 if(!save())return 'save-failed';
 onStatus('installing');
 const submitted=await plugin.install({versionCode});
 return submitted.status;
}
