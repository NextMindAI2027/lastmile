import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app.core.config import Settings
from app.core.storage import resolve_stored_path, stored_path_for


class StoragePathTests(unittest.TestCase):
    def test_absolute_documents_dir_is_respected(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            settings = Settings(
                storage_root="",
                documents_dir=directory,
                user_photos_dir=directory,
                _env_file=None,
            )

            self.assertEqual(Path(directory).resolve(), settings.documents_path)
            self.assertEqual(Path(directory).resolve(), settings.user_photos_path)

    def test_relative_paths_use_storage_root(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            settings = Settings(
                storage_root=directory,
                documents_dir="docs",
                user_photos_dir="photos",
                _env_file=None,
            )

            self.assertEqual(
                (Path(directory) / "docs").resolve(),
                settings.documents_path,
            )
            self.assertEqual(
                (Path(directory) / "photos").resolve(),
                settings.user_photos_path,
            )

    def test_stored_path_round_trip(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            absolute = Path(directory) / "file.pdf"
            with patch(
                "app.core.storage.settings",
                Settings(storage_root=directory, _env_file=None),
            ):
                stored = stored_path_for(absolute)
                self.assertEqual("file.pdf", stored)
                self.assertEqual(absolute.resolve(), resolve_stored_path(stored).resolve())


if __name__ == "__main__":
    unittest.main()
