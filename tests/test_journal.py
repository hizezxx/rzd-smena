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

    def put(self, slot, body):
        return self.request("PUT", f"/api/v1/attendance?slot={slot}", body)

    def make_marks(self, sector=1):
        return [
            {"employee_id": item["id"], "status": "present", "reason": ""}
            for item in self.get(f"employees?sector={sector}")
        ]

    def test_rosters_and_timetable(self):
        self.assertEqual(self.get("sectors"), [{"id": 1, "name": "Поддержка"}, {"id": 2, "name": "Сети"}])
        slot_ids = set()
        for sector in (1, 2):
            employees = self.get(f"employees?sector={sector}")
            size = {1: 16, 2: 15}[sector]
            self.assertEqual(len(employees), size)
            self.assertEqual([employee["id"] for employee in employees], list(range(sector * 100 + 1, sector * 100 + size + 1)))
            names = [employee["name"] for employee in employees]
            self.assertEqual(names, sorted(names))
            for day, size in (("2026-12-15", 3), ("2026-12-19", 2), ("2026-12-20", 0)):
                slots = self.get(f"schedule?sector={sector}&date={day}")
                self.assertEqual(len(slots), size)
                for number, slot in enumerate(slots, 1):
                    self.assertEqual(set(slot), {"id", "number", "task", "start", "end", "location", "lead"})
                    self.assertEqual(slot["number"], number)
                    expected_times = (("08:00", "11:00"), ("11:00", "13:00"), ("14:00", "17:00"))
                    self.assertEqual((slot["start"], slot["end"]), expected_times[number - 1])
                    self.assertNotIn(slot["id"], slot_ids)
                    slot_ids.add(slot["id"])

    def test_seed_dates_and_missing_attendance(self):
        for sector in (1, 2):
            stats = self.get(f"summary?sector={sector}&from=2026-12-01&to=2026-12-15")
            self.assertEqual(stats["slots"], 35)
            self.assertEqual(stats["days"][0]["date"], "2026-12-01")
            self.assertEqual(stats["days"][-1]["date"], "2026-12-15")
            for status in ("present", "late", "absent", "excused"):
                self.assertTrue(any(day[status] > 0 for day in stats["days"]))
            slots = self.get(f"schedule?sector={sector}&date=2026-12-15")
            first = self.get(f"attendance?slot={slots[0]['id']}")
            self.assertEqual(first["version"], 1)
            self.assertIn("Выезд в филиал", [mark["reason"] for mark in first["marks"]])
            self.assertEqual(self.get(f"attendance?slot={slots[1]['id']}"), {"version": 0, "marks": []})

    def test_sunday_seed_uses_first_slot_on_saturday(self):
        journal = Journal(self.data / "sunday", today=date(2026, 12, 20))
        first, second = schedule(1, date(2026, 12, 19))
        self.assertEqual(journal.attendance(first["id"])["version"], 1)
        self.assertEqual(journal.attendance(second["id"]), {"version": 0, "marks": []})

    def test_save_reload_and_aggregate_inclusive_dates(self):
        marks = self.make_marks()
        marks[0].update(status="excused", reason="Выезд в филиал")
        marks[1].update(status="late")
        marks[2].update(status="absent")
        first = schedule(1, date(2026, 12, 16))[0]["id"]
        second = schedule(1, date(2026, 12, 17))[0]["id"]
        for slot in (first, second):
            status, content, headers = self.put(slot, {"version": 0, "marks": marks})
            self.assertEqual(status, 200, content)
            self.assertEqual(content, {"version": 1, "marks": marks})
            self.assertEqual(headers["Cache-Control"], "no-store")
        marks[2].update(status="present")
        status, content, _ = self.put(first, {"version": 1, "marks": marks})
        self.assertEqual(status, 200, content)
        self.assertEqual(content["version"], 2)
        self.assertEqual(content, self.get(f"attendance?slot={first}"))
        reopened = Journal(self.data, today=date(2026, 12, 17))
        self.assertEqual(reopened.attendance(first), content)
        stats = self.get("summary?sector=1&from=2026-12-16&to=2026-12-17")
        self.assertEqual(stats["slots"], 2)
        self.assertEqual(stats["employees"][0]["excused"], 2)
        self.assertEqual(stats["employees"][1]["late"], 2)
        self.assertEqual(stats["employees"][2]["absent"], 1)
        self.assertEqual([row["date"] for row in stats["days"]], ["2026-12-16", "2026-12-17"])
        totals = [sum(row[key] for key in ("present", "late", "absent", "excused")) for row in stats["days"]]
        self.assertEqual(sum(totals), 2 * len(marks))

    def test_zero_summary_contains_all_employees_without_other_sector(self):
        stats = self.get("summary?sector=2&from=2026-12-16&to=2026-12-20")
        self.assertEqual(stats["slots"], 0)
        self.assertEqual(stats["days"], [])
        self.assertEqual(
            stats["employees"],
            [employee | dict.fromkeys(("present", "late", "absent", "excused"), 0) for employee in self.get("employees?sector=2")],
        )

    def test_invalid_attendance_is_atomic(self):
        slot = schedule(1, date(2026, 12, 16))[0]["id"]
        marks = self.make_marks()
        samples = {
            "неполный список": marks[1:],
            "повторяющийся сотрудник": [marks[1], *marks[1:]],
            "сотрудник другого сектора": [self.make_marks(2)[0], *marks[1:]],
            "неизвестный статус": [marks[0] | {"status": "other"}, *marks[1:]],
            "причина отсутствует": [marks[0] | {"status": "excused", "reason": "  "}, *marks[1:]],
            "слишком длинная причина": [marks[0] | {"status": "excused", "reason": "я" * 121}, *marks[1:]],
            "причина у присутствующего": [marks[0] | {"reason": "Семейные обстоятельства"}, *marks[1:]],
        }
        for label, sample in samples.items():
            with self.subTest(case=label):
                status, content, _ = self.put(slot, {"version": 0, "marks": sample})
                self.assertEqual(status, 400, content)
                self.assertTrue(content["error"])
        self.assertEqual(self.get(f"attendance?slot={slot}"), {"version": 0, "marks": []})

    def test_concurrent_save_returns_single_conflict(self):
        marks = self.make_marks()
        slot = schedule(1, date(2026, 12, 16))[0]["id"]
        barrier = Barrier(2, timeout=3)

        def save():
            barrier.wait()
            return self.put(slot, {"version": 0, "marks": marks})

        with ThreadPoolExecutor(max_workers=2) as executor:
            requests = (executor.submit(save), executor.submit(save))
            responses = [future.result(timeout=5) for future in requests]
        self.assertEqual(sorted(status for status, _, _ in responses), [200, 409])
        self.assertEqual(self.get(f"attendance?slot={slot}")["version"], 1)

    def test_invalid_query_and_unsafe_static_requests(self):
        cases = {
            "/api/v1/unknown": 404,
            "/api/v1/employees?sector=99": 404,
            "/api/v1/employees?sector=1&sector=2": 400,
            "/api/v1/schedule?sector=1&date=2026-02-29": 400,
            "/api/v1/summary?sector=1&from=2026-12-31&to=2026-12-01": 400,
            "/api/v1/attendance?slot=1": 404,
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
        slot = schedule(1, date(2026, 12, 16))[0]["id"]
        self.put(slot, {"version": 0, "marks": marks})
        self.request("GET", "/api/v1/sectors?personal=FictionalName")
        entries = self.log_output.getvalue()
        self.assertIn("attendance: 200", entries)
        self.assertIn("sectors: 400", entries)
        self.assertNotIn(reason, entries)
        self.assertNotIn("FictionalName", entries)
        self.assertNotIn(str(slot), entries)
