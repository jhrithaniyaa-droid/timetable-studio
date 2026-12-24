"""Minimal WSGI hosting adapter: C engine computes every timetable."""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parent
ASSETS = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/style.css": ("style.css", "text/css; charset=utf-8"),
    "/app.js": ("app.js", "text/javascript; charset=utf-8"),
}
LIMIT = 65535

def reply(start_response, status, body, content_type="text/plain; charset=utf-8"):
    if isinstance(body, str):
        body = body.encode("utf-8")
    start_response(status, [
        ("Content-Type", content_type),
        ("Content-Length", str(len(body))),
        ("Cache-Control", "no-store"),
        ("X-Content-Type-Options", "nosniff"),
        ("Referrer-Policy", "no-referrer"),
        ("X-Frame-Options", "DENY"),
        ("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"),
    ])
    return [body]

def app(environ, start_response):
    method = environ["REQUEST_METHOD"]
    path = environ.get("PATH_INFO", "/")
    if method == "GET" and path in ASSETS:
        file, content_type = ASSETS[path]
        return reply(start_response, "200 OK", (ROOT / file).read_bytes(), content_type)
    if method == "GET" and path == "/health":
        return reply(start_response, "200 OK", "OK")
    if method == "POST" and path == "/generate":
        try:
            size = int(environ.get("CONTENT_LENGTH") or 0)
        except ValueError:
            size = 0
        if size <= 0 or size > LIMIT:
            return reply(start_response, "400 Bad Request", "Invalid input length.")
        body = environ["wsgi.input"].read(size)
        if len(body) != size or b"\0" in body:
            return reply(start_response, "400 Bad Request", "Invalid input.")
        try:
            result = subprocess.run([str(ROOT / "engine")], input=body,
                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=8, check=False)
        except subprocess.TimeoutExpired:
            return reply(start_response, "200 OK", "ERROR\tSearch timed out. Simplify constraints and retry.")
        except OSError:
            return reply(start_response, "503 Service Unavailable", "C scheduling engine unavailable.")
        if result.returncode == 2:
            return reply(start_response, "400 Bad Request", result.stdout)
        if result.returncode != 0:
            return reply(start_response, "500 Internal Server Error", "Scheduling engine failed.")
        return reply(start_response, "200 OK", result.stdout)
    return reply(start_response, "404 Not Found", "Not found.")
