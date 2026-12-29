// Fixed publisher-owned URLs; remote content is data and is rendered as text.
const ROOT='https://raw.githubusercontent.com/jasmin-abernathy/ussr-simulator/master/web/';
const RELEASE='https://github.com/jasmin-abernathy/ussr-simulator/releases/download/android-latest/communist-world-simulator.apk';
const read=async(fetcher,url)=>{
 try{
  const signal=typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function'?AbortSignal.timeout(8000):undefined;
  const response=await fetcher(url,{cache:'no-store',signal});
  if(!response.ok)return null;
  return await response.json();
 }catch{return null;}
};
const validCode=value=>Number.isSafeInteger(value)&&value>0;
const validNotice=value=>value&&typeof value.id==='string'&&/^[a-zA-Z0-9._-]{1,80}$/.test(value.id)&&typeof value.fr==='string'&&value.fr.length<=1000&&typeof value.en==='string'&&value.en.length<=1000;
export async function checkUpdateNotice({native=false,storage,fetcher=fetch,ignoreDismissed=false}={}){
 // A web visit is not an installed APK. Never infer an installed version from
 // a previous visit or from an independent release announcement.
 if(!native)return null;
 const [latest,installed]=await Promise.all([
  read(fetcher,ROOT+'android-version.json'),
  read(fetcher,new URL('../native-version.json',import.meta.url))
 ]);
 if(!validCode(latest?.versionCode)||!validCode(installed?.versionCode)||latest.versionCode<=installed.versionCode)return null;
 const id='apk:'+latest.versionCode;
 if(!ignoreDismissed&&storage?.getItem('cws:dismissed-update:'+id)==='1')return null;
 const notice=await read(fetcher,ROOT+'update-news.json');
 return {id,native:true,versionCode:latest.versionCode,version:'0.1.'+latest.versionCode,url:RELEASE,
  message:validNotice(notice)&&notice.versionCode===latest.versionCode?notice:null};
}
