"""Test generated pages, language links, search and exact code preservation."""

import argparse
import json
from pathlib import Path
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree as ET

from build import LANGS, PAGES, REPO, ROOT, SOURCES, landing, route_for
from lxml import html
from source import article_path, read_article


def verify(site, docs):
    records = ET.parse(site / "sitemap.xml").getroot()
    urls = [n.text for n in records.findall("{*}url/{*}loc")]
    assert len(urls) == len(set(urls))
    for link in records.findall("{*}url/{*}link"):
        assert link.get("href") in urls, link.get("href")
    targets = {}
    pending = set()
    samples = 0
    codes = {}
    for page in PAGES:
        tree = read_article(article_path(docs, page))
        codes[page] = [
            c.text_content().removesuffix("\n") for c in tree.xpath(".//pre/code")
        ]
    for lang in LANGS:
        home = site / landing(lang).lstrip("/") / "index.html"
        homepage = html.fromstring(home.read_text())
        assert ROOT + route_for(lang, "README.html") in homepage.xpath("//a/@href")
        assert homepage.xpath('//*[@id="memory"]//a/@href') == [
            ROOT + route_for(lang, "examples/lesson-collector.html"),
            ROOT + route_for(lang, "examples/agent-lessons.html"),
        ]
        for href in homepage.xpath("//a/@href"):
            if href.startswith(ROOT) and urlsplit(href).path.endswith(".html"):
                assert href.split("#")[0] in {
                    ROOT + route_for(lang, p) for p in PAGES
                }, (lang, href)
            if href.startswith("#") and href != "#":
                assert homepage.xpath("//*[@id=$id]", id=href[1:]), (lang, href)
        index = json.loads(
            (site / "doc-assets" / (lang + ".js"))
            .read_text()
            .split("=", 1)[-1]
            .strip()
            .rstrip(";")
        )
        assert {row[1] for row in index} == {"/" + route_for(lang, p) for p in PAGES}
        for page in PAGES:
            path = route_for(lang, page)
            doc = html.fromstring((site / path).read_text())
            assert doc.get("lang") == lang
            article = doc.xpath("//article")[0]
            text = article.text_content()
            if lang == "uk":
                for typo in ("шкіпець", "хіппет", "меасураці", "генативн", "повередення"):
                    assert typo not in text.lower(), (path, typo)
            if page == "examples/agent-lessons.html":
                for token in ("Claude Code", "Codex", "OpenCode", "Gemini CLI", "DeepSeek Harness"):
                    assert token in text, (path, token)
            for fragment in article.xpath(".//text()[not(ancestor::code or ancestor::pre)]"):
                assert not any(bad in fragment for bad in ("�", "▁", "<0xF0>", "□")), path
            assert len(doc.xpath("//article//h1")) == 1, path
            assert (
                len(doc.xpath("//head/title"))
                == len(doc.xpath('//head/meta[@name="description"]'))
                == 1
            )
            assert doc.xpath('//link[@rel="canonical"]/@href') == [ROOT + path]
            if not doc.xpath('//meta[@name="robots"]'):
                assert ROOT + path in urls
            else:
                assert ROOT + path not in urls
            variants = {
                el.get("hreflang"): el.get("href")
                for el in doc.xpath('//link[@rel="alternate"]')
            }
            for other in LANGS:
                target = ROOT + route_for(other, page)
                if target in urls:
                    assert variants[other] == target
                else:
                    assert other not in variants
            assert variants["x-default"] == variants.get("en", variants["ru"])
            assert len(doc.xpath('//*[@id="groups"]//a')) == len(PAGES)
            actual = [c.text_content() for c in doc.xpath("//article//pre/code")]
            assert actual == codes[page], path
            samples += len(actual)
            ids = doc.xpath("//@id")
            assert len(ids) == len(set(ids)), (path, "duplicate id")
            targets[path] = set(ids)
            for href in doc.xpath(
                '//a/@href|//script/@src|//img/@src|//link[@rel="stylesheet"]/@href'
            ):
                if href.startswith(
                    (REPO + "/blob/main/", REPO + "/tree/main/")
                ) and href in doc.xpath("//article//a/@href"):
                    repo_path = urlsplit(href).path.split("/main/", 1)[1].rstrip("/")
                    assert "/docs/" not in repo_path or not repo_path.endswith(".md"), (
                        path,
                        href,
                    )
                    assert repo_path not in SOURCES, (
                        path,
                        href,
                    )
                u = urlsplit(href)
                if u.netloc or u.scheme or u.path.endswith("/"):
                    continue
                destination = u.path.lstrip("/") or path
                assert (site / destination).is_file(), (path, href)
                if u.fragment:
                    pending.add((destination, unquote(u.fragment)))
    for page, anchor in pending:
        assert anchor in targets[page], (page, anchor)
    print(
        f"Verified {len(targets)} guides, {samples} code blocks, {len(pending)} section targets, {len(urls)} sitemap URLs"
    )


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", type=Path, default=Path("_site"))
    ap.add_argument("--docs", type=Path, default=Path("docs"))
    args = ap.parse_args()
    verify(args.site, args.docs)
