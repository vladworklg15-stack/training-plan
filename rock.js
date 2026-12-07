import {exercises} from './exercises.js?v=27';
import {supersetExercises} from './superset.js?v=27';
import {circuitIntervals,titanMoves,titanRest,titanRounds,titanWork} from './titan.js?v=36';

const row = {
  id:'rockRow',title:'Тяга гири в наклоне двумя руками',gear:'Гиря подходящего веса',
  primary:['lats','upperBack'],secondary:['biceps','forearms'],
  tip:'Возьми гирю за дужку обеими руками. Слегка согни колени, отведи таз назад и наклонись с ровной спиной. Потяни гирю к нижним рёбрам, ведя оба локтя назад. Опусти её под контролем.',
  avoid:'Не выпрямляй корпус во время тяги и не округляй спину. Следи, чтобы гиря двигалась по центру.',
  drawing:{file:'./technique-rock-row.jpg',alt:'В наклоне обе руки поднимают гирю к нижним рёбрам, положение корпуса сохраняется.',phases:true}
};

export const rockTitle = 'Rock Complex';
export const rockMoves = [
  row,
  supersetExercises.kbClean,
  exercises.swing,
  ...titanMoves.filter(move=>move.id!=='titanThruster')
];
export const rockExercises = Object.fromEntries(rockMoves.map(move=>[move.id,move]));
export const rockRounds = titanRounds;
export const rockWork = titanWork;
export const rockRest = titanRest;
export const rockIntervals = circuitIntervals(rockMoves,rockRounds,rockWork,rockRest);
export const rockSeconds = rockIntervals.reduce((sum,phase)=>sum+phase.seconds,0);
export const rockTrack = './rock-timer-shot-music.m4a';
