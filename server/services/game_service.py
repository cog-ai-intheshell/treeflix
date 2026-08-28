from __future__ import annotations

import random
import threading
import time
import uuid
from dataclasses import dataclass

from .storage import JsonStorage, StorageError


@dataclass
class PreparedGame:
    id: str
    user_id: str
    word: str
    created_at: float
    started_at: float | None = None


class GameService:
    DURATION_SECONDS = 300

    def __init__(self, storage: JsonStorage):
        self.storage = storage
        self._prepared: dict[str, PreparedGame] = {}
        self._lock = threading.Lock()

    def get_words(self, user_id: str) -> list[str]:
        payload = self.storage.read(self.storage.user_path(user_id, "words.json"))
        words = payload.get("words")
        if not isinstance(words, list):
            raise StorageError("words.json doit contenir un tableau 'words'.")
        clean = [word.strip() for word in words if isinstance(word, str) and word.strip()]
        return clean

    def prepare(self, user_id: str) -> PreparedGame:
        words = self.get_words(user_id)
        if not words:
            raise StorageError("Aucun mot disponible pour cet utilisateur.")
        game = PreparedGame(str(uuid.uuid4()), user_id, random.choice(words), time.time())
        with self._lock:
            self._prune()
            self._prepared[game.id] = game
        return game

    def start(self, user_id: str, game_id: str) -> PreparedGame:
        with self._lock:
            game = self._prepared.get(game_id)
            if not game or game.user_id != user_id:
                raise StorageError("Cette partie n'est plus disponible.")
            if game.started_at is not None:
                raise StorageError("Cette partie a déjà commencé.")
            game.started_at = time.time()
            return game

    def consume(self, user_id: str, game_id: str) -> PreparedGame:
        with self._lock:
            game = self._prepared.get(game_id)
            if not game or game.user_id != user_id or game.started_at is None:
                raise StorageError("Partie invalide ou expirée.")
            elapsed = time.time() - game.started_at
            if elapsed < self.DURATION_SECONDS - 2:
                raise StorageError("Le chronomètre de cette partie n'est pas terminé.")
            return self._prepared.pop(game_id)

    def _prune(self) -> None:
        cutoff = time.time() - 3600
        expired = [key for key, value in self._prepared.items() if value.created_at < cutoff]
        for key in expired:
            del self._prepared[key]

