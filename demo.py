"""Демонстрационное расписание дежурств П2-05. Сотрудники и места вымышлены."""

from datetime import date, timedelta
from random import Random


SECTORS = {
    1: (
        "Поддержка",
        [
            "Белов Артём", "Власова Полина", "Гончаров Илья", "Денисова Вера",
            "Ершов Матвей", "Игнатьева Алиса", "Королёв Тимофей", "Лапина Софья",
            "Миронов Даниил", "Назарова Кира", "Орлова Анна", "Панин Глеб",
            "Романова Мария", "Соколов Егор", "Тихонова Екатерина", "Юдин Николай",
        ],
    ),
    2: (
        "Сети",
        [
            "Абрамова Яна", "Быков Руслан", "Волков Иван", "Грачева Ева",
            "Дроздов Максим", "Жукова Дарья", "Зайцев Кирилл", "Ким Виктория",
            "Ковалёв Роман", "Лебедева Милана", "Медведев Лев", "Осипова Алёна",
            "Петрова Ксения", "Сидоров Михаил", "Фёдорова Диана",
        ],
    ),
}

TASKS = (
    ("Обработка заявок", "Пост «Север»", "И. А. Крылова"),
    ("Проверка рабочих мест", "Пост «Речной»", "Д. В. Марков"),
    ("Сверка оборудования", "Узел «Маяк»", "Л. С. Волкова"),
    ("Диагностика рабочих мест", "Пост «Озёрный»", "А. П. Захаров"),
    ("Проверка сетевых узлов", "Узел «Сосны»", "Н. О. Мельникова"),
    ("Обновление учётных записей", "Пост «Запад»", "Т. Е. Павлова"),
    ("Мониторинг сети", "Узел «Горизонт»", "С. И. Данилов"),
    ("Проверка резервных копий", "Узел «Ключ»", "В. Н. Ларионова"),
)

TIMES = (("08:00", "11:00"), ("11:00", "13:00"), ("14:00", "17:00"))
WEEK = {
    1: ((3, 5, 1), (0, 1, 2), (6, 2, 4), (0, 7, 5), (1, 3, 4), (7, 6), ()),
    2: ((6, 2, 4), (6, 4, 2), (4, 1, 3), (2, 0, 1), (3, 5, 1), (6, 7), ()),
}


def schedule(sector, day):
    slots = []
    for number, task_index in enumerate(WEEK[sector][day.weekday()], 1):
        task, location, lead = TASKS[task_index]
        start, end = TIMES[number - 1]
        slots.append({
            "id": (day.toordinal() * 2 + sector - 1) * 3 + number,
            "number": number,
            "task": task,
            "start": start,
            "end": end,
            "location": location,
            "lead": lead,
        })
    return slots


def slot_details(slot_id):
    if slot_id < 1:
        return None
    ordinal, sector_index = divmod((slot_id - 1) // 3, 2)
    if not 1 <= ordinal <= date.max.toordinal():
        return None
    day = date.fromordinal(ordinal)
    sector = sector_index + 1
    if not any(slot["id"] == slot_id for slot in schedule(sector, day)):
        return None
    return sector, day


def attendance_examples(today, sector, employee_ids):
    rng = Random(today.toordinal() * 2 + sector)
    reasons = ("Плановый приём у врача", "Выезд в филиал", "По семейным обстоятельствам")
    first_day = today - timedelta(days=14)
    example_day = today - timedelta(days=1) if today.weekday() == 6 else today
    for offset in range(15):
        day = first_day + timedelta(days=offset)
        slots = schedule(sector, day)
        if day == example_day:
            slots = slots[:1]
            excused, absent, late = rng.sample(employee_ids, 3)
        else:
            excused = rng.choice(employee_ids) if rng.random() < 0.32 else None
            absent = rng.choice(employee_ids) if rng.random() < 0.48 else None
            late = None
        reason = rng.choice(reasons)
        if day == example_day:
            reason = "Выезд в филиал"
        for slot in slots:
            marks = []
            for employee_id in employee_ids:
                status = "present"
                if employee_id == excused:
                    status = "excused"
                elif employee_id == late:
                    status = "late"
                elif employee_id == absent or rng.random() < 0.018:
                    status = "absent"
                elif rng.random() < (0.075 if slot["number"] == 1 else 0.025):
                    status = "late"
                marks.append((employee_id, status, reason if status == "excused" else ""))
            yield slot["id"], day.isoformat(), marks
