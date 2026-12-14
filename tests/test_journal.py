import io
import json
import logging
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from http.client import HTTPConnection
from pathlib import Path
from threading import Barrier, Thread

from demo import schedule
from server import JournalServer
from storage import Journal


class JournalApiTest(unittest.TestCase):
    def setUp(self):
        fixture = tempfile.TemporaryDirectory()
        self.addCleanup(fixture.cleanup)
        root = Path(fixture.name)
        self.data = root / "data"
        self.web = root / "web"
        self.web.mkdir()
        (self.web / "index.html").write_text("<h1>Журнал</h1>", encoding="utf-8")
        (self.web / "example.mjs").write_text("export const ready = true;", encoding="utf-8")
        (self.web / "private.txt").write_text("Служебное содержимое", encoding="utf-8")
        (root / "outside.json").write_text('{"visible": false}', encoding="utf-8")
        self.log_output = io.StringIO()
        logger = logging.Logger("журнал-тесты", level=logging.INFO)
        logger.addHandler(logging.StreamHandler(self.log_output))
        journal = Journal(self.data, today=date(2026, 12, 15))
        self.server = JournalServer(("127.0.0.1", 0), journal, self.web, logger)
        self.thread = Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True)
        self.thread.start()
        self.addCleanup(self.stop_server)

    def stop_server(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=2)

    def request(self, method, path, body=None):
        connection = HTTPConnection("127.0.0.1", self.server.server_port, timeout=5)
        try:
            data = None if body is None else json.dumps(body, ensure_ascii=False).encode("utf-8")
            connection.request(method, path, body=data, headers={"Content-Type": "application/json"})
            response = connection.getresponse()
            content = response.read()
            if content and response.headers.get("Content-Type", "").startswith("application/json"):
                content = json.loads(content)
            return response.status, content, response.headers
        finally:
            connection.close()

    def get(self, route):
        status, content, _ = self.request("GET", f"/api/v1/{route}")
        self.assertEqual(status, 200, content)
        return content

    def put(self, lesson, body):
        return self.request("PUT", f"/api/v1/attendance?lesson={lesson}", body)

    def make_marks(self, group=1):
        return [
            {"student_id": item["id"], "status": "present", "reason": ""}
            for item in self.get(f"students?group={group}")
        ]

    def test_rosters_and_timetable(self):
        self.assertEqual(self.get("groups"), [{"id": 1, "name": "ИСП-31"}, {"id": 2, "name": "ИСП-32"}])
        lesson_ids = set()
        for group in (1, 2):
            students = self.get(f"students?group={group}")
            self.assertTrue(14 <= len(students) <= 18)
            names = [student["name"] for student in students]
            self.assertEqual(names, sorted(names))
            for day, size in (("2026-12-15", 3), ("2026-12-19", 2), ("2026-12-20", 0)):
                lessons = self.get(f"schedule?group={group}&date={day}")
                self.assertEqual(len(lessons), size)
                for number, lesson in enumerate(lessons, 1):
                    self.assertEqual(set(lesson), {"id", "number", "subject", "start", "end", "room", "teacher"})
                    self.assertEqual(lesson["number"], number)
                    self.assertRegex(lesson["start"], r"^\d{2}:\d{2}$")
                    self.assertLess(lesson["start"], lesson["end"])
                    self.assertNotIn(lesson["id"], lesson_ids)
                    lesson_ids.add(lesson["id"])

    def test_seed_dates_and_missing_attendance(self):
        for group in (1, 2):
            stats = self.get(f"summary?group={group}&from=2026-12-01&to=2026-12-15")
            self.assertEqual(stats["lessons"], 35)
            self.assertEqual(stats["days"][0]["date"], "2026-12-01")
            self.assertEqual(stats["days"][-1]["date"], "2026-12-15")
            for status in ("present", "late", "absent", "excused"):
                self.assertTrue(any(day[status] > 0 for day in stats["days"]))
            lessons = self.get(f"schedule?group={group}&date=2026-12-15")
            self.assertEqual(self.get(f"attendance?lesson={lessons[0]['id']}")["version"], 1)
            self.assertEqual(self.get(f"attendance?lesson={lessons[1]['id']}"), {"version": 0, "marks": []})

    def test_sunday_seed_uses_first_lesson_on_saturday(self):
        journal = Journal(self.data / "sunday", today=date(2026, 12, 20))
        first, second = schedule(1, date(2026, 12, 19))
        self.assertEqual(journal.attendance(first["id"])["version"], 1)
        self.assertEqual(journal.attendance(second["id"]), {"version": 0, "marks": []})

    def test_save_reload_and_aggregate_inclusive_dates(self):
        marks = self.make_marks()
        marks[0].update(status="excused", reason="Участие в олимпиаде")
        marks[1].update(status="late")
        marks[2].update(status="absent")
        first = schedule(1, date(2026, 12, 16))[0]["id"]
        second = schedule(1, date(2026, 12, 17))[0]["id"]
        for lesson in (first, second):
            status, content, headers = self.put(lesson, {"version": 0, "marks": marks})
            self.assertEqual(status, 200, content)
            self.assertEqual(content, {"version": 1, "marks": marks})
            self.assertEqual(headers["Cache-Control"], "no-store")
        marks[2].update(status="present")
        status, content, _ = self.put(first, {"version": 1, "marks": marks})
        self.assertEqual(status, 200, content)
        self.assertEqual(content["version"], 2)
        self.assertEqual(content, self.get(f"attendance?lesson={first}"))
        reopened = Journal(self.data, today=date(2026, 12, 17))
        self.assertEqual(reopened.attendance(first), content)
        stats = self.get("summary?group=1&from=2026-12-16&to=2026-12-17")
        self.assertEqual(stats["lessons"], 2)
        self.assertEqual(stats["students"][0]["excused"], 2)
        self.assertEqual(stats["students"][1]["late"], 2)
        self.assertEqual(stats["students"][2]["absent"], 1)
        self.assertEqual([row["date"] for row in stats["days"]], ["2026-12-16", "2026-12-17"])
        totals = [sum(row[key] for key in ("present", "late", "absent", "excused")) for row in stats["days"]]
        self.assertEqual(sum(totals), 2 * len(marks))

    def test_zero_summary_contains_all_students_without_other_group(self):
        stats = self.get("summary?group=2&from=2026-12-16&to=2026-12-20")
        self.assertEqual(stats["lessons"], 0)
        self.assertEqual(stats["days"], [])
        self.assertEqual(
            stats["students"],
            [student | dict.fromkeys(("present", "late", "absent", "excused"), 0) for student in self.get("students?group=2")],
        )

    def test_invalid_attendance_is_atomic(self):
        lesson = schedule(1, date(2026, 12, 16))[0]["id"]
        marks = self.make_marks()
        samples = {
            "неполный список": marks[1:],
            "повторяющийся студент": [marks[1], *marks[1:]],
            "студент другой группы": [self.make_marks(2)[0], *marks[1:]],
            "неизвестный статус": [marks[0] | {"status": "other"}, *marks[1:]],
            "уважительная причина отсутствует": [marks[0] | {"status": "excused", "reason": "  "}, *marks[1:]],
            "слишком длинная причина": [marks[0] | {"status": "excused", "reason": "я" * 121}, *marks[1:]],
            "причина у присутствующего": [marks[0] | {"reason": "Семейные обстоятельства"}, *marks[1:]],
        }
        for label, sample in samples.items():
            with self.subTest(case=label):
                status, content, _ = self.put(lesson, {"version": 0, "marks": sample})
                self.assertEqual(status, 400, content)
                self.assertTrue(content["error"])
        self.assertEqual(self.get(f"attendance?lesson={lesson}"), {"version": 0, "marks": []})

    def test_concurrent_save_returns_single_conflict(self):
        marks = self.make_marks()
        lesson = schedule(1, date(2026, 12, 16))[0]["id"]
        barrier = Barrier(2, timeout=3)

        def save():
            barrier.wait()
            return self.put(lesson, {"version": 0, "marks": marks})

        with ThreadPoolExecutor(max_workers=2) as executor:
            requests = (executor.submit(save), executor.submit(save))
            responses = [future.result(timeout=5) for future in requests]
        self.assertEqual(sorted(status for status, _, _ in responses), [200, 409])
        self.assertEqual(self.get(f"attendance?lesson={lesson}")["version"], 1)

    def test_invalid_query_and_unsafe_static_requests(self):
        cases = {
            "/api/v1/unknown": 404,
            "/api/v1/students?group=99": 404,
            "/api/v1/students?group=1&group=2": 400,
            "/api/v1/schedule?group=1&date=2026-02-29": 400,
            "/api/v1/summary?group=1&from=2026-12-31&to=2026-12-01": 400,
            "/api/v1/attendance?lesson=1": 404,
            "/private.txt": 404,
            "/../outside.json": 404,
            "/%2E%2E/outside.json": 404,
            "/..%5Coutside.json": 404,
            "/index.html%3Astream.json": 404,
        }
        for path, expected in cases.items():
            with self.subTest(path=path):
                status, content, _ = self.request("GET", path)
                self.assertEqual(status, expected, content)
                self.assertTrue(content["error"])
        status, content, headers = self.request("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn("Журнал".encode(), content)
        self.assertEqual(headers["X-Content-Type-Options"], "nosniff")
        status, content, headers = self.request("HEAD", "/example.mjs")
        self.assertEqual(status, 200)
        self.assertEqual(content, b"")
        self.assertIn("javascript", headers["Content-Type"])

    def test_log_excludes_query_strings_names_and_reasons(self):
        reason = "Вымышленная причина проверки"
        marks = self.make_marks()
        marks[0].update(status="excused", reason=reason)
        lesson = schedule(1, date(2026, 12, 16))[0]["id"]
        self.put(lesson, {"version": 0, "marks": marks})
        self.request("GET", "/api/v1/groups?personal=FictionalName")
        entries = self.log_output.getvalue()
        self.assertIn("attendance: 200", entries)
        self.assertIn("groups: 400", entries)
        self.assertNotIn(reason, entries)
        self.assertNotIn("FictionalName", entries)
        self.assertNotIn(str(lesson), entries)
