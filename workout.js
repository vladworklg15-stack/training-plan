export const weekDays = [
  ['mon','Пн','Понедельник'], ['tue','Вт','Вторник'], ['wed','Ср','Среда'],
  ['thu','Чт','Четверг'], ['fri','Пт','Пятница'], ['sat','Сб','Суббота'], ['sun','Вс','Воскресенье']
];

const set = (id,sets,reps,gear)=>({id,sets,reps,gear});
const cardio = (id,target,gear)=>({id,target,gear});
const abs = {id:'core'};
const weekendWalk = {...cardio('walk','Минимум 5 км','Беговая дорожка или прогулка на улице'),title:'Ходьба'};
export const plans = {
  mon:[set('goblet',3,'20'),set('kbRdlSquat',3,'20'),set('gobletLunge',3,'10–12 на ногу'),
    set('loadedCalf',3,'25 на ногу'),abs,set('pull',2,'10–12'),cardio('cycle','40 минут')],
  tue:[set('pull',2,'10–12'),set('floorPress',3,'25–30'),set('kbSingleRow',3,'20 на руку'),
    set('overhead',3,'20'),set('shrug',3,'50'),
    set('seatedCurl',2,'15 на руку'),set('kbBicepsCurl',3,'10–15','Гиря 16 кг'),set('pushdown',3,'20–25 на руку'),
    set('kbStandingPullover',3,'10–15'),set('kbOverheadExtension',3,'10–15'),
    set('kbHalo',3,'8 в каждую сторону'),cardio('walk','3–4 км')],
  wed:[abs,set('sideBend',3,'10–15 на сторону'),set('kbStandingPullover',3,'10–15'),
    set('kbBicepsCurl',3,'15–20','Гиря 16 кг'),set('roller',3,'3 подъёма и спуска','Кистевой роллер · груз 12 кг'),
    set('gripper',3,'25–30 на руку'),cardio('cycle','40 минут')],
  thu:[set('swing',3,'20'),set('split',3,'10–12 на ногу','Гиря 16 кг'),set('kbRdlSquat',3,'15'),
    set('goblet',3,'15'),set('loadedCalf',3,'25 на ногу'),set('overhead',3,'20'),set('shrug',3,'50'),set('pull',2,'10–12'),
    set('seatedCurl',3,'15 на руку'),set('kbBicepsCurl',3,'10–15','Гиря 16 кг'),cardio('walk','3–4 км')],
  fri:[abs,set('pull',2,'10–12'),set('overhead',3,'20'),set('kbSingleRow',3,'20 на руку'),
    set('shrug',3,'50'),set('hammer',3,'15'),set('pushdown',3,'20 на руку'),cardio('cycle','40 минут')],
  sat:[weekendWalk],sun:[weekendWalk]
};

export const coreMoves = [
  {id:'crunch',seconds:40}, {id:'cross',seconds:40}, {id:'legRaise',seconds:40},
  {id:'climber',seconds:60}, {id:'plank',seconds:120}
];
export const coreRounds = 2;
export const restSeconds = 12;
export const coreTrack = './press-mix-two-rounds.m4a';
export const intervals = [];
for(let round=1;round<=coreRounds;round++){
  for(const [index,movement] of coreMoves.entries()){
    if(intervals.length)intervals.push({id:movement.id,seconds:restSeconds,round,index,kind:'rest'});
    intervals.push({...movement,round,index,kind:'work'});
  }
}
export const coreSeconds = intervals.reduce((sum,phase)=>sum+phase.seconds,0);
export const formatClock = ms => {
  const seconds=Math.max(0,Math.ceil(ms/1000));
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
};

export function weekAt(now){
  const monday=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
  return weekDays.map(([key,short,label],index)=>{
    const date=new Date(monday);
    date.setDate(date.getDate()+index);
    return {key,short,label,date};
  });
}

export function sessionDate(date){
  return [date.getFullYear(),date.getMonth()+1,date.getDate()].join('-');
}

export function beginTimer(now,timeline=intervals){
  return {mode:'running',phase:0,until:now+timeline[0].seconds*1000,remaining:null};
}

export function updateTimer(timer,now,timeline=intervals){
  if(timer?.mode!=='running' || now<timer.until) return timer;
  let {phase,until}=timer;
  while(now>=until){
    phase++;
    if(phase>=timeline.length) return {mode:'complete',phase,until:null,remaining:0};
    until+=timeline[phase].seconds*1000;
  }
  return {...timer,phase,until};
}

export function pauseTimer(timer,now,timeline=intervals){
  const current=updateTimer(timer,now,timeline);
  if(current?.mode!=='running') return current;
  return {...current,mode:'paused',remaining:current.until-now,until:null};
}

export function resumeTimer(timer,now){
  if(timer?.mode!=='paused') return timer;
  return {...timer,mode:'running',until:now+timer.remaining,remaining:null};
}
