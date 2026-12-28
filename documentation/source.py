"""Markdown parsing and translation units shared with the translation exporter."""

import hashlib
import json
import re
from pathlib import Path

from lxml import html
from markdown_it import MarkdownIt

GUIDES = json.loads(Path(__file__).with_name("guides.json").read_text())


def source_for(route):
    if route in GUIDES:
        return route.removesuffix(".html") + "/README.md"
    return "docs/" + route.removesuffix(".html") + ".md"


def article_path(docs, route):
    source = source_for(route)
    return (
        docs.parent / source if route in GUIDES else docs / source.removeprefix("docs/")
    )


parser = MarkdownIt("commonmark", {"html": False}).enable(["table", "strikethrough"])
cyrillic = re.compile("[а-яё]", re.IGNORECASE)
skip = {"pre", "code", "kbd", "samp", "script", "style"}


def read_article(path):
    tree = html.fragment_fromstring(
        parser.render(path.read_text(encoding="utf8")), create_parent="div"
    )
    for p in tree.xpath("./p"):
        if p.text_content().strip() in ("<details>", "</details>"):
            p.drop_tree()
        elif p.text_content().startswith("<summary>"):
            p.text = (
                p.text_content().removeprefix("<summary>").removesuffix("</summary>")
            )
            p.tag = "strong"
    for n in tree.xpath("./h1/preceding-sibling::p"):
        if n.text_content().strip().startswith("←"):
            n.drop_tree()
    return tree


def units(tree):
    for el in tree.iter():
        if el.tag in skip or any(a.tag in skip for a in el.iterancestors()):
            continue
        for sub, attr in [(el, "text")] + [(ch, "tail") for ch in el]:
            text = getattr(sub, attr)
            if text and cyrillic.search(text):
                yield sub, attr, " ".join(text.split())


def key(s):
    return hashlib.sha256(s.encode("utf8")).hexdigest()[:16]


def corpus(docs, metadata):
    result = {}
    for file in [
        *sorted(docs.rglob("*.md")),
        *(article_path(docs, route) for route in GUIDES),
    ]:
        for _, _, s in units(read_article(file)):
            result[key(s)] = s
    for title, desc in (metadata | GUIDES).values():
        for s in [title.split(" | ")[0], desc]:
            result[key(s)] = s
    return result
