import {configure,loadPlan} from './settings.js?v=45';
import {setupOffline} from './library.js?v=46';
let preferences=loadPlan();
import {exercises,muscles} from './exercises.js?v=27';
import {exerciseReferences} from './videos.js?v=24';
import {exerciseIllustrations} from './illustrations.js?v=26';
import {kettlebellAlternatives,kettlebellMedia,kettlebellVideos} from './kettlebells.js?v=26';
import {calendarTimes,makeCalendar,schedule,startOptions} from './schedule.js?v=44';
import {beginTimer,coreMoves,coreRounds,coreSeconds,coreTrack,formatClock,intervals,pauseTimer,plans,restSeconds,resumeTimer,sessionDate,updateTimer,weekAt} from './workout.js?v=44';
import {supersetExercises,supersetIntervals,supersetMoves,supersetRest,supersetRoundRest,supersetRounds,supersetTrack,supersetWork} from './superset.js?v=27';
import {titanExercises,titanIntervals,titanMoves,titanRest,titanRounds,titanTitle,titanTrack,titanWork} from './titan.js?v=40';
import {rockExercises,rockIntervals,rockMoves,rockRest,rockRounds,rockTitle,rockTrack,rockWork} from './rock.js?v=40';

const el=id=>document.getElementById(id);
const overview=el('overview'), session=el('session');
const exerciseSource=el('video-source');
const exerciseFigure=el('exercise-figure'), illustration=el('exercise-illustration');
const kettlebellLibrary=el('kettlebell-library'), kettlebellPlayer=el('kettlebell-video');
const dateFormat=new Intl.DateTimeFormat('ru-RU',{weekday:'long',day:'numeric',month:'long'});
const storeKey='training-week-in-progress-v1';
const settingsKey='training-week-calendar-start';
const legacyPlans={
  mon:['goblet','rdl','gobletLunge','calf','core'],
  tue:['pull','floorPress','row','curl','pushdown','cycle'],
  wed:['core','roller','gripper','walk'],
  thu:['split','kickRdl','bridge','bentCalf'],
  fri:['pull','overhead','row','pushup','shrug','hammer','pushdown','cycle'],
  sat:['walk'],sun:['walk']
};
const replacements={rdl:'kbRdlSquat',calf:'loadedCalf',row:'kbSingleRow',curl:'seatedCurl',
  kickRdl:'kbRdlSquat',bridge:'goblet',bentCalf:'loadedCalf'};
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
let personalTrackUrl=null;
let audioRequest=0;
const defaults={core:['Пресс',coreRounds],superset:['Суперсет с гирей',supersetRounds],titan:[titanTitle,titanRounds],rock:[rockTitle,rockRounds]};
function timerProfile(source,id){
  const count=defaults[id][1];
  const rounds=preferences.rounds?.[id]??count;
  let trackSeconds=0;
  const offsets=new Map();
  for(const phase of source){
    offsets.set(phase,trackSeconds);
    trackSeconds+=phase.seconds;
  }
  // Keep the recorded final round and its ending. Loop earlier work for extra rounds.
  const phases=[],starts=[];
  let seconds=0;
  for(let round=1;round<=rounds;round++){
    const original=round===rounds?count:Math.min(round,count-1);
    const block=source.filter(phase=>phase.round===original);
    if(round===1&&block[0].kind==='rest')block.shift();
    if(round>1&&block[0].kind==='work')block.unshift(source.find(phase=>phase.round===2));
    for(const phase of block){
      starts.push(offsets.get(phase));
      phases.push({...phase,round});
      seconds+=phase.seconds;
    }
  }
  return {phases,rounds,starts,seconds,trackSeconds};
}
let coreTimer,kettlebellTimer,coreSummary;
const circuits={
  titan:{moves:titanMoves,exercises:titanExercises,
    title:titanTitle,track:titanTrack,work:titanWork,rest:titanRest,completion:'Titan Complex завершён'},
  rock:{moves:rockMoves,exercises:rockExercises,
    title:rockTitle,track:rockTrack,work:rockWork,rest:rockRest,completion:'Rock Complex завершён'}
};
function roundLabel(n){return n+(n===1?' круг':n>=2&&n<=4?' круга':' кругов');}
function refreshProfiles(){
  coreTimer=timerProfile(intervals,'core');
  kettlebellTimer=timerProfile(supersetIntervals,'superset');
  circuits.titan.timer=timerProfile(titanIntervals,'titan');
  circuits.rock.timer=timerProfile(rockIntervals,'rock');
  coreSummary=roundLabel(coreTimer.rounds)+' · '+formatClock(coreTimer.seconds*1000);
  text('core-summary',coreSummary+' · планка 2:00 в каждом круге · отдых '+restSeconds+' сек.');
  text('superset-summary',supersetMoves.length+' упражнений · '+roundLabel(kettlebellTimer.rounds)+' · '+formatClock(kettlebellTimer.seconds*1000)+
    ' · '+supersetWork+' сек. работа / '+supersetRest+' сек. отдых'+(kettlebellTimer.rounds>1?' · '+supersetRoundRest/60+' мин. между кругами':''));
  for(const [key,circuit] of Object.entries(circuits)){
    text(key+'-summary',circuit.moves.length+' упражнений · '+roundLabel(circuit.timer.rounds)+' · '+formatClock(circuit.timer.seconds*1000)+
      ' · '+circuit.work+' сек. на упражнение'+(circuit.timer.rounds>1?' · '+circuit.rest+' сек. отдыха между кругами':''));
  }
}
const activeCircuit=()=>circuits[active?.key];
const isSuperset=()=>active?.key==='superset';
const isStandalone=()=>isSuperset()||Boolean(activeCircuit())||active?.key==='standalone-core';
const isCore=()=>active?.key==='standalone-core'||(!active?.finished&&plans[active?.key]?.[active.index]?.id==='core');
const activeTimerProfile=()=>isSuperset()?kettlebellTimer:activeCircuit()?.timer||coreTimer;
const exerciseFor=id=>activeCircuit()?.exercises[id]||supersetExercises[id]||exercises[id];
let wakeLock=null;
let wakeRequest=null;
let currentDate=sessionDate(new Date());
let kettlebellOpener=null;
let lastKettlebell=kettlebellVideos[0];

function resetScroll(){window.scrollTo(0,0);}

function titleFor(item){return item.id==='core'?'Комплекс на пресс':item.title||exerciseFor(item.id).title;}
function gearFor(item){return item.id==='core'?'Коврик':item.gear||exerciseFor(item.id).gear;}
function doseFor(item){
  if(item.id==='core') return coreSummary;
  if(item.target)return item.target;
  return item.sets+' × '+item.reps;
}
function text(id,value) {
  if(el(id).textContent!==value)el(id).textContent=value;
}
function workoutFor(day){return plans[day.key].map(item=>({...item,...preferences[day.key]?.[item.id]}));}
function belongsToDay(progress,day){
  return progress?.date===sessionDate(day.date)&&progress.key===day.key;
}
function recover(day){
  const value=belongsToDay(pageProgress,day)?pageProgress:read(storeKey);
  if(!belongsToDay(value,day) ||
    !Number.isInteger(value.index) || value.index<0) return null;
  const id=value.exerciseId||legacyPlans[day.key][value.index];
  const index=workoutFor(day).findIndex(item=>item.id===(replacements[id]||id));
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
function coreListItems(){
  return coreMoves.map(move=>make('li','',exercises[move.id].title+' · '+formatClock(move.seconds*1000)));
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
  configure(el('preferences'),selected,entries,titleFor,defaults,next=>{
    if(coreTimer.rounds!==(next.rounds?.core??coreRounds)&&pageProgress?.timer)pageProgress=null;
    preferences=next;
    refreshProfiles();
    renderOverview();
  });
  el('day-plan').replaceChildren(...entries.map(item=>{
    const row=make('article','plan-row');
    const heading=make('div');
    heading.append(make('h2','',titleFor(item)),make('p','plan-dose',doseFor(item)));
    row.append(heading,make('p','muted',gearFor(item)));
    if(item.id==='core'){
      const list=make('ol','core-list');
      list.append(...coreListItems());
      row.append(list,make('p','muted','Отдых между упражнениями · '+restSeconds+' сек.'));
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
text('kettlebell-open','Все '+kettlebellVideos.length+' видео');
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
  if(isStandalone())return;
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
  return activeCircuit()?.track||personalTrackUrl||coreTrack;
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
  exerciseFigure.hidden=true;
  illustration.removeAttribute('src');
  if(!next)return;
  text('muscles',[...new Set([...next.primary,...next.secondary])].map(key=>muscles[key]).join(', '));
  text('tip',next.tip);
  text('avoid',next.avoid);
  const reference=exerciseReferences[id];
  const drawing=next.drawing||exerciseIllustrations[id];
  exerciseFigure.hidden=!drawing;
  if(!exerciseFigure.hidden){
    illustration.src=drawing.file;
    illustration.alt=drawing.alt;
    el('exercise-phases').hidden=!drawing.phases;
  }
  exerciseSource.hidden=!reference;
  text('video-status','Иллюстрация для этого упражнения ещё подбирается.');
  el('video-status').hidden=Boolean(drawing||reference);
  if(reference){
    exerciseSource.href=reference.url;
    text('video-source',reference.credit);
  }
}

function renderTimer(now){
  const circuit=activeCircuit();
  const timer=active.timer;
  const complete=timer?.mode==='complete';
  const {phases,rounds}=activeTimerProfile();
  const phase=phases[timer?.phase??0];
  const move=phase?exerciseFor(phase.id):null;
  const rest=phase?.kind==='rest';
  const remaining=!timer?phase.seconds*1000:timer.mode==='running'?timer.until-now:timer.remaining;
  el('timer').dataset.mode=rest?'rest':'work';
  let status=phase?'Круг '+phase.round+' из '+rounds+' · ':'';
  if(complete)status=rounds===1?'Круг выполнен':'Выполнено кругов · '+rounds;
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
  const moves=isSuperset()?supersetMoves:circuit?.moves||coreMoves;
  const title=isSuperset()?'Суперсет с гирей':circuit?.title||'Комплекс на пресс';
  text('position',complete?title:'Упражнение '+(phase.index+1)+' из '+moves.length);
  text('gear',move?.gear||'');
  const workTime=isSuperset()?supersetWork+' сек.':circuit?circuit.work+' сек.':formatClock(moves[phase?.index]?.seconds*1000);
  text('dose',complete?'':workTime+' на упражнение');
  text('exercise-title',rest?'Отдых':complete?(isSuperset()?'Суперсет завершён':circuit?.completion||'Пресс выполнен'):move.title);
  showExercise(complete?null:phase.id);
  el('previous').disabled=!complete&&phase.round===1&&phase.index===0&&(isStandalone()||active.index===0);
  const lastWork=phase?.kind==='work'&&timer?.phase===phases.length-1;
  text('next',complete&&isStandalone()?'К плану':lastWork?'Завершить':'Вперёд');
}

function renderSession(focus=false){
  if(isStandalone()||isCore()){
    selectTimerTrack();
    el('timer').hidden=false;
    const circuit=activeCircuit();
    el('timer').setAttribute('aria-label',isSuperset()?'Таймер суперсета с гирей':circuit?'Таймер · '+circuit.title:'Таймер пресса');
    renderTimer(Date.now());
    if(focus){el('exercise-title').focus({preventScroll:true});resetScroll();}
    return;
  }
  const entries=workoutFor(active);
  const item=entries[active.index];
  const done=active.finished;
  text('position',done?'Выполнено упражнений · '+entries.length:'Упражнение '+(active.index+1)+' из '+entries.length);
  text('gear',done?'':gearFor(item));
  text('dose',done?'':doseFor(item));
  el('timer').hidden=true;
  text('exercise-title',done?'Тренировка завершена':titleFor(item));
  showExercise(done?null:item.id);
  el('previous').disabled=!done&&active.index===0;
  text('next',done?'К плану':active.index===entries.length-1?'Завершить':'Вперёд');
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
    const profile=activeTimerProfile();
    const previous=active.timer.phase;
    const next=changed.mode==='complete'?profile.trackSeconds:profile.starts[changed.phase];
    if(next!==profile.starts[previous]+profile.phases[previous].seconds&&!timerAudio.paused){
      timerAudio.currentTime=changed.mode==='complete'?next:timerAudioPosition(changed,now);
    }
    active.timer=changed;
    if(changed.mode==='complete')releaseScreen();
    persist();
  }
  renderTimer(now);
}

function overviewScreen(){
  const opener=activeCircuit()?active.key+'-open':isSuperset()?'superset-open':isStandalone()?'core-open':null;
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
  if(opener){
    selectTimerTrack();
    el(opener).focus();
    return;
  }
  el('day-title').setAttribute('tabindex','-1');
  el('day-title').focus({preventScroll:true});
  resetScroll();
}

el('begin').addEventListener('click',()=>{
  active=recover(selected)||{key:selected.key,date:sessionDate(selected.date),index:0,timer:null};
  if(active.timer?.mode==='running')active.timer=updateTimer(active.timer,Date.now(),activeTimerProfile().phases);
  if(active.timer?.mode==='running')active.timer=pauseTimer(active.timer,Date.now(),activeTimerProfile().phases);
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

function changeDailyExercise(delta){
  stopTimerAudio();
  releaseScreen();
  if(active.finished){
    active.finished=false;
  }else if(active.index+delta===plans[active.key].length){
    active.finished=true;
  }else{
    active.index+=delta;
  }
  active.timer=null;
  persist();
  renderSession(true);
}

function moveTimedExercise(delta){
  const now=Date.now();
  const {phases,starts}=activeTimerProfile();
  const timer=updateTimer(active.timer,now,phases);
  const current=timer?.phase??0;
  let phase=delta>0&&phases[current]?.kind==='rest'?current:current+delta;
  while(phases[phase]?.kind==='rest')phase+=delta;
  if(phase<0){
    if(!isStandalone()&&active.index>0)changeDailyExercise(-1);
    return;
  }
  const running=timer?.mode==='running';
  if(phase>=phases.length){
    active.timer={mode:'complete',phase:phases.length,until:null,remaining:0};
    releaseScreen();
    if(running)timerAudio.currentTime=activeTimerProfile().trackSeconds;
  }else{
    const duration=phases[phase].seconds*1000;
    active.timer=running
      ? {mode:'running',phase,until:now+duration,remaining:null}
      : {mode:'paused',phase,until:null,remaining:duration};
    if(running)timerAudio.currentTime=timerAudioPosition(active.timer,now);
    else stopTimerAudio();
  }
  persist();
  renderSession(true);
}

el('next').addEventListener('click',()=>{
  if(active.finished){overviewScreen();return;}
  if(isCore()||isStandalone()){
    if(active.timer?.mode!=='complete'){moveTimedExercise(1);return;}
    if(isStandalone()){overviewScreen();return;}
  }
  changeDailyExercise(1);
});
el('previous').addEventListener('click',()=>{
  if(isCore()||isStandalone())moveTimedExercise(-1);
  else if(active.finished||active.index>0)changeDailyExercise(-1);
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

refreshProfiles();
function openStandalone(key){
  active={key,timer:null};
  overview.hidden=true;
  session.hidden=false;
  renderSession(true);
}
el('superset-open').addEventListener('click',()=>openStandalone('superset'));
el('core-open').addEventListener('click',()=>openStandalone('standalone-core'));
for(const [key,circuit] of Object.entries(circuits)){
  el(key+'-open').addEventListener('click',()=>openStandalone(key));
}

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
  if(isStandalone()){overviewScreen();return;}
  if(pageProgress?.exerciseId!=='core')return;
  pageProgress=null;
  if(active)active.timer=null;
  overviewScreen();
});
setInterval(tick,150);
setInterval(updateDay,30000);
selected=newDay();
renderOverview();
illustration.addEventListener('error',()=>{
  if(!illustration.hasAttribute('src'))return;
  exerciseFigure.hidden=true;
  if(exerciseSource.hidden){
    text('video-status','Иллюстрация не загрузилась.');
    el('video-status').hidden=false;
  }
});
setupOffline();
