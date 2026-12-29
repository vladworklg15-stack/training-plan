import {assets,name,library,media,illustrations} from './library.js?v=47';
const scope=self.registration.scope;
const absolute=path=>new URL(path,scope).href;
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(name).then(async cache=>{
    await cache.addAll([...assets].map(url=>new Request(url,{cache:'reload'})));
    const page=await cache.match(absolute('./index.html'));
    if(!page||(await page.text()).indexOf('app.js?v=47')===-1)throw Error('Stale plan');
    await self.skipWaiting();
  }));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('training-week-')&&key!==name).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
async function cachedMedia(request){
  const cached=await caches.match(request.url,{cacheName:library});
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

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||new URL(request.url).origin!==location.origin)return;
  const path=new URL(request.url).pathname;
  if(media.has(request.url)){
    event.respondWith(cachedMedia(request));
  }else if(request.mode==='navigate'&&
    (path===new URL(scope).pathname||path===new URL(absolute('./index.html')).pathname)){
    event.respondWith(caches.match(absolute('./index.html'),{cacheName:name}).then(response=>response||fetch(request)));
  }else if(assets.has(request.url)||illustrations.has(request.url)){
    event.respondWith(caches.match(request.url,{cacheName:assets.has(request.url)?name:library}).then(response=>response||fetch(request)));
  }
});
