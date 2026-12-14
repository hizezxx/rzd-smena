"""Serve the packaged Storybook on the loopback interface."""

import argparse
import errno
import socket
from functools import partial
from http.client import HTTPConnection
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import webbrowser


HOST = "127.0.0.1"
ROOT = Path(__file__).resolve().parent


class LocalServer(ThreadingHTTPServer):
    allow_reuse_address = False

    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def open_when_ready(port, url):
    connection = HTTPConnection(HOST, port, timeout=5)
    try:
        connection.request("GET", "/index.html")
        if connection.getresponse().status == 200:
            webbrowser.open(url)
    except (OSError, webbrowser.Error):
        print("Open the address printed above in a browser.", flush=True)
    finally:
        connection.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=6006, help="Local port (default: 6006)")
    parser.add_argument("--no-browser", action="store_true", help="Serve without opening a browser")
    args = parser.parse_args()
    if not all((ROOT / name).is_file() for name in ("index.html", "iframe.html", "index.json")):
        parser.exit(1, "Storybook build is missing or incomplete.\n")

    handler = partial(SimpleHTTPRequestHandler, directory=ROOT)
    try:
        server = LocalServer((HOST, args.port), handler)
    except OSError as error:
        if error.errno != errno.EADDRINUSE and getattr(error, "winerror", None) not in (10013, 10048):
            raise
        server = LocalServer((HOST, 0), handler)

    with server:
        port = server.server_port
        url = f"http://{HOST}:{port}/?path=/story/catalog--overview"
        print(url, flush=True)
        if not args.no_browser:
            Thread(target=open_when_ready, args=(port, url), daemon=True).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
