import {test} from 'node:test';
import assert from 'node:assert/strict';
import {attendanceRate, countMarks, fillRemaining, matches, shiftDay, escapeHTML, toCSV} from '../web/domain.mjs';
const employees=[{id:1,name:'Белов Артём'},{id:2,name:'Лапина Софья'}];

test('Остальные на месте не меняет отметку и причину отсутствия',()=>{
  const marked={employee_id:1,status:'excused',reason:'Выезд в филиал'};
  const before=new Map([[1,marked]]);
  const after=fillRemaining(employees,before);
  assert.deepEqual(after.get(1),marked);
  assert.equal(after.get(2).status,'present');
  assert.equal(before.size,1);
});
test('Без отметки и неявка учитываются раздельно',()=>{
  const marks=new Map([[1,{status:'absent'}]]);
  assert.deepEqual(countMarks(employees,marks),{present:0,late:0,absent:1,excused:0,none:1});
  assert.equal(matches(employees[1],marks,'','none'),true);
});
test('Поиск игнорирует регистр, пробелы и разницу между е и ё',()=>{
  assert.equal(matches(employees[0],new Map(),'  артем ','none'),true);
  assert.equal(matches(employees[0],new Map(),'Артём','late'),false);
});
test('Явка учитывает отметки «На месте» и «Опоздание»',()=>{
  assert.equal(attendanceRate({present:12,late:2,absent:1,excused:1}),'88%');
  assert.equal(attendanceRate({present:0,late:0,absent:0,excused:0}),'—');
});
test('Переход между месяцами и годами сохраняет дату',()=>{
  assert.equal(shiftDay('2024-03-01',-1),'2024-02-29');
  assert.equal(shiftDay('2026-12-31',1),'2027-01-01');
});
test('Текст причины выводится без преобразования в разметку',()=>{
  assert.equal(escapeHTML('<b>А & Б</b>'),'&lt;b&gt;А &amp; Б&lt;/b&gt;');
});
test('CSV содержит заголовок, сектор, период и итог, исключает пояснения',()=>{
  const row={...employees[0],present:2,late:1,absent:0,excused:1,reason:'Выезд в филиал'};
  const csv=toCSV([row],'Поддержка','2026-12-01','2026-12-03');
  assert.equal(csv[0],'\uFEFF');
  assert.match(csv,/^\uFEFF"Сектор";"Начало";"Конец";"Сотрудник";"На месте";"Опоздание";"Неявка";"По причине";"Явка"/);
  assert.match(csv,/"Поддержка";"2026-12-01";"2026-12-03";"Белов Артём";"2";"1";"0";"1";"75%"/);
  assert.ok(!csv.includes(row.reason));
});
