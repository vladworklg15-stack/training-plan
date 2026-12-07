import {coreTrack} from './workout.js?v=43';
import {exerciseIllustrations} from './illustrations.js?v=26';
import {supersetMoves} from './superset.js?v=27';
import {titanMoves,titanTrack} from './titan.js?v=40';
import {rockMoves,rockTrack} from './rock.js?v=40';

const name='training-week-v43';
const scope=self.registration.scope;
const absolute=path=>new URL(path,scope).href;
const shell=['./index.html','./app.js?v=43','./titan.js?v=40','./rock.js?v=40','./videos.js?v=24','./illustrations.js?v=26','./kettlebells.js?v=26','./exercises.js?v=27','./schedule.js?v=42','./workout.js?v=43','./superset.js?v=27','./style.css?v=33','./manifest.webmanifest?v=39','./training-icon-180.png','./training-icon-192.png','./training-icon-512.png'];
const assets=new Set(shell.map(absolute));
const media=new Set([absolute(coreTrack),absolute(titanTrack),absolute(rockTrack)]);
const illustrations=new Set([
  ...Object.values(exerciseIllustrations),
  ...supersetMoves.map(move=>move.drawing),
  ...[...titanMoves,...rockMoves].map(move=>move.drawing||exerciseIllustrations[move.id]),
  {file:'./arnold-poster.jpg'}
].map(drawing=>absolute(drawing.file)));

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(name).then(async cache=>{
    await cache.addAll([...assets]);
    await self.skipWaiting();
    await Promise.allSettled([...media,...illustrations].map(asset=>cache.add(asset)));
  }));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('training-week-')&&key!==name).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});

async function cachedMedia(request){
  const cached=await caches.match(request.url);
  if(!cached)return fetch(request);
  const range=request.headers.get('Range');
  if(!range)return cached;
  const match=range.match(/^bytes=(\d*)-(\d*)$/);
  if(!match||(!match[1]&&!match[2]))return fetch(request);
  const body=await cached.blob();
  const total=body.size;
  const start=match[1]?Number(match[1]):Math.max(0,total-Number(match[2]));
  const end=match[1]&&match[2]?Math.min(total-1,Number(match[2])):total-1;
  if(start>=total||end<start)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${total}`}});
  const part=body.slice(start,end+1);
  return new Response(part,{status:206,headers:{
    'Content-Type':request.url.endsWith('.m4a')?'audio/mp4':cached.headers.get('Content-Type')||'video/mp4',
    'Content-Length':String(part.size),
    'Content-Range':`bytes ${start}-${end}/${total}`,
    'Accept-Ranges':'bytes'
  }});
}

async function openPlan(request){
  let response;
  try {
    response=await fetch(request);
    if(response.status<500)return response;
  } catch {}
  const saved=await caches.match(absolute('./index.html'),{cacheName:name});
  return saved||response||Response.error();
}

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||new URL(request.url).origin!==location.origin)return;
  const path=new URL(request.url).pathname;
  if(media.has(request.url)){
    event.respondWith(cachedMedia(request));
  }else if(request.mode==='navigate'&&
    (path===new URL(scope).pathname||path===new URL(absolute('./index.html')).pathname)){
    event.respondWith(openPlan(request));
  }else if(assets.has(request.url)||illustrations.has(request.url)){
    event.respondWith(caches.match(request).then(response=>response||fetch(request)));
  }
});
