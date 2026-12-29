import {coreTrack} from './workout.js?v=44';
import {exerciseIllustrations} from './illustrations.js?v=26';
import {supersetMoves,supersetTrack} from './superset.js?v=27';
import {titanMoves,titanTrack} from './titan.js?v=40';
import {rockMoves,rockTrack} from './rock.js?v=40';

import {kettlebellMedia,kettlebellVideos} from './kettlebells.js?v=26';
export const name='training-week-v48';
export const library='training-library-v1';
const absolute=path=>new URL(path,import.meta.url).href;
const shell=['./settings.js?v=45','./library.js?v=48','./index.html','./app.js?v=48','./titan.js?v=40','./rock.js?v=40','./videos.js?v=24','./illustrations.js?v=26','./kettlebells.js?v=26','./exercises.js?v=27','./schedule.js?v=44','./workout.js?v=44','./superset.js?v=27','./style.css?v=45'];
export const assets=new Set(shell.map(absolute));
const clips=kettlebellVideos.map(clip=>absolute(kettlebellMedia(clip.id,'mp4')));
export const media=new Set([absolute(coreTrack),absolute(titanTrack),absolute(rockTrack),absolute(supersetTrack),...clips]);
export const illustrations=new Set([
  ...kettlebellVideos.map(clip=>({file:kettlebellMedia(clip.id,'jpg')})),
  ...Object.values(exerciseIllustrations),
  ...supersetMoves.map(move=>move.drawing),
  ...[...titanMoves,...rockMoves].map(move=>move.drawing||exerciseIllustrations[move.id]),
  {file:'./arnold-poster.jpg'}
].map(drawing=>absolute(drawing.file)));

const base=[...illustrations,...[...media].filter(url=>!clips.includes(url))];
async function storeFile(cache,url){
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),60000);
  try{
    await writeFile(cache,url,controller.signal);
  }finally{clearTimeout(timeout);}
}
async function writeFile(cache,url,signal){
  const response=await fetch(url,{signal});
  if(response.status!==200||response.headers.get('Content-Type')?.includes('text/html'))throw Error(url);
  const data=await response.blob();
  const length=Number(response.headers.get('Content-Length'));
  if(!data.size||(length&&!response.headers.get('Content-Encoding')&&data.size!==length))throw Error(url);
  await cache.put(url,new Response(data,{headers:{'Content-Type':data.type,'Content-Length':String(data.size)}}));
}

export async function setupOffline(){
  const button=document.getElementById('download');
  const status=document.getElementById('download-state');
  const progress=document.getElementById('download-progress');
  if(!navigator.serviceWorker?.register||!window.caches){
    status.textContent=window.isSecureContext?'Браузер ограничил офлайн-запуск. Если в Safari видно «Блокировка включена» и ты доверяешь сайту, открой меню слева от адреса → «Настройки сайта» и отключи режим блокировки только для этого сайта. Затем обнови страницу.':'Для офлайн-запуска открой сайт по HTTPS в Safari.';
    button.disabled=false;
    button.textContent='Проверить снова';
    button.onclick=()=>location.reload();
    return;
  }
  const flag='training-save-videos';
  let wanted=false;
  try{wanted=localStorage.getItem(flag)==='yes';}catch{}
  let busy=false;
  async function connect(){
    if(!navigator.serviceWorker||!window.caches)throw Error('unsupported');
    const registration=await navigator.serviceWorker.register('./sw.js',{type:'module',updateViaCache:'none'});
    const worker=registration.installing||registration.waiting||registration.active;
    if(!worker)throw Error('missing');
    if(worker.state!=='activated')await new Promise((resolve,reject)=>{
      worker.addEventListener('statechange',()=>{
        if(worker.state==='activated')resolve();
        if(worker.state==='redundant')reject(Error('install'));
      });
    });
    if(!navigator.serviceWorker.controller)await new Promise(resolve=>{
      navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true});
    });
  }
  async function ensurePlan(){
    const shell=await caches.open(name);
    const saved=new Set((await shell.keys()).map(req=>req.url));
    const missing=[...assets].filter(url=>!saved.has(url));
    if(!navigator.serviceWorker.controller||missing.length){
      let timeout;
      try{
        await Promise.race([connect(),new Promise((_,reject)=>{
          timeout=setTimeout(()=>reject(Error('timeout')),20000);
        })]);
      }finally{clearTimeout(timeout);}
      const current=await caches.open(name);
      const keys=new Set((await current.keys()).map(req=>req.url));
      const gaps=[...assets].filter(url=>!keys.has(url));
      if(gaps.length)await current.addAll(gaps);
    }
  }
  function showButton(){
    button.disabled=busy&&wanted;
    button.textContent=button.disabled?'Идёт загрузка…':wanted?'Продолжить загрузку':'Скачать 18 видео для офлайна';
  }
  async function prepare(){
    if(busy)return;
    busy=true;
    showButton();
    try{
      status.textContent='Проверяю файлы плана…';
      try{
        await ensurePlan();
      }catch{
        status.textContent='Не удалось подготовить план. Проверь интернет и нажми кнопку ещё раз.';
        return;
      }
      const cache=await caches.open(library);
      const files=new Set((await cache.keys()).map(req=>req.url));
      const list=[...base];
      const pending=list.filter(url=>!files.has(url));
      const count=()=>clips.filter(url=>files.has(url)).length;
      progress.max=list.length;
      progress.value=list.length-pending.length;
      progress.hidden=!pending.length;
      function show(){
        status.textContent='Сохраняю файлы · '+progress.value+' из '+list.length+' · видео '+count()+' из '+clips.length;
      }
      show();
      async function worker(){
        while(pending.length&&navigator.onLine){
          const url=pending.shift();
          try{
            await storeFile(cache,url);
            files.add(url);
            progress.value++;
            show();
          }catch{/* The next attempt will request only missing files. */}
        }
      }
      await Promise.all([worker(),worker(),worker()]);
      if(wanted){
        pending.push(...clips.filter(url=>!files.has(url)));
        progress.max=list.length+clips.length;
        progress.value=list.length-pending.length+clips.length;
        progress.hidden=!pending.length;
        show();
        await Promise.all([worker(),worker()]);
      }
      const complete=base.every(url=>files.has(url));
      const ready=complete&&count()===clips.length;
      progress.hidden=true;
      button.hidden=ready;


      if(ready)status.textContent='Готово к работе офлайн · '+count()+' из '+clips.length+' видео. План, картинки и звук сохранены.';
      else if(complete&&!wanted)status.textContent='План, картинки и звук сохранены. Все '+clips.length+' видео займут ещё около 56 МБ.';
      else status.textContent='Сохранено видео · '+count()+' из '+clips.length+'. Проверь интернет и свободное место. Повторная загрузка сохранит недостающие файлы.';
    }catch{
      status.textContent='Хранилище недоступно. Проверь свободное место и открой план с экрана «Домой».';

    }finally{busy=false;progress.hidden=true;showButton();}
  }
  button.onclick=()=>{
    wanted=true;
    showButton();
    try{localStorage.setItem(flag,'yes');}catch{}
    navigator.storage?.persist?.().catch(()=>{});
    prepare();
  };
  navigator.serviceWorker?.addEventListener('controllerchange',prepare);
  window.addEventListener('online',prepare);
  window.addEventListener('pageshow',event=>{if(event.persisted)prepare();});
  if(navigator.serviceWorker?.controller){
    navigator.serviceWorker.getRegistration().then(reg=>reg?.update()).catch(()=>{});
  }
  await prepare();
}
