"""Учебные материалы для журнала К2-04. Все имена вымышлены."""

from datetime import date, timedelta
from random import Random


GROUPS = {
    1: (
        "ИСП-31",
        [
            "Белов Артём", "Власова Полина", "Гончаров Илья", "Денисова Вера",
            "Ершов Матвей", "Игнатьева Алиса", "Королёв Тимофей", "Лапина Софья",
            "Миронов Даниил", "Назарова Кира", "Орлова Анна", "Панин Глеб",
            "Романова Мария", "Соколов Егор", "Тихонова Екатерина", "Юдин Николай",
        ],
    ),
    2: (
        "ИСП-32",
        [
            "Абрамова Яна", "Быков Руслан", "Волков Иван", "Грачева Ева",
            "Дроздов Максим", "Жукова Дарья", "Зайцев Кирилл", "Ким Виктория",
            "Ковалёв Роман", "Лебедева Милана", "Медведев Лев", "Осипова Алёна",
            "Петрова Ксения", "Сидоров Михаил", "Фёдорова Диана",
        ],
    ),
}

SUBJECTS = (
    ("Проектирование баз данных", "204", "И. А. Крылова"),
    ("Разработка веб-приложений", "307", "Д. В. Марков"),
    ("Тестирование программного обеспечения", "212", "Л. С. Волкова"),
    ("Операционные системы", "310", "А. П. Захаров"),
    ("Информационная безопасность", "205", "Н. О. Мельникова"),
    ("Профессиональный английский", "114", "Т. Е. Павлова"),
    ("Математическое моделирование", "201", "С. И. Данилов"),
    ("Сопровождение программных систем", "304", "В. Н. Ларионова"),
)

TIMES = (("08:30", "10:00"), ("10:15", "11:45"), ("12:05", "13:35"))
WEEK = {
    1: ((0, 1, 2), (3, 5, 1), (6, 2, 4), (0, 7, 5), (1, 3, 4), (7, 6), ()),
    2: ((6, 2, 4), (0, 7, 5), (4, 1, 3), (2, 0, 1), (3, 5, 1), (6, 7), ()),
}


def schedule(group, day):
    lessons = []
    for number, subject_index in enumerate(WEEK[group][day.weekday()], 1):
        subject, room, teacher = SUBJECTS[subject_index]
        start, end = TIMES[number - 1]
        lessons.append({
            "id": (day.toordinal() * 2 + group - 1) * 3 + number,
            "number": number,
            "subject": subject,
            "start": start,
            "end": end,
            "room": room,
            "teacher": teacher,
        })
    return lessons


def lesson_details(lesson_id):
    if lesson_id < 1:
        return None
    ordinal, group_index = divmod((lesson_id - 1) // 3, 2)
    if not 1 <= ordinal <= date.max.toordinal():
        return None
    day = date.fromordinal(ordinal)
    group = group_index + 1
    if not any(lesson["id"] == lesson_id for lesson in schedule(group, day)):
        return None
    return group, day


def attendance_examples(today, group, student_ids):
    rng = Random(today.toordinal() * 2 + group)
    reasons = ("Плановый приём у врача", "Участие в олимпиаде", "По семейным обстоятельствам")
    first_day = today - timedelta(days=14)
    example_day = today - timedelta(days=1) if today.weekday() == 6 else today
    for offset in range(15):
        day = first_day + timedelta(days=offset)
        lessons = schedule(group, day)
        if day == example_day:
            lessons = lessons[:1]
            excused, absent, late = rng.sample(student_ids, 3)
        else:
            excused = rng.choice(student_ids) if rng.random() < 0.32 else None
            absent = rng.choice(student_ids) if rng.random() < 0.48 else None
            late = None
        reason = rng.choice(reasons)
        for lesson in lessons:
            marks = []
            for student_id in student_ids:
                status = "present"
                if student_id == excused:
                    status = "excused"
                elif student_id == late:
                    status = "late"
                elif student_id == absent or rng.random() < 0.018:
                    status = "absent"
                elif rng.random() < (0.075 if lesson["number"] == 1 else 0.025):
                    status = "late"
                marks.append((student_id, status, reason if status == "excused" else ""))
            yield lesson["id"], day.isoformat(), marks
