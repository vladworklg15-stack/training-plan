import {exercises,muscles} from './exercises.js?v=21';
import {exerciseVideos} from './videos.js';
import {exerciseIllustrations} from './illustrations.js?v=21';
import {kettlebellAlternatives,kettlebellMedia,kettlebellVideos} from './kettlebells.js';
import {calendarTimes,makeCalendar,schedule,startOptions} from './schedule.js?v=9';
import {beginTimer,coreFinisher,coreMoves,coreRounds,coreSeconds,formatClock,intervals,pauseTimer,plans,restSeconds,resumeTimer,sessionDate,updateTimer,weekAt} from './workout.js?v=22';
import {supersetExercises,supersetIntervals,supersetMoves,supersetRest,supersetRoundRest,supersetRounds,supersetSeconds,supersetTrack,supersetWork} from './superset.js?v=22';

const el=id=>document.getElementById(id);
const overview=el('overview'), session=el('session');
const video=el('exercise-video'), videoSource=el('video-source');
const exerciseFigure=el('exercise-figure'), illustration=el('exercise-illustration');
const kettlebellLibrary=el('kettlebell-library'), kettlebellPlayer=el('kettlebell-video');
const dateFormat=new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long'});
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const storeKey='training-week-in-progress-v1';
const settingsKey='training-week-calendar-start';
const addedExercisePositions={wed:1,thu:0,fri:7};
const read = key => {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
};
const save = (key,value) => {
  try { localStorage.setItem(key,JSON.stringify(value)); } catch {}
};

let selected=null;
let active=null;
let pageProgress=null;
let currentExercise=null;
const timerAudio=el('timer-audio');
const defaultTimerTrack=timerAudio.getAttribute('src');
const offlineTimerTrack=timerAudio.getAttribute('data-offline-src');
let personalTrackUrl=null;
let audioRequest=0;
function timerProfile(phases,rounds){
  let seconds=0;
  const starts=phases.map(phase=>{
    const start=seconds;
    seconds+=phase.seconds;
    return start;
  });
  return {phases,rounds,starts};
}
const coreTimer=timerProfile(intervals,coreRounds);
const kettlebellTimer=timerProfile(supersetIntervals,supersetRounds);
const isSuperset=()=>active?.key==='superset';
const activeTimerProfile=()=>isSuperset()?kettlebellTimer:coreTimer;
const exerciseFor=id=>supersetExercises[id]||exercises[id];
let wakeLock=null;
let wakeRequest=null;
let currentDate=sessionDate(new Date());
let kettlebellOpener=null;
let lastKettlebell=kettlebellVideos[0];

function resetScroll(){window.scrollTo(0,0);}
function titleFor(item){return item.id==='core'?'Комплекс на пресс':item.title||exercises[item.id].title;}
function gearFor(item){return item.id==='core'?'Коврик':item.gear||exercises[item.id].gear;}
function doseFor(item){
  if(item.id==='core') return coreRounds+' круга + планка · '+formatClock(coreSeconds*1000);
  if(item.target)return item.target;
  return item.sets+' × '+item.reps;
}
function text(id,value) {
  if(el(id).textContent!==value)el(id).textContent=value;
}
function workoutFor(day){return plans[day.key];}
function belongsToDay(progress,day){
  return progress?.date===sessionDate(day.date)&&progress.key===day.key;
}
function recover(day){
  const value=belongsToDay(pageProgress,day)?pageProgress:read(storeKey);
  if(!belongsToDay(value,day) ||
    !Number.isInteger(value.index) || value.index<0) return null;
  // Older sessions recorded only the index, before the kettlebell exercises were inserted.
  const index=value.exerciseId ? workoutFor(day).findIndex(item=>item.id===value.exerciseId)
    : value.index+Number(value.index>=(addedExercisePositions[day.key]??Infinity));
  if(index<0 || index>=workoutFor(day).length)return null;
  if(value!==pageProgress&&workoutFor(day)[index].id==='core')return null;
  return {...value,index,timer:value===pageProgress?value.timer:null};
}
function newDay() {
  const now=new Date();
  const today=sessionDate(now);
  return weekAt(now).find(day=>sessionDate(day.date)===today);
}

function make(tag,className,content){
  const node=document.createElement(tag);
  if(className)node.className=className;
  if(content!==undefined)node.textContent=content;
  return node;
}

function renderOverview(){
  const today=sessionDate(new Date());
  const buttons=weekAt(new Date()).map(day=>{
    const number=String(day.date.getDate());
    const button=make('button','week-day');
    button.type='button';
    button.setAttribute('aria-pressed',String(sessionDate(day.date)===sessionDate(selected.date)));
    button.setAttribute('aria-label',dateFormat.format(day.date));
    if(sessionDate(day.date)===today)button.setAttribute('aria-current','date');
    button.append(make('span','',day.short),make('strong','',number));
    button.addEventListener('click',()=>{
      selected=day;
      renderOverview();
      el('week').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    });
    return button;
  });
  el('week').replaceChildren(...buttons);
  const summary=schedule[selected.key];
  const isToday=sessionDate(selected.date)===today;
  text('day-date',(isToday?'Сегодня · ':'')+dateFormat.format(selected.date));
  text('day-title',summary?.title||'День отдыха');
  text('day-muscles',summary?.muscles||'');
  text('day-time',summary?.allDay?'В удобное время':summary?`Ориентир начала ${el('calendar-start').value}`:'');
  const entries=workoutFor(selected);
  el('day-plan').replaceChildren(...entries.map(item=>{
    const row=make('article','plan-row');
    const heading=make('div');
    heading.append(make('h2','',titleFor(item)),make('p','plan-dose',doseFor(item)));
    row.append(heading,make('p','muted',gearFor(item)));
    if(item.id==='core'){
      const list=make('ol','core-list');
      for(const move of coreMoves)list.append(make('li','',exercises[move.id].title+' · '+move.seconds+' сек.'));
      row.append(list,make('p','plan-dose','После двух кругов · '+exercises[coreFinisher.id].title+' · '+formatClock(coreFinisher.seconds*1000)),
        make('p','muted','Отдых между этапами · '+restSeconds+' сек.'));
    }
    return row;
  }));
  el('begin-bar').hidden=entries.length===0;
  const progress=recover(selected);
  text('begin',progress?'Продолжить':'Начать');
  el('reset-workout').disabled=!progress;
  const alternative=kettlebellVideos.find(clip=>clip.id===kettlebellAlternatives[selected.key]);
  el('kettlebell-today').hidden=!alternative;
  text('kettlebell-entry-summary',alternative
    ? 'Вариант вместо силового блока · '+alternative.title
    : 'Выбери видео для отдельной тренировки с гирей.');
}

function selectKettlebell(clip){
  lastKettlebell=clip;
  kettlebellPlayer.pause();
  kettlebellPlayer.poster=kettlebellMedia(clip.id,'jpg');
  kettlebellPlayer.src=kettlebellMedia(clip.id,'mp4');
  kettlebellPlayer.setAttribute('aria-label','Видео · '+clip.title);
  kettlebellPlayer.load();
  text('kettlebell-kind',clip.kind+' · '+formatClock(clip.seconds*1000)+' видео');
  text('kettlebell-title',clip.title);
  text('kettlebell-moves',clip.moves);
  text('kettlebell-format',clip.format||'');
  el('kettlebell-format').hidden=!clip.format;
  el('kettlebell-error').hidden=true;
  const chapters=el('kettlebell-chapters');
  chapters.hidden=!clip.chapters?.length;
  chapters.replaceChildren(...(clip.chapters||[]).map(point=>{
    const button=make('button','outline',point.title);
    button.type='button';
    button.addEventListener('click',()=>{
      kettlebellPlayer.currentTime=point.time;
      void kettlebellPlayer.play().catch(()=>{});
    });
    return button;
  }));
  for(const item of el('kettlebell-list').children){
    item.setAttribute('aria-pressed',String(item.dataset.clip===clip.id));
  }
  el('kettlebell-title').focus({preventScroll:true});
  resetScroll();
}

function openKettlebells(clip,opener){
  kettlebellOpener=opener;
  overview.hidden=true;
  kettlebellLibrary.hidden=false;
  selectKettlebell(clip);
}

el('kettlebell-list').replaceChildren(...kettlebellVideos.map(clip=>{
  const button=make('button','kettlebell-option');
  button.type='button';
  button.dataset.clip=clip.id;
  const thumbnail=make('img');
  thumbnail.alt='';
  thumbnail.loading='lazy';
  thumbnail.src=kettlebellMedia(clip.id,'jpg');
  const labels=make('span');
  labels.append(make('strong','',clip.title),make('span','muted',clip.kind+' · '+formatClock(clip.seconds*1000)));
  button.append(thumbnail,labels);
  button.addEventListener('click',()=>selectKettlebell(clip));
  return button;
}));
el('kettlebell-open').addEventListener('click',()=>openKettlebells(lastKettlebell,el('kettlebell-open')));
el('kettlebell-today').addEventListener('click',()=>{
  const clip=kettlebellVideos.find(video=>video.id===kettlebellAlternatives[selected.key]);
  if(clip)openKettlebells(clip,el('kettlebell-today'));
});
el('kettlebell-back').addEventListener('click',()=>{
  kettlebellPlayer.pause();
  kettlebellPlayer.removeAttribute('src');
  kettlebellPlayer.load();
  kettlebellLibrary.hidden=true;
  overview.hidden=false;
  renderOverview();
  (kettlebellOpener.hidden?el('kettlebell-open'):kettlebellOpener).focus();
});
kettlebellPlayer.addEventListener('error',()=>{
  if(kettlebellPlayer.hasAttribute('src'))el('kettlebell-error').hidden=false;
});

function persist(){
  if(isSuperset())return;
  pageProgress=!active||active.finished?null:{...active,exerciseId:plans[active.key][active.index].id};
  if(!pageProgress||pageProgress.exerciseId==='core'){
    save(storeKey,null);
    return;
  }
  const {key,date,index,exerciseId}=pageProgress;
  save(storeKey,{key,date,index,exerciseId});
}

function timerAudioPosition(timer,now){
  const {phases,starts}=activeTimerProfile();
  const remaining=timer.mode==='paused'?timer.remaining:Math.max(0,timer.until-now);
  return starts[timer.phase]+phases[timer.phase].seconds-remaining/1000;
}

function stopTimerAudio(){
  audioRequest++;
  timerAudio.pause();
  el('timer-audio-status').hidden=true;
}

function preferredTimerTrack(){
  if(isSuperset())return supersetTrack;
  return personalTrackUrl||(navigator.onLine===false?offlineTimerTrack:defaultTimerTrack);
}

function selectTimerTrack(){
  const track=preferredTimerTrack();
  if(timerAudio.getAttribute('src')!==track)timerAudio.setAttribute('src',track);
}

function startTimerAudio(timer,now){
  const request=++audioRequest;
  el('timer-audio-status').hidden=true;
  selectTimerTrack();
  timerAudio.currentTime=timerAudioPosition(timer,now);
  // Safari must receive play() directly in the start or resume button handler.
  void timerAudio.play().catch(error=>{
    if(request!==audioRequest||error.name==='AbortError')return;
    text('timer-audio-status',error.name==='NotAllowedError'
      ? 'Браузер заблокировал звук таймера.'
      : 'Аудиодорожка таймера не загрузилась.');
    el('timer-audio-status').hidden=false;
  });
}

timerAudio.addEventListener('playing',()=>{
  const timer=active?.timer;
  if(timer?.mode!=='running')return;
  const expected=timerAudioPosition(timer,Date.now());
  if(Math.abs(timerAudio.currentTime-expected)>1)timerAudio.currentTime=expected;
});

function setupPersonalTrack(){
  const input=el('core-music-file');
  const remove=el('core-music-remove');
  const cacheName='training-personal-audio';
  const entry='./personal-core-mix-'+coreSeconds+'.m4a';
  const status=message=>text('core-music-status',message);
  const open=()=>caches.open(cacheName);
  const setTrack=(blob,name)=>{
    if(personalTrackUrl)URL.revokeObjectURL(personalTrackUrl);
    personalTrackUrl=blob?URL.createObjectURL(blob):null;
    if(session.hidden)timerAudio.setAttribute('src',preferredTimerTrack());
    remove.hidden=!blob;
    status(blob?'На этом устройстве: '+name:'Используется музыка с сайта.');
  };

  const durationOf=(url)=>new Promise((resolve,reject)=>{
    const probe=document.createElement('audio');
    const finish=error=>{
      clearTimeout(timeout);
      const duration=probe.duration;
      probe.onloadedmetadata=probe.onerror=null;
      probe.removeAttribute('src');
      probe.load();
      if(error)reject(error);
      else resolve(duration);
    };
    const timeout=setTimeout(()=>finish(new Error('metadata timeout')),8000);
    probe.onloadedmetadata=()=>finish();
    probe.onerror=()=>finish(new Error('unsupported audio'));
    probe.preload='metadata';
    probe.src=url;
  });

  input.addEventListener('change',async()=>{
    const file=input.files[0];
    input.value='';
    if(!file)return;
    input.disabled=remove.disabled=true;
    status('Проверяю дорожку…');
    const blob=file.slice(0,file.size,'audio/mp4');
    const url=URL.createObjectURL(blob);
    try {
      const duration=await durationOf(url);
      if(!Number.isFinite(duration)||duration<coreSeconds+.5||duration>coreSeconds+30.5){
        status('Выбери готовую дорожку: '+formatClock(coreSeconds*1000)+' на комплекс и до 30 сек. на финал.');
        return;
      }
      const cache=await open();
      await cache.put(entry,new Response(blob,{headers:{
        'Content-Type':'audio/mp4','X-Track-Name':encodeURIComponent(file.name)
      }}));
      setTrack(blob,file.name);
    }catch{
      status('Дорожку не удалось сохранить. Проверь, что выбран файл M4A.');
    }finally{
      URL.revokeObjectURL(url);
      input.disabled=remove.disabled=false;
    }
  });

  remove.addEventListener('click',async()=>{
    input.disabled=remove.disabled=true;
    try {
      await (await open()).delete(entry);
      setTrack(null);
    }catch{
      status('Не удалось удалить дорожку.');
    }finally{
      input.disabled=remove.disabled=false;
    }
  });

  if(!('caches' in window)){
    status('Этот браузер не поддерживает сохранение дорожки на устройстве.');
    return;
  }
  void open().then(cache=>cache.match(entry)).then(async response=>{
    if(response)setTrack(await response.blob(),decodeURIComponent(response.headers.get('X-Track-Name')||'M4A'));
  }).catch(()=>status('Не удалось загрузить сохранённую дорожку.')).finally(()=>{input.disabled=false;});
}
setupPersonalTrack();

function keepScreenOn(){
  if(wakeLock || wakeRequest || document.hidden || active?.timer?.mode!=='running')return;
  const request=navigator.wakeLock?.request('screen');
  if(!request)return;
  wakeRequest=request;
  request.then(lock=>{
    wakeRequest=null;
    if(active?.timer?.mode!=='running'||document.hidden){
      void lock.release().catch(()=>{});
      return;
    }
    wakeLock=lock;
    lock.addEventListener('release',()=>{if(wakeLock===lock)wakeLock=null;});
  }).catch(()=>{wakeRequest=null;});
}
function releaseScreen(){
  if(!wakeLock)return;
  const lock=wakeLock;
  wakeLock=null;
  void lock.release().catch(()=>{});
}
function showExercise(id){
  const next=exerciseFor(id)||null;
  el('exercise-content').hidden=!next;
  if(next===currentExercise)return;
  currentExercise=next;
  video.pause();
  if(video.hasAttribute('src')){
    video.removeAttribute('src');
    video.load();
  }
  exerciseFigure.hidden=true;
  illustration.removeAttribute('src');
  if(!next)return;
  text('muscles',[...new Set([...next.primary,...next.secondary])].map(key=>muscles[key]).join(', '));
  text('tip',next.tip);
  text('avoid',next.avoid);
  const clip=exerciseVideos[id];
  const hasFile=Boolean(clip?.file);
  const drawing=next.drawing||exerciseIllustrations[id];
  exerciseFigure.hidden=!drawing || hasFile;
  if(!exerciseFigure.hidden){
    illustration.src=drawing.file;
    illustration.alt=drawing.alt;
    el('exercise-phases').hidden=!drawing.phases;
  }
  video.hidden=!hasFile;
  videoSource.hidden=!clip?.url;
  text('video-status','Видео для этого упражнения ещё подбирается.');
  el('video-status').hidden=hasFile || Boolean(clip?.url) || !exerciseFigure.hidden;
  if(clip?.url){
    videoSource.href=clip.url;
    text('video-source',clip.credit);
  }
  if(hasFile){
    video.src=clip.file;
    video.setAttribute('aria-label','Видео техники · '+next.title);
    if(!reduced.matches)void video.play().catch(()=>{});
  }
}

function renderTimer(now){
  const timer=active.timer;
  const complete=timer?.mode==='complete';
  const {phases,rounds}=activeTimerProfile();
  const phase=phases[timer?.phase??0];
  const move=phase?exerciseFor(phase.id):null;
  const rest=phase?.kind==='rest';
  const remaining=!timer?phase.seconds*1000:timer.mode==='running'?timer.until-now:timer.remaining;
  el('timer').dataset.mode=rest?'rest':'work';
  let status=phase?.round?'Круг '+phase.round+' из '+rounds+' · ':'Финал · ';
  if(complete)status=isSuperset()?'Оба круга выполнены':'Два круга и планка выполнены';
  else if(!timer)status+= 'Готов к старту';
  else if(phase.betweenRounds)status='Отдых между кругами'+(timer.mode==='paused'?' · пауза':'');
  else status+= (rest?'Отдых':'Работа')+(timer.mode==='paused'?' · пауза':'');
  text('timer-status',status);
  text('timer-clock',complete?'0:00':formatClock(remaining));
  text('timer-next',rest?'Дальше · '+move.title:'');
  el('timer-seek').hidden=!timer||complete;
  el('timer-toggle').hidden=Boolean(complete);
  const duration=(phase?.seconds??1)*1000;
  el('timer-progress').max=duration;
  el('timer-progress').value=complete?duration:Math.min(duration,Math.max(0,duration-remaining));
  text('timer-toggle',!timer?'Запустить таймер':timer.mode==='paused'?'Продолжить таймер':'Пауза');
  if(isSuperset()){
    text('position',complete?'Суперсет с гирей':'Упражнение '+(phase.index+1)+' из '+supersetMoves.length);
    text('gear',move?.gear||'');
    text('dose',complete?'':supersetWork+' сек. на упражнение');
  }
  text('exercise-title',rest?'Отдых':complete?(isSuperset()?'Суперсет завершён':'Пресс выполнен'):move.title);
  showExercise(complete?null:phase.id);
  el('next').hidden=!complete;
}

function renderSession(focus=false){
  if(isSuperset()){
    el('timer').hidden=false;
    el('timer').setAttribute('aria-label','Таймер суперсета с гирей');
    text('next','Вернуться к плану');
    renderTimer(Date.now());
    if(focus){el('exercise-title').focus({preventScroll:true});resetScroll();}
    return;
  }
  const entries=plans[active.key];
  const item=entries[active.index];
  const done=active.finished;
  const core=item?.id==='core'&&!done;
  text('position',done?'Выполнено упражнений · '+entries.length:'Упражнение '+(active.index+1)+' из '+entries.length);
  text('gear',done?'':gearFor(item));
  text('dose',done?'':doseFor(item));
  el('timer').hidden=!core;
  el('timer').setAttribute('aria-label','Таймер пресса');
  if(core){
    renderTimer(Date.now());
  }else{
    text('exercise-title',done?'Тренировка завершена':titleFor(item));
    showExercise(done?null:item.id);
    el('next').hidden=false;
  }
  text('next',done?'Вернуться к плану':active.index===entries.length-1?'Завершить тренировку':
    core?'Продолжить тренировку':'Следующее упражнение');
  if(focus){
    el('exercise-title').focus({preventScroll:true});
    resetScroll();
  }
}

function tick(){
  if(session.hidden||active?.timer?.mode!=='running')return;
  const now=Date.now();
  const changed=updateTimer(active.timer,now,activeTimerProfile().phases);
  if(changed!==active.timer){
    active.timer=changed;
    if(changed.mode==='complete')releaseScreen();
    persist();
  }
  renderTimer(now);
}

function overviewScreen(){
  const wasSuperset=isSuperset();
  if(active?.timer?.mode==='running'){
    active.timer=pauseTimer(active.timer,Date.now(),activeTimerProfile().phases);
    persist();
  }
  releaseScreen();
  stopTimerAudio();
  showExercise(null);
  session.hidden=true;
  overview.hidden=false;
  active=null;
  renderOverview();
  if(wasSuperset){
    selectTimerTrack();
    el('superset-open').focus();
    return;
  }
  el('day-title').setAttribute('tabindex','-1');
  el('day-title').focus({preventScroll:true});
  resetScroll();
}

el('begin').addEventListener('click',()=>{
  active=recover(selected)||{key:selected.key,date:sessionDate(selected.date),index:0,timer:null};
  if(active.timer?.mode==='running')active.timer=updateTimer(active.timer,Date.now());
  if(active.timer?.mode==='running')active.timer=pauseTimer(active.timer,Date.now());
  persist();
  overview.hidden=true;
  session.hidden=false;
  renderSession(true);
});
el('reset-workout').addEventListener('click',()=>{
  if(belongsToDay(pageProgress,selected))pageProgress=null;
  if(belongsToDay(read(storeKey),selected))save(storeKey,null);
  renderOverview();
  el('begin').focus({preventScroll:true});
});
el('back').addEventListener('click',overviewScreen);
el('next').addEventListener('click',()=>{
  if(isSuperset()){
    if(active.timer?.mode==='complete')overviewScreen();
    return;
  }
  if(active.finished){overviewScreen();return;}
  if(plans[active.key][active.index].id==='core'&&active.timer?.mode!=='complete')return;
  if(active.index===plans[active.key].length-1) active.finished=true;
  else {active.index++;active.timer=null;}
  persist();
  renderSession(true);
});
el('timer-toggle').addEventListener('click',()=>{
  const now=Date.now();
  const {phases}=activeTimerProfile();
  const first=!active.timer;
  if(first)active.timer=beginTimer(now,phases);
  else if(active.timer.mode==='paused')active.timer=resumeTimer(active.timer,now);
  else active.timer=pauseTimer(active.timer,now,phases);
  if(active.timer.mode==='running'){
    startTimerAudio(active.timer,now);
    keepScreenOn();
  }else{
    stopTimerAudio();
    releaseScreen();
  }
  persist();
  renderTimer(now);
});

function seekTimer(delta){
  const timer=active?.timer;
  if(timer?.mode!=='running'&&timer?.mode!=='paused')return;
  const now=Date.now();
  const duration=activeTimerProfile().phases[timer.phase].seconds*1000;
  const running=timer.mode==='running';
  const remaining=running?Math.max(0,timer.until-now):timer.remaining;
  const next=delta<0?Math.min(duration,remaining-delta):Math.min(remaining,Math.max(1000,remaining-delta));
  if(next===remaining)return;
  if(running)timer.until=now+next;
  else timer.remaining=next;
  timerAudio.currentTime=timerAudioPosition(timer,now);
  persist();
  renderTimer(now);
}

el('timer-back-five').addEventListener('click',()=>seekTimer(-5000));
el('timer-forward-five').addEventListener('click',()=>seekTimer(5000));

text('superset-summary',supersetMoves.length+' упражнений · '+supersetRounds+' круга · '+formatClock(supersetSeconds*1000)+
  ' · '+supersetWork+' сек. работа / '+supersetRest+' сек. отдых · '+supersetRoundRest/60+' мин. между кругами');
el('superset-list').replaceChildren(...supersetMoves.map(move=>make('li','',move.title)));
el('superset-open').addEventListener('click',()=>{
  active={key:'superset',timer:null};
  selectTimerTrack();
  overview.hidden=true;
  session.hidden=false;
  renderSession(true);
});

el('calendar-start').value=startOptions.includes(read(settingsKey))?read(settingsKey):calendarTimes.workoutStart;
el('calendar-start').addEventListener('change',()=>{
  save(settingsKey,el('calendar-start').value);
  renderOverview();
});
el('calendar-export').addEventListener('click',()=>{
  const file=new Blob([makeCalendar(new Date(),el('calendar-start').value)],{type:'text/calendar;charset=utf-8'});
  const url=URL.createObjectURL(file);
  const link=document.createElement('a');
  link.href=url;
  link.download='План тренировок.ics';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
});
function updateDay(){
  const now=sessionDate(new Date());
  if(now===currentDate)return;
  currentDate=now;
  if(session.hidden)selected=newDay();
  if(!overview.hidden)renderOverview();
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)return;
  updateDay();
  tick();
  keepScreenOn();
});
window.addEventListener('pageshow',event=>{
  if(!event.persisted)return;
  if(isSuperset()){overviewScreen();return;}
  if(pageProgress?.exerciseId!=='core')return;
  pageProgress=null;
  if(active)active.timer=null;
  overviewScreen();
});
setInterval(tick,150);
setInterval(updateDay,30000);
selected=newDay();
renderOverview();
video.addEventListener('error',()=>{
  if(!video.hasAttribute('src'))return;
  video.hidden=true;
  text('video-status','Видео не загрузилось. Можно открыть запись по ссылке ниже.');
  el('video-status').hidden=false;
});
video.addEventListener('loadeddata',()=>{el('video-status').hidden=true;});
illustration.addEventListener('error',()=>{
  if(!illustration.hasAttribute('src'))return;
  exerciseFigure.hidden=true;
  if(videoSource.hidden){
    text('video-status','Иллюстрация не загрузилась.');
    el('video-status').hidden=false;
  }
});
if(location.protocol!=='file:'&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js',{type:'module'}).catch(()=>{});
