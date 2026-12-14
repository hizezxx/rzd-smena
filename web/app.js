import {enterSection, moveMark, openDialog} from './motion.js';
import {request} from './api.js';
import {countMarks, dayKey, shiftDay, escapeHTML as esc, fillRemaining, toCSV} from './domain.mjs';
import {journal, totals, rows, summary} from './templates.js';
import {icon as i} from './icons.js';

const $ = selector => document.querySelector(selector);
const view = $('#view'), modal = $('#modal'), group = $('#group');
const today = dayKey();
const s = {
  day: new Date().getDay() === 0 ? shiftDay(today,-1) : today,
  group: 1, index: 0, page: 'journal', from: shiftDay(today,-13), to: today,
  students: [], lessons: [], marks: new Map(), undo: [], search: '', filter: '',
  version: 0, dirty: false, saving: false, byMiss:false
};
let noticeTimer, generation=0;
$('#journal').insertAdjacentHTML('afterbegin',i('notebook-tabs'));
$('#summary').insertAdjacentHTML('afterbegin',i('chart-no-axes-column'));
$('#group-prefix').innerHTML=i('users-round');
group.insertAdjacentHTML('afterend',i('chevron-down',16));

function announce(text) {
  const box=$('#notice');
  clearTimeout(noticeTimer);
  box.textContent = text;
  noticeTimer = setTimeout(()=>box.textContent='',3600);
}
function displayError(error, retry) {
  view.innerHTML = `<section role="alert" class="paper message">${i('triangle-alert',36)}
    <h1>Не удалось загрузить данные</h1><p>${esc(error.message)}</p>
    <button class="primary" id="retry">${i('rotate-ccw')}Повторить</button></section>`;
  $('#retry').onclick=retry;
}
function confirmDiscard() {
  if (!s.dirty) return Promise.resolve(true);
  return new Promise(resolve=>{
    modal.innerHTML = `<h2 id="modal-title">Покинуть ведомость?</h2>
      <p>В этой паре есть несохранённые отметки. При переходе они будут потеряны.</p>
      <div class="modal-actions"><button class="plain" id="stay" autofocus>Остаться</button>
      <button class="danger" id="leave">Выйти без сохранения</button></div>`;
    modal.returnValue='';
    $('#stay').onclick=()=>modal.close();
    $('#leave').onclick=()=>modal.close('leave');
    modal.onclose=()=>resolve(modal.returnValue==='leave');
    modal.showModal();
    openDialog(modal);
  });
}

// В области графика умещается целое число дат даже на узком экране.
const plotSize = new ResizeObserver(entries=>{
  for (const {target, contentRect} of entries) {
    const slots=Math.max(1,Math.floor(contentRect.width/48));
    target.style.setProperty('--slots',slots);
    const more=target.children.length>slots;
    target.nextElementSibling.textContent=(more?'Листайте график по горизонтали. ':'')+
      'Выберите дату, чтобы открыть журнал.';
  }
});

async function load(patch={}) {
  if (s.saving || !await confirmDiscard()) return;
  const token=++generation;
  const direction=patch.index<s.index || patch.day<s.day || (patch.page==='journal' && s.page==='summary') ? -1:1;
  Object.assign(s, {dirty:false, undo:[], search:'',filter:''}, patch);
  group.value=String(s.group);
  for(const name of ['journal','summary']) {
    if(name===s.page) $('#'+name).setAttribute('aria-current','page');
    else $('#'+name).removeAttribute('aria-current');
  }
  $('#notice').textContent='';
  $('.skip').textContent=s.page==='journal'?'К ведомости':'К сводке';
  document.title=`Перекличка · ${s.page==='journal'?'Журнал':'Сводка'} · ${group.selectedOptions[0].textContent}`;
  plotSize.disconnect();
  view.innerHTML='<div class="message" role="status">Загружаем данные…</div>';
  try {
    if (s.page==='summary') {
      const report=await request('summary',{group:s.group,from:s.from,to:s.to});
      if (token!==generation) return;
      s.report=report;
      view.innerHTML=summary(s);
      if ($('.plot')) plotSize.observe($('.plot'));
    } else {
      const [students,lessons]=await Promise.all([
        request('students',{group:s.group}),request('schedule',{group:s.group,date:s.day})
      ]);
      if(token!==generation) return;
      s.students=students;
      s.lessons=lessons;
      if(!lessons[s.index]) s.index=0;
      const data=lessons.length ? await request('attendance',{lesson:lessons[s.index].id}) : {marks:[],version:0};
      if(token!==generation) return;
      s.marks=new Map(data.marks.map(m=>[m.student_id,m]));
      s.version=data.version;
      view.innerHTML=journal(s);
      if(lessons.length) updateSheet();
    }
    window.scrollTo(0,0);
    enterSection(s.page,direction);
  } catch(error) {
    if(token===generation) displayError(error,()=>load());
  }
}
function updateRows() {
  $('#roster').innerHTML=rows(s);
  $('#visible-count').textContent=$('#roster').querySelectorAll('.person').length;
}
function updateSheet() {
  $('#filter').value=s.filter;
  $('#search').value=s.search;
  $('#totals').innerHTML=totals(s);
  $('#save-error').replaceChildren();
  $('#fill').disabled=s.marks.size===s.students.length || s.saving;
  $('#undo').disabled=!s.undo.length || s.saving;
  $('#save').disabled=!s.dirty || s.saving;
  $('#save').classList.toggle('saved', Boolean(!s.dirty && s.version));
  $('#save').innerHTML=s.saving?'Сохранение…':!s.dirty&&s.version?i('circle-check')+'Сохранено':i('save')+'Сохранить';
  updateRows();
}
function change(next, focus) {
  if(s.saving) return;
  s.undo.push(s.marks);
  s.marks=next;
  s.dirty=true;
  updateSheet();
  if(focus) $(focus)?.focus({preventScroll:true});
}
function apply(id, status, reason='') {
  const next=new Map(s.marks);
  const before=$(`[data-id="${id}"][aria-pressed=true]`)?.getBoundingClientRect();
  next.set(id,{student_id:id,status,reason});
  const target=`[data-id="${id}"][data-mark="${status}"]`;
  change(next,target);
  moveMark(before,$(target));
}
function editReason(id) {
  const student=s.students.find(p=>p.id===id);
  const old=s.marks.get(id)?.reason||'';
  modal.innerHTML=`<form id="reason-form" novalidate>
    <div class="dialog-heading"><h2 id="modal-title">Причина отсутствия</h2>
    <button type="button" class="square" id="close" aria-label="Закрыть">${i('x',20)}</button></div>
    <p>${esc(student.name)} · ${esc(group.selectedOptions[0].textContent)}</p>
    <label for="reason">Уважительная причина</label>
    <textarea id="reason" autofocus required maxlength="120" rows="3" placeholder="Например, участие в олимпиаде" aria-describedby="reason-error">${esc(old)}</textarea>
    <div class="reason-help"><span id="reason-error" role="alert"></span><span id="counter">${old.length} / 120</span></div>
    <div class="modal-actions"><button class="plain" type="button" id="cancel">Отмена</button>
    <button class="primary" type="submit">Применить</button></div></form>`;
  modal.onclose=null;
  $('#close').onclick=$('#cancel').onclick=()=>modal.close();
  const field=$('#reason');
  field.oninput=()=>{
    $('#counter').textContent=field.value.length+' / 120';
    field.removeAttribute('aria-invalid');
    $('#reason-error').textContent='';
  };
  $('#reason-form').onsubmit=e=>{
    e.preventDefault();
    const reason=field.value.trim();
    if(!reason || reason.length>120) {
      field.setAttribute('aria-invalid','true');
      $('#reason-error').textContent='Укажите причину от 1 до 120 символов.';
      field.focus();
      return;
    }
    modal.close();
    if(reason!==old) apply(id,'excused',reason);
  };
  modal.showModal();
  openDialog(modal);
}
async function save() {
  if(s.saving || !s.dirty) return;
  if(countMarks(s.students,s.marks).none) {
    s.filter='none'; s.search=''; updateSheet();
    $('#save-error').textContent='Заполните оставшиеся строки. Показаны студенты без отметки.';
    $('.tools').scrollIntoView({block:'center'});
    return;
  }
  s.saving=true;
  $('.sheet').inert=true;
  updateSheet();
  let error;
  try {
    const data=await request('attendance',{lesson:s.lessons[s.index].id},
      {version:s.version,marks:Array.from(s.marks.values())});
    s.version=data.version;
    s.dirty=false; s.undo=[];
    announce('Ведомость сохранена');
  } catch(e) {error=e;}
  finally {
    s.saving=false;
    $('.sheet').inert=false;
    updateSheet();
  }
  if(error){
    const target=$('#save-error');
    target.textContent=error.message+' Ваши правки остались на экране. ';
    if(error.code===409) target.insertAdjacentHTML('beforeend','<button class="link" data-action="reload">Загрузить новую версию</button>');
    target.scrollIntoView({block:'center'});
  }
}

function download() {
  const name=group.selectedOptions[0].textContent;
  const csv=toCSV(s.report.students,name,s.from,s.to);
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  link.download=`${name}_${s.from}_${s.to}.csv`;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),2000);
}
function changeDay(day) {
  if (day>='2000-01-01' && day<='2099-12-31') return load({day,index:0,page:'journal'});
  announce('Выберите дату с 2000 по 2099 год.');
}
const actions={
  prev:()=>changeDay(shiftDay(s.day,-1)), next:()=>changeDay(shiftDay(s.day,1)),
  today:()=>changeDay(dayKey()), back:()=>load({page:'journal'}), reload:()=>load(),
  save, export:download,
  fill:()=>{
    const next=fillRemaining(s.students,s.marks);
    const added=next.size-s.marks.size;
    s.filter='';s.search='';change(next);
    announce(`Добавлено отметок «На месте» — ${added}. Сохраните ведомость.`);
  },
  undo:()=>{
    if(!s.undo.length) return;
    s.marks=s.undo.pop();
    s.dirty=s.undo.length>0;
    s.filter='';s.search='';updateSheet();
    announce('Последнее изменение отменено');
  },
  clear:()=>{s.filter='';s.search=''; updateSheet();$('#search').focus();},
  sort:()=>{
    s.byMiss=!s.byMiss;
    const template=document.createElement('template');
    template.innerHTML=summary(s);
    $('.breakdown').replaceWith(template.content.querySelector('.breakdown'));
    $('[data-action="sort"]').focus({preventScroll:true});
  }
};
view.addEventListener('click',e=>{
  const button=e.target.closest('button');
  if(!button || button.disabled || s.saving) return;
  const d=button.dataset;
  if(d.action) actions[d.action]();
  if(d.lesson!==undefined && +d.lesson!==s.index) load({index:+d.lesson});
  if(d.mark) {
    if(d.mark==='excused') editReason(+d.id);
    else if(s.marks.get(+d.id)?.status!==d.mark) apply(+d.id,d.mark);
  }
  if(d.edit) editReason(+d.edit);
  if(d.status) {
    s.filter=s.filter===d.status?'':d.status; updateSheet();
    $(`[data-status="${d.status}"]`).focus({preventScroll:true});
  }
  if(d.days) load({from:shiftDay(dayKey(),1-Number(d.days)),to:dayKey()});
  if(d.day) changeDay(d.day);
});
view.addEventListener('input',e=>{
  if(e.target.id==='search'){s.search=e.target.value; updateRows();}
  if(e.target.closest('#period')) {
    const pending=$('#from').value!==s.from || $('#to').value!==s.to;
    $('[data-action="export"]').disabled=pending || !s.report.lessons;
    $('#period-error').textContent=pending?'Нажмите «Показать», чтобы применить новый период.':'';
  }
});
view.addEventListener('change',e=>{
  if(e.target.id==='day'){
    const value=e.target.value; e.target.value=s.day;
    if(value && value!==s.day) changeDay(value);
  }
  if(e.target.id==='filter'){s.filter=e.target.value; updateSheet();}
});
view.addEventListener('submit',e=>{
  if(e.target.id!=='period') return;
  e.preventDefault();
  const from=$('#from').value,to=$('#to').value;
  if(from>to) {$('#period-error').textContent='Дата начала должна быть не позже даты окончания.';return;}
  load({from,to});
});
group.onchange=()=>{
  const number=Number(group.value);
  group.value=String(s.group);
  if(number!==s.group) load({group:number,index:0});
};
for(const key of ['journal','summary']) $('#'+key).onclick=()=>{if(s.page!==key && !group.disabled) load({page:key});};
window.addEventListener('beforeunload',event=>{
  if(s.dirty){event.preventDefault();event.returnValue=true;}
});
async function start() {
  try {
    const groups=await request('groups');
    group.replaceChildren(...groups.map(a=>new Option(a.name,String(a.id))));
    group.disabled=false;
    await load({group:groups[0].id});
  } catch(error) {displayError(error,start);}
}
start();
