"""Подключение к SQLite и операции журнала посещаемости."""

import sqlite3
from contextlib import closing
from datetime import date
from pathlib import Path

from demo import GROUPS, attendance_examples


STATUSES = ("present", "late", "absent", "excused")
SCHEMA = """
CREATE TABLE IF NOT EXISTS groups (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY,
    group_id INTEGER NOT NULL REFERENCES groups(id),
    name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS recorded_lessons (
    id INTEGER PRIMARY KEY,
    group_id INTEGER NOT NULL REFERENCES groups(id),
    lesson_date TEXT NOT NULL,
    version INTEGER NOT NULL CHECK (version >= 1)
);
CREATE INDEX IF NOT EXISTS recorded_lessons_group_date
    ON recorded_lessons(group_id, lesson_date);
CREATE TABLE IF NOT EXISTS marks (
    lesson_id INTEGER NOT NULL REFERENCES recorded_lessons(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES students(id),
    status TEXT NOT NULL CHECK (status IN ('present', 'late', 'absent', 'excused')),
    reason TEXT NOT NULL CHECK (
        (status = 'excused' AND length(reason) BETWEEN 1 AND 120)
        OR (status <> 'excused' AND reason = '')
    ),
    PRIMARY KEY (lesson_id, student_id)
);
"""

SAVE_MARK = """
INSERT INTO marks (lesson_id, student_id, status, reason) VALUES (?, ?, ?, ?)
ON CONFLICT (lesson_id, student_id) DO UPDATE SET status = excluded.status, reason = excluded.reason
"""


class InvalidMarks(ValueError):
    """Некорректная попытка сохранить посещаемость."""


class VersionConflict(ValueError):
    """Данные занятия уже изменены другим запросом."""


class Journal:
    def __init__(self, data_dir, today=None):
        data_dir = Path(data_dir)
        data_dir.mkdir(parents=True, exist_ok=True)
        self.path = data_dir / "journal.sqlite3"
        with closing(self.connect()) as connection, connection:
            connection.executescript(SCHEMA)
            connection.execute("BEGIN IMMEDIATE")
            if connection.execute("SELECT id FROM groups LIMIT 1").fetchone() is None:
                self.seed(connection, today or date.today())

    def connect(self):
        connection = sqlite3.connect(self.path, timeout=5)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        return connection

    def seed(self, connection, today):
        for group_id, (group_name, names) in GROUPS.items():
            connection.execute("INSERT INTO groups (id, name) VALUES (?, ?)", (group_id, group_name))
            sorted_names = sorted(names, key=lambda name: name.lower().replace("ё", "е"))
            roster = [(group_id * 100 + index, group_id, name) for index, name in enumerate(sorted_names, 1)]
            connection.executemany("INSERT INTO students (id, group_id, name) VALUES (?, ?, ?)", roster)
            student_ids = [student_id for student_id, _, _ in roster]
            for lesson_id, day, marks in attendance_examples(today, group_id, student_ids):
                connection.execute(
                    "INSERT INTO recorded_lessons (id, group_id, lesson_date, version) VALUES (?, ?, ?, 1)",
                    (lesson_id, group_id, day),
                )
                connection.executemany(SAVE_MARK, [(lesson_id, *mark) for mark in marks])

    def groups(self):
        with closing(self.connect()) as connection:
            return [dict(row) for row in connection.execute("SELECT id, name FROM groups ORDER BY id")]

    def students(self, group_id):
        with closing(self.connect()) as connection:
            return [dict(row) for row in self.roster(connection, group_id)]

    @staticmethod
    def roster(connection, group_id):
        return connection.execute(
            "SELECT id, name FROM students WHERE group_id = ? ORDER BY id", (group_id,)
        ).fetchall()

    @staticmethod
    def attendance_rows(connection, lesson_id):
        return [
            dict(row) for row in connection.execute(
                "SELECT student_id, status, reason FROM marks WHERE lesson_id = ? ORDER BY student_id",
                (lesson_id,),
            )
        ]

    def attendance(self, lesson_id):
        with closing(self.connect()) as connection:
            connection.execute("BEGIN")
            row = connection.execute(
                "SELECT version FROM recorded_lessons WHERE id = ?", (lesson_id,)
            ).fetchone()
            if row is None:
                return {"version": 0, "marks": []}
            return {"version": row["version"], "marks": self.attendance_rows(connection, lesson_id)}

    @staticmethod
    def validate_marks(payload, student_ids):
        if not isinstance(payload, dict) or set(payload) != {"version", "marks"}:
            raise InvalidMarks("Передайте объект с полями version и marks.")
        if type(payload["version"]) is not int or payload["version"] < 0:
            raise InvalidMarks("Версия должна быть целым неотрицательным числом.")
        if not isinstance(payload["marks"], list):
            raise InvalidMarks("Поле marks должно быть списком отметок.")
        if len(payload["marks"]) != len(student_ids):
            raise InvalidMarks("Отметьте всех студентов группы.")

        marks = {}
        for mark in payload["marks"]:
            if not isinstance(mark, dict) or set(mark) != {"student_id", "status", "reason"}:
                raise InvalidMarks("Укажите student_id, status и reason для каждой отметки.")
            student_id, status, reason = mark["student_id"], mark["status"], mark["reason"]
            if type(student_id) is not int or student_id not in student_ids:
                raise InvalidMarks("В списке есть студент другой группы или неизвестный студент.")
            if student_id in marks:
                raise InvalidMarks("Студента можно отметить только один раз.")
            if status not in STATUSES:
                raise InvalidMarks("Указан неизвестный статус посещаемости.")
            if not isinstance(reason, str) or len(reason) > 120 or "\x00" in reason:
                raise InvalidMarks("Причина должна быть строкой длиной до 120 символов.")
            try:
                reason.encode("utf-8")
            except UnicodeEncodeError as error:
                raise InvalidMarks("В причине есть недопустимый символ.") from error
            if status == "excused" and not reason.strip():
                raise InvalidMarks("Укажите причину уважительного отсутствия.")
            if status != "excused" and reason:
                raise InvalidMarks("Причина заполняется только для уважительного отсутствия.")
            marks[student_id] = (status, reason)
        return marks

    def save_attendance(self, lesson_id, group_id, day, payload):
        with closing(self.connect()) as connection, connection:
            connection.execute("BEGIN IMMEDIATE")
            student_ids = {row["id"] for row in self.roster(connection, group_id)}
            marks = self.validate_marks(payload, student_ids)
            row = connection.execute(
                "SELECT version FROM recorded_lessons WHERE id = ?", (lesson_id,)
            ).fetchone()
            current_version = row["version"] if row is not None else 0
            if payload["version"] != current_version:
                raise VersionConflict("Посещаемость уже изменена. Обновите данные занятия и повторите сохранение.")
            new_version = current_version + 1
            connection.execute(
                """
                INSERT INTO recorded_lessons (id, group_id, lesson_date, version) VALUES (?, ?, ?, ?)
                ON CONFLICT (id) DO UPDATE SET version = excluded.version
                """,
                (lesson_id, group_id, day.isoformat(), new_version),
            )
            connection.executemany(SAVE_MARK, [(lesson_id, student_id, *mark) for student_id, mark in marks.items()])
            return {"version": new_version, "marks": self.attendance_rows(connection, lesson_id)}

    def summary(self, group_id, start, end):
        dates = (group_id, start.isoformat(), end.isoformat())
        with closing(self.connect()) as connection:
            connection.execute("BEGIN")
            totals = {row["id"]: dict(row) | dict.fromkeys(STATUSES, 0) for row in self.roster(connection, group_id)}
            days = {}
            lessons = connection.execute(
                "SELECT COUNT(*) FROM recorded_lessons WHERE group_id = ? AND lesson_date BETWEEN ? AND ?",
                dates,
            ).fetchone()[0]
            counts = connection.execute(
                """
                SELECT lesson_date, student_id, status, COUNT(*) AS count
                FROM recorded_lessons JOIN marks ON recorded_lessons.id = marks.lesson_id
                WHERE group_id = ? AND lesson_date BETWEEN ? AND ?
                GROUP BY lesson_date, student_id, status
                ORDER BY lesson_date
                """,
                dates,
            )
            for row in counts:
                day = row["lesson_date"]
                if day not in days:
                    days[day] = {"date": day} | dict.fromkeys(STATUSES, 0)
                totals[row["student_id"]][row["status"]] += row["count"]
                days[day][row["status"]] += row["count"]
            return {"lessons": lessons, "students": list(totals.values()), "days": list(days.values())}
