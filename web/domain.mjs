export const statuses = {
  present: ['На месте', 'check'],
  late: ['Опоздание', 'clock-3'],
  absent: ['Неявка', 'x'],
  excused: ['По причине', 'file-text'],
};
export const labels = {present:'На месте',late:'Опоздание',absent:'Неявка',excused:'По причине',none:'Без отметки'};

export function dayKey(date = new Date()) {
  const two = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth()+1)}-${two(date.getDate())}`;
}
export function shiftDay(day, offset) {
  const d = new Date(day + 'T12:00:00');
  d.setDate(d.getDate() + offset);
  return dayKey(d);
}
export function countMarks(employees, marks) {
  const totals = {present:0,late:0,absent:0,excused:0,none:0};
  for (const {id} of employees) totals[marks.get(id)?.status ?? 'none']++;
  return totals;
}
export function fillRemaining(employees, marks) {
  const next = new Map(marks);
  for (const {id} of employees) {
    if (!next.has(id)) next.set(id, {employee_id:id, status:'present',reason:''});
  }
  return next;
}
export function normalized(s) {
  return s.trim().toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ');
}
export function matches(employee, marks, search, filter) {
  return normalized(employee.name).includes(normalized(search)) &&
    (!filter || (marks.get(employee.id)?.status ?? 'none') === filter);
}
export function attendanceRate({present,late,absent,excused}) {
  const total = present + late + absent + excused;
  return total ? Math.round((present+late) * 100 / total) + '%' : '—';
}
export function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
export function toCSV(employees, sector, from, to) {
  const lines = [['Сектор','Начало','Конец','Сотрудник','На месте','Опоздание','Неявка','По причине','Явка']];
  for (const s of employees)
    lines.push([sector,from,to,s.name,s.present,s.late,s.absent,s.excused,attendanceRate(s)]);
  const quote = value => '"' + String(value).replaceAll('"','""') + '"';
  return '\uFEFF' + lines.map(line => line.map(quote).join(';')).join('\r\n')+'\r\n';
}
