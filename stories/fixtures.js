import { countMarks } from '../web/domain.mjs';

export const date = '2026-12-15';
export const reportStart = '2026-12-09';
export const emptyDate = '2026-12-13';
export const recordedDays = ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14', date];

export const sectors = {
  support: {
    title: 'Поддержка',
    employees: ['Дежурный поддержки', 'Специалист поддержки', 'Инженер рабочих мест', 'Координатор заявок', 'Инженер оборудования'],
    tasks: ['Обработка заявок', 'Проверка рабочих мест', 'Сверка оборудования'],
    place: 'Служба поддержки',
  },
  network: {
    title: 'Сети',
    employees: ['Дежурный сетей', 'Инженер сети', 'Оператор связи', 'Координатор работ', 'Инженер мониторинга'],
    tasks: ['Контроль каналов связи', 'Диагностика сети', 'Передача смены'],
    place: 'Сетевой узел',
  },
};

export function staffFor(sector) {
  return sectors[sector].employees.map((name, index) => ({ id: index + 1, name: name + ' ' + String(index + 1).padStart(2, '0') }));
}

export function slotsFor(sector, day) {
  const weekday = new Date(day + 'T12:00:00').getDay();
  if (!day || weekday === 0 || weekday === 6) return [];
  const times = [['08:00', '11:00'], ['11:00', '13:00'], ['14:00', '17:00']];
  return sectors[sector].tasks.map((task, index) => ({
    id: `${sector}:${day}:${index}`, number: index + 1, task,
    start: times[index][0], end: times[index][1],
    location: sectors[sector].place, lead: staffFor(sector)[0].name,
  }));
}

export function mark(employee_id, status, reason = '') {
  return { employee_id, status, reason };
}

export function exampleMarks(index = 0) {
  const patterns = [
    ['present', 'late', 'absent', 'excused'],
    ['present', 'present', 'present', 'present', 'late'],
    ['present', 'excused', 'present', 'present', 'present'],
    ['absent', 'present', 'late', 'present', 'excused'],
  ];
  return new Map(patterns[index % patterns.length].map((status, position) => {
    const id = position + 1;
    return [id, mark(id, status, status === 'excused' ? 'Выезд в филиал' : '')];
  }));
}

export function seedStorage() {
  const marks = new Map();
  for (const sector of Object.keys(sectors)) {
    recordedDays.forEach((day, dayIndex) => {
      slotsFor(sector, day).forEach((slot, index) => {
        if (day !== date || index !== 0) {
          marks.set(slot.id, exampleMarks((dayIndex + index * 2) % 3 + 1));
        }
      });
    });
  }
  return marks;
}

export function getReport(storage, sector, from, to) {
  const employeeTotals = staffFor(sector).map(employee => ({ ...employee, present: 0, late: 0, absent: 0, excused: 0 }));
  const days = new Map();
  let slots = 0;
  for (const [id, marks] of storage) {
    const [sectorId, date] = id.split(':');
    if (sectorId !== sector || date < from || date > to) continue;
    slots++;
    const counts = countMarks(employeeTotals, marks);
    const day = days.get(date) || { date, absent: 0, excused: 0 };
    day.absent += counts.absent;
    day.excused += counts.excused;
    days.set(date, day);
    employeeTotals.forEach(employee => {
      const status = marks.get(employee.id)?.status;
      if (status) employee[status]++;
    });
  }
  return { employees: employeeTotals, days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)), slots };
}
