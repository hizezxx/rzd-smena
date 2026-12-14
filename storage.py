"""Подключение к SQLite и операции журнала дежурств."""

import sqlite3
from contextlib import closing
from datetime import date
from pathlib import Path

from demo import SECTORS, attendance_examples


STATUSES = ("present", "late", "absent", "excused")
SCHEMA = """
CREATE TABLE IF NOT EXISTS sectors (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS employees (
    id INTEGER PRIMARY KEY,
    sector_id INTEGER NOT NULL REFERENCES sectors(id),
    name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS recorded_slots (
    id INTEGER PRIMARY KEY,
    sector_id INTEGER NOT NULL REFERENCES sectors(id),
    slot_date TEXT NOT NULL,
    version INTEGER NOT NULL CHECK (version >= 1)
);
CREATE INDEX IF NOT EXISTS recorded_slots_sector_date
    ON recorded_slots(sector_id, slot_date);
CREATE TABLE IF NOT EXISTS marks (
    slot_id INTEGER NOT NULL REFERENCES recorded_slots(id) ON DELETE CASCADE,
    employee_id INTEGER NOT NULL REFERENCES employees(id),
    status TEXT NOT NULL CHECK (status IN ('present', 'late', 'absent', 'excused')),
    reason TEXT NOT NULL CHECK (
        (status = 'excused' AND length(reason) BETWEEN 1 AND 120)
        OR (status <> 'excused' AND reason = '')
    ),
    PRIMARY KEY (slot_id, employee_id)
);
"""

SAVE_MARK = """
INSERT INTO marks (slot_id, employee_id, status, reason) VALUES (?, ?, ?, ?)
ON CONFLICT (slot_id, employee_id) DO UPDATE SET status = excluded.status, reason = excluded.reason
"""


class InvalidMarks(ValueError):
    """Некорректная попытка сохранить отметки."""


class VersionConflict(ValueError):
    """Отметки интервала уже изменены другим запросом."""


class Journal:
    def __init__(self, data_dir, today=None):
        data_dir = Path(data_dir)
        data_dir.mkdir(parents=True, exist_ok=True)
        self.path = data_dir / "shifts.sqlite3"
        with closing(self.connect()) as connection, connection:
            connection.executescript(SCHEMA)
            connection.execute("BEGIN IMMEDIATE")
            if connection.execute("SELECT id FROM sectors LIMIT 1").fetchone() is None:
                self.seed(connection, today or date.today())

    def connect(self):
        connection = sqlite3.connect(self.path, timeout=5)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        return connection

    def seed(self, connection, today):
        for sector_id, (sector_name, names) in SECTORS.items():
            connection.execute("INSERT INTO sectors (id, name) VALUES (?, ?)", (sector_id, sector_name))
            sorted_names = sorted(names, key=lambda name: name.lower().replace("ё", "е"))
            roster = [(sector_id * 100 + index, sector_id, name) for index, name in enumerate(sorted_names, 1)]
            connection.executemany("INSERT INTO employees (id, sector_id, name) VALUES (?, ?, ?)", roster)
            employee_ids = [employee_id for employee_id, _, _ in roster]
            for slot_id, day, marks in attendance_examples(today, sector_id, employee_ids):
                connection.execute(
                    "INSERT INTO recorded_slots (id, sector_id, slot_date, version) VALUES (?, ?, ?, 1)",
                    (slot_id, sector_id, day),
                )
                connection.executemany(SAVE_MARK, [(slot_id, *mark) for mark in marks])

    def sectors(self):
        with closing(self.connect()) as connection:
            return [dict(row) for row in connection.execute("SELECT id, name FROM sectors ORDER BY id")]

    def employees(self, sector_id):
        with closing(self.connect()) as connection:
            return [dict(row) for row in self.roster(connection, sector_id)]

    @staticmethod
    def roster(connection, sector_id):
        return connection.execute(
            "SELECT id, name FROM employees WHERE sector_id = ? ORDER BY id", (sector_id,)
        ).fetchall()

    @staticmethod
    def attendance_rows(connection, slot_id):
        return [
            dict(row) for row in connection.execute(
                "SELECT employee_id, status, reason FROM marks WHERE slot_id = ? ORDER BY employee_id",
                (slot_id,),
            )
        ]

    def attendance(self, slot_id):
        with closing(self.connect()) as connection:
            connection.execute("BEGIN")
            row = connection.execute(
                "SELECT version FROM recorded_slots WHERE id = ?", (slot_id,)
            ).fetchone()
            if row is None:
                return {"version": 0, "marks": []}
            return {"version": row["version"], "marks": self.attendance_rows(connection, slot_id)}

    @staticmethod
    def validate_marks(payload, employee_ids):
        if not isinstance(payload, dict) or set(payload) != {"version", "marks"}:
            raise InvalidMarks("Передайте объект с полями version и marks.")
        if type(payload["version"]) is not int or payload["version"] < 0:
            raise InvalidMarks("Версия должна быть целым неотрицательным числом.")
        if not isinstance(payload["marks"], list):
            raise InvalidMarks("Поле marks должно быть списком отметок.")
        if len(payload["marks"]) != len(employee_ids):
            raise InvalidMarks("Отметьте всех сотрудников сектора.")

        marks = {}
        for mark in payload["marks"]:
            if not isinstance(mark, dict) or set(mark) != {"employee_id", "status", "reason"}:
                raise InvalidMarks("Укажите employee_id, status и reason для каждой отметки.")
            employee_id, status, reason = mark["employee_id"], mark["status"], mark["reason"]
            if type(employee_id) is not int or employee_id not in employee_ids:
                raise InvalidMarks("Сотрудник из списка не относится к выбранному сектору.")
            if employee_id in marks:
                raise InvalidMarks("Сотрудника можно отметить только один раз.")
            if status not in STATUSES:
                raise InvalidMarks("Указан неизвестный статус явки.")
            if not isinstance(reason, str) or len(reason) > 120 or "\x00" in reason:
                raise InvalidMarks("Причина должна быть строкой длиной до 120 символов.")
            try:
                reason.encode("utf-8")
            except UnicodeEncodeError as error:
                raise InvalidMarks("В причине есть недопустимый символ.") from error
            if status == "excused" and not reason.strip():
                raise InvalidMarks("Укажите причину отсутствия.")
            if status != "excused" and reason:
                raise InvalidMarks("Для пояснения выберите статус «По причине».")
            marks[employee_id] = (status, reason)
        return marks

    def save_attendance(self, slot_id, sector_id, day, payload):
        with closing(self.connect()) as connection, connection:
            connection.execute("BEGIN IMMEDIATE")
            employee_ids = {row["id"] for row in self.roster(connection, sector_id)}
            marks = self.validate_marks(payload, employee_ids)
            row = connection.execute(
                "SELECT version FROM recorded_slots WHERE id = ?", (slot_id,)
            ).fetchone()
            current_version = row["version"] if row is not None else 0
            if payload["version"] != current_version:
                raise VersionConflict("Отметки уже изменены. Загрузите текущую версию интервала и повторите сохранение.")
            new_version = current_version + 1
            connection.execute(
                """
                INSERT INTO recorded_slots (id, sector_id, slot_date, version) VALUES (?, ?, ?, ?)
                ON CONFLICT (id) DO UPDATE SET version = excluded.version
                """,
                (slot_id, sector_id, day.isoformat(), new_version),
            )
            connection.executemany(SAVE_MARK, [(slot_id, employee_id, *mark) for employee_id, mark in marks.items()])
            return {"version": new_version, "marks": self.attendance_rows(connection, slot_id)}

    def summary(self, sector_id, start, end):
        dates = (sector_id, start.isoformat(), end.isoformat())
        with closing(self.connect()) as connection:
            connection.execute("BEGIN")
            totals = {row["id"]: dict(row) | dict.fromkeys(STATUSES, 0) for row in self.roster(connection, sector_id)}
            days = {}
            slots = connection.execute(
                "SELECT COUNT(*) FROM recorded_slots WHERE sector_id = ? AND slot_date BETWEEN ? AND ?",
                dates,
            ).fetchone()[0]
            counts = connection.execute(
                """
                SELECT slot_date, employee_id, status, COUNT(*) AS count
                FROM recorded_slots JOIN marks ON recorded_slots.id = marks.slot_id
                WHERE sector_id = ? AND slot_date BETWEEN ? AND ?
                GROUP BY slot_date, employee_id, status
                ORDER BY slot_date
                """,
                dates,
            )
            for row in counts:
                day = row["slot_date"]
                if day not in days:
                    days[day] = {"date": day} | dict.fromkeys(STATUSES, 0)
                totals[row["employee_id"]][row["status"]] += row["count"]
                days[day][row["status"]] += row["count"]
            return {"slots": slots, "employees": list(totals.values()), "days": list(days.values())}
