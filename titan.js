import {exercises} from './exercises.js?v=27';
import {supersetExercises} from './superset.js?v=27';

const thruster = {
  id:'titanThruster',title:'Присед с жимом гири двумя руками',gear:'Гиря подходящего веса',
  primary:['quads','glutes','delts'],secondary:['triceps','abs'],
  tip:'Держи гирю двумя руками у груди. Опустись в присед, затем выпрямись и выжми гирю над головой. Опусти её к груди перед следующим приседом.',
  avoid:'Не отрывай пятки в приседе и не прогибай поясницу при жиме. Держи гирю под контролем на обратном пути.',
  drawing:{file:'./technique-titan-thruster.jpg',alt:'Присед с гирей у груди и жим той же гири двумя руками над головой.',phases:true}
};
const pushup = {
  id:'titanPushup',title:'Узкие отжимания с опорой на гирю',gear:'Устойчивая гиря с плоским основанием или пол',
  primary:['chest','triceps'],secondary:['delts','abs'],
  tip:'Если гиря стоит устойчиво и обе руки удобно помещаются на дужке, возьмись за неё двумя руками. Из высокой планки опусти грудь к рукояти, направляя локти назад, затем выпрями руки. Если гиря качается, поставь ладони на пол.',
  avoid:'Не используй гирю, которая может опрокинуться. Не проваливай поясницу и не разводи локти в стороны.',
  drawing:{file:'./technique-titan-pushup.jpg',alt:'Обе руки на дужке устойчивой гири. При опускании локти идут назад, корпус остаётся прямым.',phases:true}
};

export const titanTitle = 'Титан-комплекс с гирей · Titan Complex';
export const titanMoves = [
  exercises.goblet,
  thruster,
  {...supersetExercises.kbBicepsCurl,gear:'Гиря подходящего веса'},
  exercises.kbOverheadExtension,
  exercises.kbStandingPullover,
  {...exercises.kbHalo,tip:'Держи гирю двумя руками, веди её вокруг головы и возвращай перед грудью. Меняй направление после каждого полного оборота.'},
  pushup
];
export const titanExercises = Object.fromEntries(titanMoves.map(move=>[move.id,move]));
export const titanRounds = 5;
export const titanWork = 15;
export const titanRest = 20;
export function circuitIntervals(moves,rounds,work,rest){
  const phases=[];
  for(let round=1;round<=rounds;round++){
    if(round>1)phases.push({id:moves[0].id,round,index:0,kind:'rest',betweenRounds:true,seconds:rest});
    for(const [index,move] of moves.entries()){
      phases.push({id:move.id,round,index,kind:'work',seconds:work});
    }
  }
  return phases;
}
export const titanIntervals = circuitIntervals(titanMoves,titanRounds,titanWork,titanRest);
export const titanSeconds = titanIntervals.reduce((sum,phase)=>sum+phase.seconds,0);
export const titanTrack = './titan-timer-shot-music.m4a';
