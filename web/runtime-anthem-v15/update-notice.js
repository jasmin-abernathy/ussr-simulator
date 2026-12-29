// Fixed publisher-owned URLs; remote content is data and is rendered as text.
const ROOT='https://raw.githubusercontent.com/jasmin-abernathy/ussr-simulator/master/web/';
const RELEASE='https://github.com/jasmin-abernathy/ussr-simulator/releases/download/android-latest/communist-world-simulator.apk';
const CHANGES='https://github.com/jasmin-abernathy/ussr-simulator/commits/master/';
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
export async function checkUpdateNotice({native=false,storage,fetcher=fetch}={}){
 const [latest,notice,installed]=await Promise.all([
  read(fetcher,ROOT+'android-version.json'),read(fetcher,ROOT+'update-news.json'),
  native?read(fetcher,new URL('../native-version.json',import.meta.url)):null
 ]);
 const dismissed=id=>storage?.getItem('cws:dismissed-update:'+id)==='1';
 if(native&&validCode(latest?.versionCode)&&validCode(installed?.versionCode)&&latest.versionCode>installed.versionCode){
  const id='apk:'+latest.versionCode;
  if(!dismissed(id))return {id,native:true,version:'0.1.'+latest.versionCode,url:RELEASE,message:null};
 }
 if(validNotice(notice)&&!dismissed('news:'+notice.id))
  return {id:'news:'+notice.id,native:false,url:CHANGES,message:notice};
 if(!native&&validCode(latest?.versionCode)){
  const previous=Number(storage?.getItem('cws:last-web-release')||0);
  if(!previous)storage?.setItem('cws:last-web-release',String(latest.versionCode));
  else if(latest.versionCode>previous){
   const id='web:'+latest.versionCode;
   if(!dismissed(id))return {id,native:false,version:'0.1.'+latest.versionCode,url:CHANGES};
   storage?.setItem('cws:last-web-release',String(latest.versionCode));
  }
 }
 return null;
}
