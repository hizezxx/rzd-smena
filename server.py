"""Локальный HTTP-сервер электронного журнала К2-04."""

import argparse
import json
import logging
import re
import sqlite3
import webbrowser
from datetime import date
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Timer
from urllib.parse import parse_qs, unquote, urlsplit

from demo import GROUPS, lesson_details, schedule
from storage import InvalidMarks, Journal, VersionConflict


ROOT = Path(__file__).resolve().parent
HOST = "127.0.0.1"
MAX_BODY = 64 * 1024
STATIC_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".woff2": "font/woff2",
    ".json": "application/json; charset=utf-8",
}
ROUTES = {
    "/api/v1/groups": ("groups", ()),
    "/api/v1/students": ("students", ("group",)),
    "/api/v1/schedule": ("schedule", ("group", "date")),
    "/api/v1/attendance": ("attendance", ("lesson",)),
    "/api/v1/summary": ("summary", ("group", "from", "to")),
}


class RequestError(Exception):
    def __init__(self, status, message):
        self.status = status
        self.message = message


def parse_date(value):
    if re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        try:
            return date.fromisoformat(value)
        except ValueError:
            pass
    raise RequestError(400, "Укажите существующую дату в формате ГГГГ-ММ-ДД.")


def parse_id(value):
    if re.fullmatch(r"[0-9]{1,10}", value) and int(value) > 0:
        return int(value)
    raise RequestError(400, "Идентификатор должен быть положительным целым числом.")


def parse_parameters(query, expected):
    try:
        values = parse_qs(query, keep_blank_values=True, strict_parsing=True, errors="strict", max_num_fields=4)
    except ValueError as error:
        raise RequestError(400, "Недопустимый формат параметров запроса.") from error
    if set(values) != set(expected) or any(len(value) != 1 for value in values.values()):
        raise RequestError(400, "Передайте каждый из требуемых параметров запроса один раз.")
    return {name: items[0] for name, items in values.items()}


def unique_json_properties(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Повторяющееся поле JSON.")
        result[key] = value
    return result


class JournalServer(ThreadingHTTPServer):
    allow_reuse_address = True

    def __init__(self, address, journal, web_dir, logger):
        self.journal = journal
        self.web_dir = Path(web_dir).resolve()
        self.logger = logger
        super().__init__(address, JournalHandler)


class JournalHandler(BaseHTTPRequestHandler):
    server_version = "Journal"
    sys_version = ""
    operation = "http"

    def do_GET(self):
        self.handle_request("GET")

    def do_HEAD(self):
        self.handle_request("HEAD")

    def do_PUT(self):
        self.handle_request("PUT")

    def handle_request(self, method):
        try:
            parts = urlsplit(self.path)
            if parts.scheme or parts.netloc or parts.fragment or not parts.path.startswith("/"):
                raise RequestError(400, "Недопустимый адрес запроса.")
            if parts.path.startswith("/api/"):
                self.operation = "api"
                route = ROUTES.get(parts.path)
                if route is None:
                    raise RequestError(404, "Раздел API не найден.")
                self.operation, expected = route
                if method == "PUT" and self.operation != "attendance":
                    raise RequestError(405, "Этот раздел доступен для чтения.")
                result = self.dispatch(method, parse_parameters(parts.query, expected))
                self.send_json(200, result)
            elif method in ("GET", "HEAD"):
                self.operation = "static"
                self.serve_static(parts.path)
            else:
                raise RequestError(405, "Изменение файлов через HTTP не поддерживается.")
        except RequestError as error:
            self.send_json(error.status, {"error": error.message})
        except InvalidMarks as error:
            self.send_json(400, {"error": str(error)})
        except VersionConflict as error:
            self.send_json(409, {"error": str(error)})
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except (UnicodeError, ValueError):
            self.send_json(400, {"error": "Недопустимый адрес или данные запроса."})
        except Exception as error:
            self.server.logger.error("Внутренняя ошибка (%s)", type(error).__name__)
            self.send_json(500, {"error": "Не удалось выполнить запрос. Попробуйте ещё раз."})

    def dispatch(self, method, parameters):
        journal = self.server.journal
        if self.operation == "groups":
            return journal.groups()
        if self.operation == "attendance":
            lesson_id = parse_id(parameters["lesson"])
            details = lesson_details(lesson_id)
            if details is None:
                raise RequestError(404, "Занятие не найдено.")
            if method == "PUT":
                group_id, day = details
                return journal.save_attendance(lesson_id, group_id, day, self.read_json())
            return journal.attendance(lesson_id)

        group_id = parse_id(parameters["group"])
        if group_id not in GROUPS:
            raise RequestError(404, "Группа не найдена.")
        if self.operation == "students":
            return journal.students(group_id)
        if self.operation == "schedule":
            return schedule(group_id, parse_date(parameters["date"]))

        start, end = parse_date(parameters["from"]), parse_date(parameters["to"])
        if start > end:
            raise RequestError(400, "Начальная дата должна быть раньше конечной или совпадать с ней.")
        return journal.summary(group_id, start, end)

    def read_json(self):
        sizes = self.headers.get_all("Content-Length", [])
        if self.headers.get("Transfer-Encoding") is not None or len(sizes) != 1:
            raise RequestError(400, "Не удалось определить длину тела запроса.")
        if not re.fullmatch(r"[0-9]{1,10}", sizes[0]):
            raise RequestError(400, "Некорректная длина тела запроса.")
        length = int(sizes[0])
        if length > MAX_BODY:
            raise RequestError(413, "Запрос превышает допустимый размер.")
        try:
            self.connection.settimeout(5)
            raw = self.rfile.read(length)
            if len(raw) != length:
                raise ValueError("Неполное тело запроса.")
            return json.loads(raw.decode("utf-8"), object_pairs_hook=unique_json_properties)
        except TimeoutError as error:
            raise RequestError(408, "Истекло время ожидания данных запроса.") from error
        except (ValueError, RecursionError) as error:
            raise RequestError(400, "Передайте корректный JSON в кодировке UTF-8.") from error

    def serve_static(self, encoded_path):
        path = unquote(encoded_path, errors="strict")
        pieces = ["index.html"] if path == "/" else path[1:].split("/")
        if any(
            not part
            or part.endswith((".", " "))
            or any(character in part for character in '\\:<>"|?*')
            or any(ord(character) < 32 for character in part)
            for part in pieces
        ):
            raise RequestError(404, "Файл не найден.")
        content_type = STATIC_TYPES.get(Path(pieces[-1]).suffix.lower())
        if content_type is None:
            raise RequestError(404, "Файл не найден.")
        try:
            candidate = self.server.web_dir.joinpath(*pieces).resolve()
            if (
                not candidate.is_relative_to(self.server.web_dir)
                or candidate.suffix.lower() not in STATIC_TYPES
                or not candidate.is_file()
            ):
                raise RequestError(404, "Файл не найден.")
            content = candidate.read_bytes()
        except (OSError, RuntimeError) as error:
            raise RequestError(404, "Файл не найден.") from error
        self.send_content(200, content, content_type, "no-cache")

    def send_json(self, status, payload):
        content = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_content(status, content, "application/json; charset=utf-8", "no-store")

    def send_content(self, status, content, content_type, cache_control):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", cache_control)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command != "HEAD":
            try:
                self.wfile.write(content)
            except (BrokenPipeError, ConnectionResetError, TimeoutError):
                self.close_connection = True

    def send_error(self, code, message=None, explain=None):
        self.close_connection = True
        label = "Метод запроса не поддерживается." if code == HTTPStatus.NOT_IMPLEMENTED else "Некорректный HTTP-запрос."
        self.send_json(code, {"error": label})

    def log_request(self, code="-", size="-"):
        self.server.logger.info("Запрос %s: %s", self.operation, code)

    def log_message(self, format, *args):
        # Сообщения стандартного обработчика могут содержать исходную строку запроса.
        return


def main(argv=None):
    parser = argparse.ArgumentParser(description="Электронный журнал посещаемости К2-04")
    parser.add_argument("--port", type=int, default=8765, help="порт локального сервера (по умолчанию 8765)")
    parser.add_argument("--data-dir", type=Path, default=ROOT / "data", help="папка базы данных и журнала событий")
    parser.add_argument("--open", action="store_true", help="открыть журнал в браузере")
    args = parser.parse_args(argv)
    if not 1 <= args.port <= 65535:
        parser.error("Порт должен быть в диапазоне от 1 до 65535.")

    try:
        journal = Journal(args.data_dir)
        logging.basicConfig(
            filename=args.data_dir / "app.log",
            encoding="utf-8",
            level=logging.INFO,
            format="%(asctime)s %(levelname)s %(message)s",
        )
        logger = logging.getLogger("journal")
        server = JournalServer((HOST, args.port), journal, ROOT / "web", logger)
    except (OSError, sqlite3.Error) as error:
        parser.exit(1, f"Не удалось запустить журнал: {error}\n")

    address = f"http://{HOST}:{args.port}/"
    print(f"Электронный журнал запущен. Адрес: {address}", flush=True)
    logger.info("Сервер запущен на локальном порту %s", args.port)
    if args.open:
        browser = Timer(0.15, webbrowser.open, args=(address,))
        browser.daemon = True
        browser.start()
    with server:
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            logger.info("Сервер остановлен")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
