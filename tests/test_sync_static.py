"""Tests that private Museum uploads never enter Vercel's public static tree."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import scripts.sync_static as sync_static


class SyncStaticTests(unittest.TestCase):
    def test_sync_copies_public_assets_but_excludes_uploads(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source = root / "app" / "static"
            target = root / "public" / "static"
            (source / "css").mkdir(parents=True)
            (source / "uploads" / "museum").mkdir(parents=True)
            (source / "css" / "site.css").write_text("body { color: purple; }", encoding="utf-8")
            (source / "uploads" / "museum" / "private.png").write_bytes(b"private image")

            with patch.object(sync_static, "SOURCE", source), patch.object(sync_static, "TARGET", target):
                sync_static.main()

            self.assertTrue((target / "css" / "site.css").is_file())
            self.assertFalse((target / "uploads").exists())


if __name__ == "__main__":
    unittest.main()
