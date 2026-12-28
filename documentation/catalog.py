"""Export translations for review or safely import an edited catalog."""

import argparse
import json
from pathlib import Path

from source import article_path, corpus, key, read_article, units

folder = Path(__file__).resolve().parent / "i18n"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("language", choices=sorted(p.stem for p in folder.glob("*.json")))
parser.add_argument("--docs", type=Path, default=Path("docs"))
parser.add_argument("--metadata", type=Path, default=Path("scripts/docs-seo.json"))
parser.add_argument("--apply", type=Path)
parser.add_argument("--missing", action="store_true")
args = parser.parse_args()
source = corpus(args.docs, json.loads(args.metadata.read_text()))
target = folder / (args.language + ".json")
words = json.loads(target.read_text())
# Include only overrides that still occur on their original page.
for route in json.loads((folder.parent / "navigation.json").read_text()):
    for page, _, _ in route[1]:
        prefix = page + ":"
        if any(k.startswith(prefix) for k in words):
            for _, _, text in units(read_article(article_path(args.docs, page))):
                scoped = prefix + key(text)
                if scoped in words:
                    source[scoped] = text
if args.apply:
    rows = json.loads(args.apply.read_text())
    for k, row in rows.items():
        if k not in source or row["ru"] != source[k]:
            raise ValueError(f"Source text changed for {k}. Export a fresh catalog.")
        translated = row[args.language]
        if not isinstance(translated, str):
            raise TypeError(f"Invalid translation at {k}")
        if translated.strip():
            words[k] = translated
    target.write_text(
        json.dumps(words, sort_keys=True, ensure_ascii=False, indent=1) + "\n"
    )
else:
    result = {
        k: {"ru": text, args.language: words.get(k, "")}
        for k, text in source.items()
        if not args.missing or not words.get(k)
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
