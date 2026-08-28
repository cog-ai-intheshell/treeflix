from __future__ import annotations

from typing import Any

from .storage import JsonStorage, StorageError


class UserService:
    def __init__(self, storage: JsonStorage):
        self.storage = storage

    def initialize_users(self) -> None:
        data = self.storage.read(self.storage.users_file)
        users = data.get("users")
        if not isinstance(users, list):
            raise StorageError("users.json doit contenir un tableau 'users'.")
        seen: set[str] = set()
        for user in users:
            self._validate_user(user)
            user_id = user["id"]
            if user_id in seen:
                raise StorageError(f"Identifiant utilisateur dupliqué : {user_id}")
            seen.add(user_id)
            directory = self.storage.users_dir / user_id
            directory.mkdir(parents=True, exist_ok=True)
            words = directory / "words.json"
            results = directory / "results.json"
            if not words.exists():
                self.storage.write_atomic(words, {"words": []})
            if not results.exists():
                self.storage.write_atomic(results, {"results": []})

    def _validate_user(self, user: Any) -> None:
        if not isinstance(user, dict):
            raise StorageError("Entrée utilisateur invalide.")
        for key in ("id", "username"):
            if not isinstance(user.get(key), str) or not user[key]:
                raise StorageError(f"Champ utilisateur manquant : {key}")
        self.storage.user_path(user["id"], "words.json")

    def authenticate(self, username: str) -> dict[str, str] | None:
        users = self.storage.read(self.storage.users_file).get("users", [])
        target = username.strip().casefold()
        for user in users:
            if user.get("username", "").casefold() == target:
                return {"id": user["id"], "username": user["username"]}
        return None

    def get_public_user(self, user_id: str) -> dict[str, str] | None:
        users = self.storage.read(self.storage.users_file).get("users", [])
        for user in users:
            if user.get("id") == user_id:
                return {"id": user["id"], "username": user["username"]}
        return None
