const key='training-doses-v1';
export function loadPlan(){
  try{return JSON.parse(localStorage.getItem(key))||{};}catch{return {};}
}
export function configure(panel,day,items,title,defaults,apply){
  panel.open=false;
  const form=panel.querySelector('form');
  const draft=loadPlan();
  const fields=[];
  form.replaceChildren();
  function stepper(parent,label,initial,max,range=false){
    const group=document.createElement('label');
    group.textContent=label;
    const row=document.createElement('span');
    const input=document.createElement('input');
    input.value=initial;
    input.inputMode='numeric';
    input.setAttribute('aria-label',parent.querySelector('legend').textContent+' · '+label);
    function parse(){
      const parts=input.value.trim().split(/[–-]/).map(Number);
      return parts.length<=(range?2:1)&&parts.every(n=>Number.isInteger(n)&&n>=1&&n<=max)&&parts[0]<=parts.at(-1)?parts:null;
    }
    const change=delta=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=delta>0?'+':'−';
      button.setAttribute('aria-label',(delta>0?'Увеличить ':'Уменьшить ')+input.getAttribute('aria-label'));
      button.onclick=()=>{
        const values=parse();
        if(values&&values.every(n=>n+delta>=1&&n+delta<=max)){
          input.value=values.map(n=>n+delta).join('–');
          input.setCustomValidity('');
        }
      };
      return button;
    };
    input.oninput=()=>input.setCustomValidity('');
    row.append(change(-1),input,change(1));
    group.append(row);
    parent.append(group);
    return ()=>{
      const values=parse();
      if(!values){
        input.setCustomValidity('Введи число от 1 до '+max+(range?' или диапазон по возрастанию':''));
        input.reportValidity();
        throw new RangeError();
      }
      return range?values.join('–'):values[0];
    };
  }
  function section(name){
    const group=document.createElement('fieldset');
    const legend=document.createElement('legend');
    legend.textContent=name;
    group.append(legend);
    form.append(group);
    return group;
  }
  draft[day.key]??={};
  for(const item of items.filter(item=>item.sets)){
    const group=section(title(item));
    const [,count,unit]=item.reps.match(/^([\d–-]+)(.*)$/);
    const sets=stepper(group,'Подходы',item.sets,30);
    const reps=stepper(group,'Повторы'+(item.id==='roller'?'':unit),count,999,true);
    fields.push(()=>draft[day.key][item.id]={sets:sets(),reps:reps()+unit});
  }
  const group=section('Круги комплексов · для всех дней');
  draft.rounds??={};
  for(const [id,[name,count]] of Object.entries(defaults)){
    const rounds=stepper(group,name,draft.rounds[id]??count,20);
    fields.push(()=>draft.rounds[id]=rounds());
  }
  const status=document.createElement('p');
  const button=(name,type)=>{
    const b=document.createElement('button');
    b.type=type;
    b.textContent=name;
    return b;
  };
  const reset=button('Вернуть исходные значения','button');
  reset.onclick=()=>{
    delete draft[day.key];
    delete draft.rounds;
    commit();
  };
  function commit(){
    try{localStorage.setItem(key,JSON.stringify(draft));}
    catch{status.textContent='Не удалось сохранить настройки на устройстве';return;}
    apply(draft);
    panel.querySelector('summary').focus();
  }
  form.onsubmit=e=>{
    e.preventDefault();
    try{fields.forEach(read=>read());}catch(error){if(error instanceof RangeError)return;throw error;}
    commit();
  };
  form.append(button('Сохранить','submit'),reset,status);
}
