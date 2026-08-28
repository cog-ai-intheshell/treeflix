from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from .storage import JsonStorage, StorageError


class ResultService:
    MAX_NODES = 5_000

    def __init__(self, storage: JsonStorage):
        self.storage = storage

    def get_results(self, user_id: str) -> list[dict[str, Any]]:
        payload = self.storage.read(self.storage.user_path(user_id, "results.json"))
        results = payload.get("results")
        if not isinstance(results, list):
            raise StorageError("results.json doit contenir un tableau 'results'.")
        return sorted(results, key=lambda item: item.get("date", ""), reverse=True)

    def validate_tree(self, nodes: Any, root_word: str) -> tuple[list[dict[str, Any]], int, int]:
        if not isinstance(nodes, list) or not nodes or len(nodes) > self.MAX_NODES:
            raise StorageError("Arbre invalide.")
        normalized: list[dict[str, Any]] = []
        by_id: dict[str, dict[str, Any]] = {}
        child_counts: dict[str, int] = {}
        for raw in nodes:
            if not isinstance(raw, dict):
                raise StorageError("Nœud invalide.")
            node_id = str(raw.get("id", ""))[:80]
            word = str(raw.get("word", "")).strip()[:80]
            parent_id = raw.get("parentId")
            parent_id = str(parent_id)[:80] if parent_id is not None else None
            if not node_id or not word or node_id in by_id:
                raise StorageError("Nœud invalide ou dupliqué.")
            node = {"id": node_id, "word": word, "parentId": parent_id}
            by_id[node_id] = node
            normalized.append(node)
        roots = [node for node in normalized if node["parentId"] is None]
        if len(roots) != 1 or roots[0]["word"].casefold() != root_word.casefold():
            raise StorageError("La racine de l'arbre est invalide.")
        depths = {roots[0]["id"]: 0}
        unresolved = [node for node in normalized if node["parentId"] is not None]
        while unresolved:
            progressed = False
            for node in unresolved[:]:
                parent_id = node["parentId"]
                if parent_id in depths:
                    child_counts[parent_id] = child_counts.get(parent_id, 0) + 1
                    if child_counts[parent_id] > 3:
                        raise StorageError("Un nœud ne peut pas avoir plus de 3 enfants.")
                    depths[node["id"]] = depths[parent_id] + 1
                    unresolved.remove(node)
                    progressed = True
            if not progressed:
                raise StorageError("L'arbre contient une branche orpheline ou un cycle.")
        return normalized, len(normalized) - 1, max(depths.values(), default=0)

    def save(self, user_id: str, root_word: str, nodes: Any) -> dict[str, Any]:
        tree, score, max_depth = self.validate_tree(nodes, root_word)
        path = self.storage.user_path(user_id, "results.json")
        lock = self.storage._lock_for(path)
        with lock:
            payload = self.storage.read(path)
            results = payload.get("results")
            if not isinstance(results, list):
                raise StorageError("results.json doit contenir un tableau 'results'.")
            result = {
                "id": str(uuid.uuid4()),
                "date": datetime.now().astimezone().isoformat(timespec="seconds"),
                "rootWord": root_word,
                "nodesCreated": score,
                "maxDepth": max_depth,
                "durationSeconds": 300,
                "tree": tree,
            }
            results.append(result)
            self.storage.write_atomic(path, {"results": results})
            return result

    def stats(self, user_id: str) -> dict[str, float | int]:
        results = self.get_results(user_id)
        scores = [int(item.get("nodesCreated", 0)) for item in results]
        depths = [int(item.get("maxDepth", 0)) for item in results]
        return {
            "bestScore": max(scores, default=0),
            "averageScore": round(sum(scores) / len(scores), 1) if scores else 0,
            "lastScore": scores[0] if scores else 0,
            "numberOfGames": len(scores),
            "averageDepth": round(sum(depths) / len(depths), 1) if depths else 0,
            "bestDepth": max(depths, default=0),
        }
