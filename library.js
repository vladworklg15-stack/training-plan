import {coreTrack} from './workout.js?v=44';
import {exerciseIllustrations} from './illustrations.js?v=26';
import {supersetMoves,supersetTrack} from './superset.js?v=27';
import {titanMoves,titanTrack} from './titan.js?v=40';
import {rockMoves,rockTrack} from './rock.js?v=40';

import {kettlebellMedia,kettlebellVideos} from './kettlebells.js?v=26';
export const name='training-week-v45';
export const library='training-library-v1';
const absolute=path=>new URL(path,import.meta.url).href;
const shell=['./settings.js?v=45','./library.js?v=45','./index.html','./app.js?v=45','./titan.js?v=40','./rock.js?v=40','./videos.js?v=24','./illustrations.js?v=26','./kettlebells.js?v=26','./exercises.js?v=27','./schedule.js?v=44','./workout.js?v=44','./superset.js?v=27','./style.css?v=45','./manifest.webmanifest?v=39','./training-icon-180.png','./training-icon-192.png','./training-icon-512.png'];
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
  const response=await fetch(url);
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
  const flag='training-save-videos';
  let wanted=false;
  try{wanted=localStorage.getItem(flag)==='yes';}catch{}
  let busy=false;
  async function prepare(){
    if(busy)return;
    busy=true;
    button.disabled=true;
    try{
      const cache=await caches.open(library);
      const files=new Set((await cache.keys()).map(req=>req.url));
      const shell=new Set((await (await caches.open(name)).keys()).map(req=>req.url));
      if(![...assets].every(url=>shell.has(url))||!navigator.serviceWorker.controller){
        status.textContent='Для установки обновления открой план ещё раз с интернетом.';
        return;
      }
      const list=wanted?[...base,...clips]:base;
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
      const complete=base.every(url=>files.has(url));
      const ready=complete&&count()===clips.length;
      progress.hidden=true;
      button.hidden=ready;
      button.disabled=false;
      button.textContent=wanted?'Продолжить загрузку':'Скачать для офлайна';
      if(ready)status.textContent='Готово к работе офлайн · '+count()+' из '+clips.length+' видео. План, картинки и звук сохранены.';
      else if(complete&&!wanted)status.textContent='План, картинки и звук сохранены. Все '+clips.length+' видео займут ещё около 56 МБ.';
      else status.textContent='Сохранено видео · '+count()+' из '+clips.length+'. Проверь интернет и свободное место. Повторная загрузка сохранит недостающие файлы.';
    }catch{
      status.textContent='Хранилище недоступно. Проверь свободное место и открой план с экрана «Домой».';
      button.disabled=false;
    }finally{busy=false;}
  }
  button.onclick=()=>{
    wanted=true;
    try{localStorage.setItem(flag,'yes');}catch{}
    navigator.storage?.persist?.().catch(()=>{});
    prepare();
  };
  try{
    await navigator.serviceWorker.register('./sw.js',{type:'module',updateViaCache:'none'});
  }catch{
    if(!navigator.serviceWorker?.controller){
      status.textContent='Для первой загрузки открой приложение с интернетом.';
      return;
    }
  }
  navigator.serviceWorker.addEventListener('controllerchange',prepare);
  window.addEventListener('online',prepare);
  window.addEventListener('pageshow',event=>{if(event.persisted)prepare();});
  if(navigator.serviceWorker.controller)prepare();
}
