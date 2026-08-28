from __future__ import annotations

import json
import os
import tempfile
import threading
from pathlib import Path
from typing import Any


class StorageError(RuntimeError):
    pass


class JsonStorage:
    """Small JSON repository with process-level locking and atomic writes."""

    def __init__(self, data_dir: Path):
        self.data_dir = data_dir
        self.users_dir = data_dir / "users"
        self.users_file = data_dir / "users.json"
        self._locks: dict[Path, threading.RLock] = {}
        self._locks_guard = threading.Lock()

    def _lock_for(self, path: Path) -> threading.RLock:
        resolved = path.resolve()
        with self._locks_guard:
            return self._locks.setdefault(resolved, threading.RLock())

    def read(self, path: Path) -> dict[str, Any]:
        lock = self._lock_for(path)
        with lock:
            try:
                with path.open("r", encoding="utf-8") as handle:
                    value = json.load(handle)
            except FileNotFoundError as exc:
                raise StorageError(f"Fichier introuvable : {path}") from exc
            except json.JSONDecodeError as exc:
                raise StorageError(
                    f"JSON invalide dans {path} (ligne {exc.lineno}, colonne {exc.colno})."
                ) from exc
            if not isinstance(value, dict):
                raise StorageError(f"Structure JSON invalide dans {path}.")
            return value

    def write_atomic(self, path: Path, payload: dict[str, Any]) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        lock = self._lock_for(path)
        with lock:
            descriptor, temporary_name = tempfile.mkstemp(
                prefix=f".{path.name}.", suffix=".tmp", dir=path.parent
            )
            try:
                with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
                    json.dump(payload, handle, ensure_ascii=False, indent=2)
                    handle.write("\n")
                    handle.flush()
                    os.fsync(handle.fileno())
                os.replace(temporary_name, path)
            except Exception:
                try:
                    os.unlink(temporary_name)
                except FileNotFoundError:
                    pass
                raise

    def user_path(self, user_id: str, filename: str) -> Path:
        if not user_id or any(char not in "abcdefghijklmnopqrstuvwxyz0123456789-_" for char in user_id):
            raise StorageError("Identifiant utilisateur invalide.")
        if filename not in {"words.json", "results.json"}:
            raise StorageError("Fichier utilisateur invalide.")
        return self.users_dir / user_id / filename

