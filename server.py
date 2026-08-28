#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
import logging
import mimetypes
import secrets
import sys
import threading
import time
from http import HTTPStatus
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from server.services.game_service import GameService
from server.services.result_service import ResultService
from server.services.storage import JsonStorage, StorageError
from server.services.user_service import UserService


ROOT = Path(__file__).resolve().parent
PUBLIC = ROOT / "public"
DATA = ROOT / "data"
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
LOGGER = logging.getLogger("semantic-tree")


class App:
    def __init__(self, data_dir: Path = DATA):
        self.storage = JsonStorage(data_dir)
        self.users = UserService(self.storage)
        self.games = GameService(self.storage)
        self.results = ResultService(self.storage)
        self.sessions: dict[str, dict] = {}
        self.session_lock = threading.Lock()

    def initialize(self) -> None:
        self.users.initialize_users()

    def create_session(self, user: dict[str, str]) -> str:
        token = secrets.token_urlsafe(32)
        with self.session_lock:
            self.sessions[token] = {"user": user, "created": time.time()}
        return token

    def user_for(self, token: str | None) -> dict[str, str] | None:
        if not token:
            return None
        with self.session_lock:
            session = self.sessions.get(token)
            if not session:
                return None
            if time.time() - session["created"] > 86_400:
                self.sessions.pop(token, None)
                return None
            return session["user"]


APP = App()


class Handler(BaseHTTPRequestHandler):
    server_version = "SemanticTree/1.0"

    def log_message(self, fmt: str, *args) -> None:
        LOGGER.info("%s %s", self.address_string(), fmt % args)

    def do_GET(self) -> None:
        path = urlparse(self.path).path
        if path.startswith("/api/"):
            self.handle_api("GET", path)
        else:
            self.serve_static(path)

    def do_POST(self) -> None:
        self.handle_api("POST", urlparse(self.path).path)

    def token(self) -> str | None:
        cookie = SimpleCookie(self.headers.get("Cookie", ""))
        morsel = cookie.get("semantic_session")
        return morsel.value if morsel else None

    def current_user(self) -> dict[str, str] | None:
        return APP.user_for(self.token())

    def body(self) -> dict:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError as exc:
            raise StorageError("Requête invalide.") from exc
        if length > 1_500_000:
            raise StorageError("Requête trop volumineuse.")
        try:
            value = json.loads(self.rfile.read(length) or b"{}")
        except json.JSONDecodeError as exc:
            raise StorageError("Corps JSON invalide.") from exc
        if not isinstance(value, dict):
            raise StorageError("Corps JSON invalide.")
        return value

    def json_response(self, payload: dict | list, status: int = 200, cookie: str | None = None) -> None:
        encoded = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        self.wfile.write(encoded)

    def require_user(self) -> dict[str, str] | None:
        user = self.current_user()
        if not user:
            self.json_response({"error": "Authentification requise."}, HTTPStatus.UNAUTHORIZED)
        return user

    def handle_api(self, method: str, path: str) -> None:
        try:
            if method == "POST" and path == "/api/auth/login":
                body = self.body()
                user = APP.users.authenticate(str(body.get("username", "")))
                if not user:
                    self.json_response({"error": "Identifiant inconnu."}, 401)
                    return
                token = APP.create_session(user)
                cookie = f"semantic_session={token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400"
                self.json_response({"success": True, "user": user}, cookie=cookie)
                return
            if method == "POST" and path == "/api/auth/logout":
                token = self.token()
                if token:
                    with APP.session_lock:
                        APP.sessions.pop(token, None)
                self.json_response({"success": True}, cookie="semantic_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0")
                return

            user = self.require_user()
            if not user:
                return
            user_id = user["id"]

            if method == "GET" and path == "/api/me":
                self.json_response({"user": user})
            elif method == "GET" and path == "/api/game/random-word":
                game = APP.games.prepare(user_id)
                self.json_response({"gameId": game.id, "word": game.word})
            elif method == "POST" and path == "/api/game/start":
                game = APP.games.start(user_id, str(self.body().get("gameId", "")))
                self.json_response({"gameId": game.id, "word": game.word, "durationSeconds": APP.games.DURATION_SECONDS, "startedAt": int(game.started_at * 1000)})
            elif method == "POST" and path == "/api/game/result":
                body = self.body()
                game = APP.games.consume(user_id, str(body.get("gameId", "")))
                result = APP.results.save(user_id, game.word, body.get("nodes"))
                self.json_response({"success": True, "result": result}, 201)
            elif method == "GET" and path == "/api/results":
                self.json_response({"results": APP.results.get_results(user_id)})
            elif method == "GET" and path == "/api/stats":
                self.json_response(APP.results.stats(user_id))
            else:
                self.json_response({"error": "Route introuvable."}, 404)
        except StorageError as exc:
            LOGGER.warning("API error on %s: %s", path, exc)
            self.json_response({"error": str(exc)}, 409)
        except Exception:
            LOGGER.exception("Unhandled error on %s", path)
            self.json_response({"error": "Erreur interne du serveur."}, 500)

    def serve_static(self, path: str) -> None:
        relative = "index.html" if path == "/" else path.lstrip("/")
        candidate = (PUBLIC / relative).resolve()
        if PUBLIC.resolve() not in candidate.parents and candidate != PUBLIC.resolve():
            self.send_error(404)
            return
        if not candidate.is_file():
            candidate = PUBLIC / "index.html"
        content = candidate.read_bytes()
        mime = mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
        self.send_response(200)
        self.send_header("Content-Type", f"{mime}; charset=utf-8" if mime.startswith(("text/", "application/javascript")) else mime)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(content)


def main() -> None:
    parser = argparse.ArgumentParser(description="Serveur Semantic Tree")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--check", action="store_true", help="Valide et provisionne les données puis quitte")
    args = parser.parse_args()
    try:
        APP.initialize()
    except StorageError as exc:
        LOGGER.critical("Impossible de démarrer : %s", exc)
        sys.exit(1)
    if args.check:
        print("Configuration et données valides.")
        return
    server = ThreadingHTTPServer((args.host, args.port), Handler)
    LOGGER.info("Semantic Tree disponible sur http://%s:%s", args.host, args.port)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        LOGGER.info("Arrêt du serveur")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
