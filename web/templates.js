import {icon as i} from './icons.js';
import {statuses, labels, escapeHTML as esc, dayKey, countMarks, matches, attendanceRate} from './domain.mjs';

export const dateText = day => new Date(day+'T12:00:00').toLocaleDateString('ru-RU', {day:'numeric', month:'long',year:'numeric'}).replace(' г.','');
const word = (n,one,two,many) => n%100>=11 && n%100<=14 ? many : n%10===1 ? one : [2,3,4].includes(n%10) ? two : many;
function dayPicker(day) {
  return `<div class="date-tools">
    <button class="plain today" data-action="today" ${day===dayKey()?'disabled':''}>Сегодня</button>
    <div class="date-field">
      <button data-action="prev" aria-label="Предыдущий день">${i('chevron-left')}</button>
      <label class="picker">${i('calendar-days')}${dateText(day)}
        <input aria-label="Дата занятия" id="day" type="date" min="2000-01-01" max="2099-12-31" value="${day}"></label>
      <button data-action="next" aria-label="Следующий день">${i('chevron-right')}</button>
    </div></div>`;
}
const timePlace = lesson => `<span>${i('clock-3',16)}${lesson.start}–${lesson.end}</span><span>${i('map-pin',16)}Ауд. ${esc(lesson.room)}</span>`;
export function journal(s) {
  const title = `<div class="title"><h1>Журнал посещаемости</h1>${dayPicker(s.day)}</div>`;
  if (!s.lessons.length) return title + `<section class="paper message">${i('calendar-x-2',40)}
    <h2>В этот день занятий нет</h2><p>Выберите другую дату в календаре или перейдите к следующему дню.</p>
    <button class="primary" data-action="next">Следующий день ${i('arrow-right')}</button></section>`;
  const l = s.lessons[s.index];
  const weekday = new Date(s.day+'T12:00:00').toLocaleDateString('ru-RU',{weekday:'long'});
  return title + `<div class="columns">
    <aside aria-label="Занятия и итоги">
     <section class="paper lessons">
      <div class="side-heading"><h2>Расписание</h2><span>${weekday}</span></div>
      <div class="lesson-list">${s.lessons.map((a,n)=>`<button data-lesson="${n}" aria-pressed="${s.index===n}">
        <span class="slot">${String(a.number).padStart(2,'0')}</span><span><span class="lesson-time">${a.start}–${a.end}</span>
        <span class="subject">${esc(a.subject)}</span></span></button>`).join('')}</div>
     </section>
     <section class="paper attendance" id="totals" aria-label="Фильтр по отметкам"></section>
    </aside>
    <section class="paper sheet" aria-label="Ведомость">
      <div class="lesson-title"><div><h2>${esc(l.subject)}</h2>
      <div class="meta">${timePlace(l)}<span>${i('book-open',16)}${esc(l.teacher)}</span></div></div>
      <div class="actions"><button id="undo" data-action="undo" class="plain square" title="Отменить последнее изменение" aria-label="Отменить последнее изменение">${i('undo-2')}</button>
      <button class="primary" data-action="save" id="save">Сохранить</button></div></div>
      <div class="tools">
       <label class="search">${i('search')}<input type="search" autocomplete="off" id="search" aria-label="Поиск студента" placeholder="Поиск по фамилии" value="${esc(s.search)}"></label>
       <label class="filter">${i('list-filter',18)}<select id="filter" aria-label="Фильтр по отметке"><option value="">Все отметки</option>
       ${Object.entries(labels).map(([v,label])=>`<option value="${v}">${label}</option>`).join('')}</select>${i('chevron-down',16)}</label>
       <button class="plain fill" id="fill" data-action="fill">${i('check-check')}Остальные на месте</button>
      </div>
      <div id="save-error" role="alert"></div>
      <div class="list-head"><span>Студенты <span id="visible-count"></span></span><span>Отметка</span></div>
      <div id="roster"></div>
    </section>
  </div>`;
}

export function totals(s) {
  const counts=countMarks(s.students,s.marks);
  const a=s.students.length-counts.none;
  const marks=s.students.map(p=>`<span class="${s.marks.get(p.id)?.status||'none'}" title="${esc(p.name)}"></span>`).join('');
  return `<div class="side-heading"><h2>Итог пары</h2><span>${a} из ${s.students.length}</span></div>
    <div class="track" aria-hidden="true">${marks}</div>
    <div class="legend">${Object.entries(labels).map(([key,label])=>`<button data-count="${counts[key]}" data-status="${key}" aria-pressed="${s.filter===key}"><span class="dot ${key}">${i(statuses[key]?.[1]||'circle-dashed',16)}</span>${label}<b>${counts[key]}</b></button>`).join('')}</div>`;
}
export function rows(s) {
  return s.students.map(({id,name},n) => {
    if (!matches({id,name},s.marks,s.search,s.filter)) return '';
    const mark=s.marks.get(id);
    return `<div class="person" data-person="${id}">
     <div class="who"><span class="number">${String(n+1).padStart(2,'0')}</span><div><strong>${esc(name)}</strong>
     ${mark?.reason ? `<button class="reason" title="Изменить причину" data-edit="${id}">${i('pen-line',13)}${esc(mark.reason)}</button>`:''}</div></div>
     <div class="choices" role="group" aria-label="${esc(name)}">
     ${Object.entries(statuses).map(([status,[label,symbol]])=>`<button data-id="${id}" data-mark="${status}" class="choice ${status}" aria-pressed="${mark?.status===status}">${i(symbol,16)}${label}</button>`).join('')}
     </div></div>`;
  }).join('') || `<div class="message"><h3>Совпадений нет</h3><button data-action="clear" class="plain">Сбросить фильтры</button></div>`;
}

export function summary(s) {
  const {students,days,lessons}=s.report;
  const total = {present:0,late:0,absent:0,excused:0};
  students.forEach(p=>Object.keys(total).forEach(key=>total[key]+=p[key]));
  const max=Math.max(1,...days.map(d=>d.absent+d.excused));
  const title = `<div class="title"><h1>Сводка посещаемости</h1>
   <button class="primary" data-action="export" ${!lessons?'disabled':''}>${i('download')}Скачать CSV</button></div>
   <form id="period" class="period paper"><label>С <input required type="date" min="2000-01-01" max="2099-12-31" id="from" value="${s.from}"></label>
   <label>По <input required type="date" min="2000-01-01" max="2099-12-31" id="to" value="${s.to}"></label>
   <button type="submit" class="plain">Показать</button>
   <button type="button" class="link" data-days="7">7 дней</button><button type="button" class="link" data-days="30">30 дней</button>
   <span class="muted">${lessons} ${word(lessons,'занятие','занятия','занятий')} в сводке</span>
   <div id="period-error" role="alert"></div></form>`;
  if(!lessons) return title + `<section class="paper message">${i('calendar-range',38)}<h2>Пока нет сохранённых ведомостей</h2>
    <p>Выберите другой период или сохраните отметки в журнале.</p><button class="plain" data-action="back">Открыть журнал</button></section>`;
  return title+`<div class="report-grid">
   <section class="paper report-info"><h2>Посещаемость</h2>
    <strong class="ratio">${attendanceRate(total)}</strong><p>Доля посещённых пар с учётом опозданий</p>
    ${Object.entries(total).map(([k,v])=>`<div class="item"><span class="dot ${k}">${i(statuses[k][1],16)}</span>${labels[k]}<b>${v}</b></div>`).join('')}
   </section>
   <section class="paper diagram"><h2>Пропуски по дням</h2><div class="chart-key"><span class="dot absent"></span>Без причины<span class="dot excused"></span>По уважительной</div>
    <div class="plot" tabindex="0" role="region" aria-label="Число пропусков по датам">
    ${days.map(d=>`<button data-day="${d.date}" title="${dateText(d.date)}. Без причины — ${d.absent}, по уважительной — ${d.excused}. Открыть день в журнале" aria-description="${dateText(d.date)}. Без причины — ${d.absent}, по уважительной — ${d.excused}. Открыть день в журнале">
      <b>${d.excused+d.absent}</b><span class="barstack"><span class="excused" style="height:${96*d.excused/max}px"></span><span class="absent" style="height:${96*d.absent/max}px"></span></span><span>${d.date.slice(8)}.${d.date.slice(5,7)}</span></button>`).join('')}</div>
    <p class="hint">Выберите дату на графике, чтобы открыть журнал.</p>
   </section>
   </div>
   <section class="paper breakdown"><div class="list-title"><h2>По студентам</h2>
    <button class="link" data-action="sort">${i('arrow-down-up',16)}${s.byMiss?'По фамилии':'Сначала больше пропусков'}</button></div>
    <table><thead><tr><th>Студент</th><th>На месте</th><th>Опоздания</th><th>Без причины</th><th>По уважительной</th><th>Посещаемость</th></tr></thead>
    <tbody>${[...students].sort((a,b)=>s.byMiss ? (b.absent+b.excused)-(a.absent+a.excused) : a.name.localeCompare(b.name,'ru')).map(p=>`<tr>
      <th scope="row">${esc(p.name)}</th><td data-label="На месте">${p.present}</td><td data-label="Опоздания">${p.late}</td>
      <td data-label="Без причины">${p.absent}</td><td data-label="По уважительной">${p.excused}</td>
      <td data-label="Посещаемость"><b>${attendanceRate(p)}</b></td></tr>`).join('')}</tbody></table>
   </section>`;
}
