"""Exercise sitemap dates against real Git commits with fixed UTC times."""

import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from lastmod import guide_dates, source_dates


class LastmodTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        subprocess.run(["git", "init", "-q"], cwd=self.root, check=True)

    def commit(self, day, path, data):
        file = self.root / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(json.dumps(data))
        subprocess.run(["git", "add", path], cwd=self.root, check=True)
        env = dict(os.environ, GIT_COMMITTER_DATE=f"2025-01-{day:02}T12:00:00Z")
        subprocess.run(
            ["git", "-c", "user.name=Test", "-c", "user.email=test@example.com",
             "commit", "-qm", "test input"], cwd=self.root, env=env, check=True,
        )

    def test_only_affected_pages_change(self):
        paths = {"one": "docs/one.md", "two": "docs/two.md"}
        keys = {"one": {"a"}, "two": {"b"}}
        blocks = {"one": {"p"}, "two": set()}

        def dates(lang="en"):
            sources = source_dates(self.root, paths)
            return guide_dates(lang, sources, keys, blocks, self.root)

        self.commit(1, paths["one"], "first")
        self.commit(2, paths["two"], "second")
        catalog = "documentation/i18n/en.json"
        self.commit(3, catalog, {"a": "first", "b": "second"})
        self.commit(4, paths["two"], "revision")
        self.commit(5, catalog, {"a": "updated", "b": "second"})
        self.assertEqual(dates(), {"one": "2025-01-05T12:00:00Z", "two": "2025-01-04T12:00:00Z"})
        self.assertEqual(dates("ru")["one"], "2025-01-01T12:00:00Z")
        self.commit(6, "documentation/seo/en.json", {"pages": {"two": {"title": "T"}}})
        review = "documentation/reviewed/en.json"
        self.commit(7, review, {"paragraphs": {"one": {"p": "fixed"}}})
        self.commit(8, review, {})
        expected = {"one": "2025-01-08T12:00:00Z", "two": "2025-01-06T12:00:00Z"}
        self.assertEqual(dates(), expected)
        self.commit(9, "unrelated.txt", "no content change")
        self.assertEqual(dates(), expected)
