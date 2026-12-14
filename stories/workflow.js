import source from 'app:header';
import brand from '../web/mark.svg';
import { journal, rows, summary, totals } from '../web/templates.js';
import { countMarks, dayKey, fillRemaining, shiftDay, toCSV } from '../web/domain.mjs';
import { enter, html, icon, mountMotion, showReason } from './primitives.js';
import {
  date, emptyDate, exampleMarks, getReport, mark, reportStart, sectors, seedStorage,
  slotsFor, staffFor,
} from './fixtures.js';

const header = new DOMParser().parseFromString(source.replace('src="/mark.svg"', `src="${brand}"`), 'text/html').querySelector('header').outerHTML;

export function workflow(section, args) {
  const root = html(`<div class="sb-fixture">${header}
    <main class="wrap"><div id="view"></div></main>
    <footer class="wrap">Смена · ИТ-отдел ОАО «РЖД» · Демонстрационные данные</footer>
    <div id="notice" role="status" aria-live="polite"></div>
  </div>`);
  const $ = selector => root.querySelector(selector);
  const sectorControl = $('#group');
  const view = $('#view');
  const state = {
    section, sector: args.sector, day: args.state === 'empty' ? emptyDate : date,
    index: 0, search: args.search || '', filter: '', from: args.state === 'empty' ? emptyDate : reportStart,
    to: args.state === 'empty' ? emptyDate : date, byMiss: false,
    storage: seedStorage(), history: [], dirty: args.state === 'error', saving: false,
    loading: args.state === 'loading', error: args.state === 'error' ? 'Заполните оставшиеся строки. Показаны сотрудники без отметки.' : '',
  };
  if (state.error) state.filter = 'none';
  const visibleMotion = $('#movement');
  visibleMotion.id = 'sb-movement';
  sectorControl.disabled = false;
  sectorControl.innerHTML = Object.entries(sectors).map(([id, sector]) => `<option value="${id}">${sector.title}</option>`).join('');
  sectorControl.value = state.sector;
  $('#group-prefix').innerHTML = icon('users-round', 16);
  const sectorLabel = sectorControl.closest('label');
  sectorLabel.insertAdjacentHTML('beforeend', icon('chevron-down', 16));

  function syncMotion() {
    mountMotion(root, () => {
      const control = document.getElementById('movement');
      const sync = () => {
        visibleMotion.disabled = control.disabled;
        visibleMotion.title = control.title;
        visibleMotion.setAttribute('aria-pressed', control.getAttribute('aria-pressed'));
      };
      sync();
      visibleMotion.onclick = () => { control.click(); sync(); };
    });
  }

  function notify(message) {
    const notice = $('#notice');
    notice.textContent = message;
    clearTimeout(notice.timer);
    notice.timer = setTimeout(() => { notice.textContent = ''; }, 2300);
  }

  function reloadDay(reset = true) {
    state.slots = slotsFor(state.sector, state.day);
    state.employees = staffFor(state.sector);
    const slot = state.slots[state.index];
    const sample = state.day === date && state.index === 0;
    state.marks = new Map(state.storage.get(slot?.id) || (sample ? exampleMarks() : []));
    state.history = [];
    if (reset) {
      state.dirty = false;
      state.error = '';
      state.filter = '';
    }
  }

  function journalContent() {
    if (!state.slots.length) return;
    $('#roster').innerHTML = rows(state);
    $('#totals').innerHTML = totals(state);
    $('#visible-count').textContent = `${$('#roster').querySelectorAll('[data-person]').length} из ${state.employees.length}`;
    $('#filter').value = state.filter;
    $('#undo').disabled = !state.history.length || state.saving;
    $('#fill').disabled = state.saving || !countMarks(state.employees, state.marks).none;
    const save = $('#save');
    const saved = state.storage.has(state.slots[state.index].id) && !state.dirty;
    save.disabled = !state.dirty || state.saving;
    save.classList.toggle('saved', saved);
    save.setAttribute('aria-busy', String(state.saving));
    save.innerHTML = state.saving ? 'Сохранение…' : saved ? icon('circle-check') + 'Сохранено' : icon('save') + 'Сохранить';
    $('#save-error').textContent = state.error;
    $('#roster').inert = state.saving;
  }

  function draw() {
    for (const id of ['journal', 'summary']) {
      const tab = $('#' + id);
      if (id === state.section) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    }
    const showSummary = state.section === 'summary';
    if (state.loading) {
      view.innerHTML = `<div class="title"><h1>${showSummary ? 'Сводка дежурств' : 'Журнал дежурств'}</h1></div>
        <section class="paper message sb-loading" aria-busy="true"><h2 role="status">${showSummary ? 'Загружаем сводку…' : 'Загружаем интервалы смены…'}</h2>
        <span class="sb-skeleton" aria-hidden="true"></span><span class="sb-skeleton" aria-hidden="true"></span></section>`;
    } else if (showSummary) {
      state.report = getReport(state.storage, state.sector, state.from, state.to);
      view.innerHTML = summary(state);
      $('.plot')?.style.setProperty('--slots', Math.max(1, Math.min(7, state.report.days.length)));
    } else {
      view.innerHTML = journal(state);
      if (state.slots.length) $('#search').placeholder = 'Поиск сотрудника';
      journalContent();
    }
    enter(root, state.section);
  }

  function openSection(next, day = state.day) {
    if (state.saving) return;
    state.section = next;
    state.loading = false;
    state.day = day;
    state.index = 0;
    reloadDay();
    draw();
  }

  function apply(next, selector, before) {
    state.history.push(state.marks);
    state.marks = next;
    state.error = '';
    state.dirty = true;
    journalContent();
    const selected = selector && $(selector);
    if (selected) {
      selected.focus();
      mountMotion(root, motion => motion.moveMark(before, selected));
    }
  }

  function setMark(id, value, reason, before) {
    apply(new Map(state.marks).set(id, mark(id, value, reason)), `[data-id="${id}"][data-mark="${value}"]`, before);
  }

  function save() {
    if (state.saving || !state.dirty) return;
    if (countMarks(state.employees, state.marks).none) {
      state.filter = 'none';
      state.error = 'Заполните оставшиеся строки. Показаны сотрудники без отметки.';
      journalContent();
      return;
    }
    state.saving = true;
    journalContent();
    setTimeout(() => {
      if (!root.isConnected) return;
      state.storage.set(state.slots[state.index].id, new Map(state.marks));
      state.saving = false;
      state.dirty = false;
      state.error = '';
      state.history = [];
      journalContent();
      notify('Отметки сохранены');
    }, 650);
  }

  function download() {
    const csv = toCSV(state.report.employees, sectors[state.sector].title, state.from, state.to);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = Object.assign(document.createElement('a'), { href: url, download: `smena-${state.from}-${state.to}.csv` });
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function period(from, to) {
    if (from > to) {
      $('#period-error').textContent = 'Дата начала должна быть не позже даты окончания.';
      $('#from').focus();
      return;
    }
    Object.assign(state, { from, to });
    draw();
  }

  const actions = {
    today: () => openSection('journal', dayKey()),
    prev: () => openSection('journal', shiftDay(state.day, -1)),
    next: () => openSection('journal', shiftDay(state.day, 1)),
    fill: () => apply(fillRemaining(state.employees, state.marks)),
    undo: () => {
      state.marks = state.history.pop() || state.marks;
      state.dirty = true;
      state.error = '';
      journalContent();
    },
    clear: () => { state.search = ''; state.filter = ''; $('#search').value = ''; journalContent(); },
    save,
    back: () => openSection('journal'),
    sort: () => { state.byMiss = !state.byMiss; draw(); $('[data-action="sort"]').focus(); },
    export: download,
  };

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || state.saving) return;
    const data = button.dataset;
    if (button.id === 'journal' || button.id === 'summary') return openSection(button.id);
    if (data.slot !== undefined) {
      state.index = Number(data.slot);
      reloadDay();
      draw();
      $(`[data-slot="${data.slot}"]`).focus();
    }
    if (data.status) {
      state.filter = state.filter === data.status ? '' : data.status;
      journalContent();
      $(`[data-status="${data.status}"]`).focus();
    }
    if (data.mark || data.edit) {
      const id = Number(data.id || data.edit);
      const before = $(`[data-person="${id}"] .choice[aria-pressed="true"]`)?.getBoundingClientRect();
      if (data.mark === 'excused' || data.edit) showReason(root, state.marks.get(id)?.reason || '', reason => setMark(id, 'excused', reason, before));
      else setMark(id, data.mark, '', before);
    }
    if (data.days) period(shiftDay(state.to, -Number(data.days) + 1), state.to);
    if (data.day) openSection('journal', data.day);
    if (data.action) actions[data.action]?.();
  });

  root.onchange = event => {
    if (event.target === sectorControl) {
      if (state.saving) { sectorControl.value = state.sector; return; }
      state.sector = sectorControl.value;
      openSection(state.section);
    }
    if (event.target.id === 'filter') { state.filter = event.target.value; journalContent(); }
    if (event.target.id === 'day' && event.target.value && event.target.validity.valid) openSection('journal', event.target.value);
  };
  root.oninput = event => {
    if (event.target.id === 'search') { state.search = event.target.value; journalContent(); }
  };
  root.onsubmit = event => {
    if (event.target.id !== 'period') return;
    event.preventDefault();
    period($('#from').value, $('#to').value);
  };

  reloadDay(false);
  draw();
  syncMotion();
  return root;
}
