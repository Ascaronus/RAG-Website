"""Derive sitemap timestamps from the published history of both repositories."""

import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path


def git(root, *args):
    return subprocess.check_output(["git", *args], cwd=root, encoding="utf-8").strip()


def source_dates(root, paths):
    if git(root, "rev-parse", "--is-shallow-repository") != "false":
        raise ValueError("Sitemap dates require full RAG history (fetch-depth: 0)")
    return {
        route: int(git(root, "log", "--first-parent", "-1", "--format=%ct", "--", path))
        for route, path in paths.items()
    }


def snapshots(root, paths):
    """Replay changed JSON blobs once per commit, including removed overrides."""
    log = git(root, "log", "--first-parent", "--reverse", "--format=%ct", "--raw",
              "--no-abbrev", "--no-renames", "--", *paths)
    files = {}
    timestamp = None
    for line in log.splitlines():
        if not line:
            continue
        if line.isdecimal():
            if timestamp is not None:
                yield timestamp, files.copy()
            timestamp = int(line)
            continue
        change, path = line.split("\t")
        _, _, _, blob, status = change.split()
        files[paths[path]] = {} if status == "D" else json.loads(git(root, "cat-file", "blob", blob))
    if timestamp is not None:
        yield timestamp, files


def guide_dates(lang, sources, unit_keys, paragraph_keys, root=Path(__file__).resolve().parents[1]):
    """Compare the values used by each guide, not the timestamp of the whole catalog."""
    paths = {
        f"documentation/seo/{lang}.json": "seo",
        f"documentation/reviewed/{lang}.json": "reviews",
        "documentation/ui.json": "ui",
        "documentation/related.json": "related",
    }
    if "SOURCES.html" in sources:
        paths["docs/sources.json"] = "source_ids"
        paths[f"docs/spectra/{lang}.json"] = "directory"
    if lang != "ru":
        paths[f"documentation/i18n/{lang}.json"] = "catalog"
    latest = sources.copy()
    previous = {}
    for timestamp, files in snapshots(root, paths):
        reviews = files.get("reviews", {})
        words = files.get("catalog", {}) | reviews.get("units", {})
        seo = files.get("seo", {}).get("pages", {})
        labels = files.get("ui", {}).get(lang, {}).get("pages", {})
        for route in sources:
            paragraphs = reviews.get("paragraphs", {}).get(route, {})
            # Match the renderer's page-specific and shared translation precedence.
            state = (
                seo.get(route), labels.get(route), files.get("related", {}).get(route),
                {k: words.get(route + ":" + k) or words.get(k) for k in unit_keys[route]
                 if route + ":" + k in words or k in words},
                {k: paragraphs[k] for k in paragraph_keys[route] if k in paragraphs},
            )
            if route == "SOURCES.html":
                state += (files.get("source_ids"), files.get("directory", {}).get("directory"))
            if state != previous.get(route, (None, None, None, {}, {})):
                previous[route] = state
                latest[route] = max(sources[route], timestamp)
    return {route: datetime.fromtimestamp(stamp, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            for route, stamp in latest.items()}
