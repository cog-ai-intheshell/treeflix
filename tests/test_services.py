import json
import tempfile
import unittest
from pathlib import Path

from server.services.result_service import ResultService
from server.services.storage import JsonStorage, StorageError
from server.services.user_service import UserService


class ServiceTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.data = Path(self.temporary.name)
        self.data.mkdir(exist_ok=True)
        (self.data / "users.json").write_text(json.dumps({
            "users": [{"id": "thomas", "username": "Thomas"}],
        }), encoding="utf-8")
        self.storage = JsonStorage(self.data)

    def tearDown(self):
        self.temporary.cleanup()

    def test_provisions_without_overwriting(self):
        users = UserService(self.storage)
        users.initialize_users()
        words = self.data / "users" / "thomas" / "words.json"
        results = self.data / "users" / "thomas" / "results.json"
        self.assertEqual({"words": []}, json.loads(words.read_text(encoding="utf-8")))
        self.assertEqual({"results": []}, json.loads(results.read_text(encoding="utf-8")))
        words.write_text('{"words":["océan"]}', encoding="utf-8")
        users.initialize_users()
        self.assertEqual({"words": ["océan"]}, json.loads(words.read_text(encoding="utf-8")))

    def test_authentication_and_public_shape(self):
        users = UserService(self.storage)
        users.initialize_users()
        self.assertEqual({"id": "thomas", "username": "Thomas"}, users.authenticate("thomas"))
        self.assertIsNone(users.authenticate("inconnu"))

    def test_tree_score_depth_and_history(self):
        users = UserService(self.storage)
        users.initialize_users()
        service = ResultService(self.storage)
        tree = [
            {"id": "r", "word": "animal", "parentId": None},
            {"id": "a", "word": "chien", "parentId": "r"},
            {"id": "b", "word": "labrador", "parentId": "a"},
            {"id": "c", "word": "chat", "parentId": "r"},
        ]
        result = service.save("thomas", "animal", tree)
        self.assertEqual(3, result["nodesCreated"])
        self.assertEqual(2, result["maxDepth"])
        self.assertEqual(1, service.stats("thomas")["numberOfGames"])

    def test_rejects_more_than_three_children(self):
        users = UserService(self.storage)
        users.initialize_users()
        service = ResultService(self.storage)
        tree = [{"id": "r", "word": "root", "parentId": None}]
        tree.extend({"id": str(index), "word": "x", "parentId": "r"} for index in range(4))
        with self.assertRaises(StorageError):
            service.validate_tree(tree, "root")

    def test_corrupt_file_is_not_overwritten(self):
        users = UserService(self.storage)
        users.initialize_users()
        results = self.data / "users" / "thomas" / "results.json"
        results.write_text("{not valid", encoding="utf-8")
        with self.assertRaises(StorageError):
            ResultService(self.storage).get_results("thomas")
        self.assertEqual("{not valid", results.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
