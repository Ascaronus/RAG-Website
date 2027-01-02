"""Test generated pages, language links, search and exact code preservation."""

import argparse
import ast
import json
import re
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree as ET

from build import LANGS, PAGES, RELATED, REPO, ROOT, SOURCES, landing, route_for
from lxml import html
from paragraphs import BLOCKS, flatten, identify
from source import article_path, read_article


def verify_preview(doc, url, lang, seen, sitemap, article=False):
    title, = doc.xpath("//head/title/text()")
    desc, = doc.xpath('//head/meta[@name="description"]/@content')
    assert title.strip() and desc.strip() and title != desc, url
    for kind, value in (("title", title), ("description", desc)):
        assert value not in seen[kind], (url, kind, value)
        seen[kind].add(value)
        assert doc.xpath(f'//meta[@property="og:{kind}"]/@content') == [value], url
        assert doc.xpath(f'//meta[@name="twitter:{kind}"]/@content') == [value], url
    assert doc.xpath('//link[@rel="canonical"]/@href') == [url]
    assert doc.xpath('//meta[@property="og:url"]/@content') == [url]
    if url in sitemap:
        for node in doc.xpath("//head/meta[@name]"):
            if node.get("name").lower() in {"robots", "googlebot", "bingbot"}:
                flags = node.get("content", "").lower().replace(",", " ").split()
                assert not {"noindex", "none", "nofollow"}.intersection(flags), url
        links = doc.xpath('//link[@rel="alternate"]')
        variants = {node.get("hreflang"): node.get("href") for node in links}
        assert len(links) == len(variants) and variants == sitemap[url], url
        assert variants[lang] == url
    data = [json.loads(raw) for raw in doc.xpath('//script[@type="application/ld+json"]/text()')]
    by_type = {node["@type"]: node for block in data for node in block.get("@graph", [block])}
    if article:
        obj = by_type["TechArticle"]
        assert obj["description"] == desc and obj["inLanguage"] == lang
        assert obj["mainEntityOfPage"] == obj["url"] == url
        crumbs = by_type["BreadcrumbList"]["itemListElement"]
        assert crumbs[-1]["item"] == url
        assert [item["position"] for item in crumbs] == list(range(1, len(crumbs) + 1))
        assert doc.xpath('//article/div[@class="hero"]/div/p/text()') == [desc]
    else:
        assert {"WebSite", "WebPage", "Organization", "SoftwareApplication"} <= set(by_type)
        assert by_type["WebPage"]["url"] == url and by_type["WebPage"]["description"] == desc


def source_ids(docs):
    """Compare to the checked-out core without executing code from another repo."""
    catalog = docs.parent / "rag/source_catalog.py"
    if not catalog.is_file():
        # A detached documentation preview can still check the published table.
        return None
    module = ast.parse(catalog.read_text(encoding="utf-8"))
    names, = [ast.literal_eval(n.value) for n in module.body
              if isinstance(n, ast.AnnAssign) and isinstance(n.target, ast.Name)
              and n.target.id == "SOURCE_NAMES"]
    # The core GitHub repository loop is independent of the connector registry.
    return set(names) | {"git"}


def verify(site, docs):
    expected = source_ids(docs)
    records = ET.parse(site / "sitemap.xml").getroot()
    urls = [n.text for n in records.findall("{*}url/{*}loc")]
    assert len(urls) == len(set(urls))
    now = datetime.now(timezone.utc)
    for row in records.findall("{*}url"):
        dates = row.findall("{*}lastmod")
        assert len(dates) == 1, row.findtext("{*}loc")
        value = dates[0].text
        stamp = datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
        assert stamp <= now and stamp.strftime("%Y-%m-%dT%H:%M:%SZ") == value, value
    for link in records.findall("{*}url/{*}link"):
        assert link.get("href") in urls, link.get("href")
    sitemap = {
        row.findtext("{*}loc"): {link.get("hreflang"): link.get("href") for link in row.findall("{*}link")}
        for row in records.findall("{*}url")
    }
    for url, variants in sitemap.items():
        assert set(variants) == set(LANGS) | {"x-default"}, url
        assert all(sitemap[other] == variants for other in variants.values()), url
    targets = {}
    pending = set()
    samples = 0
    codes = {}
    result_ranges = {}
    for page in PAGES:
        tree = read_article(article_path(docs, page))
        result_ranges[page] = {
            identify(block) for block in tree.xpath(BLOCKS)
            if "1..20" in flatten(block)[0]
        }
        codes[page] = [
            c.text_content().removesuffix("\n") for c in tree.xpath(".//pre/code")
        ]
    for lang in LANGS:
        reviewed = json.loads(
            (Path(__file__).parent / "reviewed" / f"{lang}.json").read_text()
        )["paragraphs"]
        home = site / landing(lang).lstrip("/") / "index.html"
        homepage = html.fromstring(home.read_text())
        seen = defaultdict(set)
        verify_preview(homepage, ROOT.rstrip("/") + landing(lang), lang, seen, sitemap)
        routes = {link for link in homepage.xpath("//main//a/@href")
                  if link.endswith(".html") and "/" not in link}
        assert len(routes) == 4, (lang, routes)
        for route in routes:
            guide = html.fromstring((home.parent / route).read_text())
            url = ROOT.rstrip("/") + landing(lang) + route
            assert url in sitemap and guide.get("lang") == lang, url
            verify_preview(guide, url, lang, seen, sitemap)
            assert len(guide.xpath("//main//h1[normalize-space()]")) == 1, url
            ids = guide.xpath("//@id")
            assert len(ids) == len(set(ids)), (url, "duplicate HTML ID")
            assert set(guide.xpath('//*[@id="languages"]/a/@href')) == {
                landing(code) + route for code in LANGS
            }, url
            assert all(guide.xpath("//main//a[@href=$target]", target=other)
                       for other in routes - {route}), url
        assert ROOT + route_for(lang, "README.html") in homepage.xpath("//a/@href")
        assert homepage.xpath('//*[@id="memory"]//div[@class="memory-guides"]/a/@href') == [
            ROOT + route_for(lang, "examples/lesson-collector.html"),
            ROOT + route_for(lang, "examples/agent-lessons.html"),
        ]
        catalog = homepage.xpath('//*[@id="source-catalog"]//a/@data-source')
        assert len(catalog) == len(set(catalog)) and catalog, lang
        if expected is not None:
            assert set(catalog) == expected, (lang, "Source catalog drift", expected ^ set(catalog))
        assert homepage.xpath('//*[@class="source-count"]/bdi/text()') == [str(len(catalog))]
        home_ids = homepage.xpath("//@id")
        assert len(home_ids) == len(set(home_ids)), (lang, "duplicate homepage ID")
        assert len(homepage.xpath('//*[@id="languages"]/a')) == len(LANGS)
        assert len(homepage.xpath('//*[@id="tier-list"]/li')) == 9
        for href in homepage.xpath("//a/@href"):
            if href.startswith(ROOT) and urlsplit(href).path.endswith(".html"):
                assert href.split("#")[0] in {
                    ROOT + route_for(lang, p) for p in PAGES
                }, (lang, href)
                link = urlsplit(href)
                if link.fragment:
                    pending.add((link.path.lstrip("/"), unquote(link.fragment)))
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
        headings = set()
        controls = "//header//*[@id]/@id"
        for page in PAGES:
            # A translated result limit must not turn a range into a decimal.
            if lang != "ru":
                for block_id in result_ranges[page]:
                    value = reviewed.get(page, {}).get(block_id, "")
                    plain = re.sub(r"\{\d+\}", "", value)
                    assert re.search(r"(?<!\d)1(?!\d).*?(?<!\d)20(?!\d)", plain), (
                        lang, page, block_id, "Review the 1..20 result limit"
                    )
                    assert not re.search(r"(?<!\d)1[.,]20(?!\d)", plain), (lang, page, block_id)
            path = route_for(lang, page)
            doc = html.fromstring((site / path).read_text())
            assert doc.get("lang") == lang
            if page == "SOURCES.html":
                assert doc.xpath('//*[@id="source-catalog"]//a/@data-source') == catalog
                table = doc.xpath('(//article//table)[1]//tr/td[2]/code/text()')
                assert set(table) == set(catalog), (lang, "Missing source", set(table) ^ set(catalog))
                names = {a.get("data-source"): a.find("bdi").text for a in doc.xpath("//a[@data-source]")}
                for row in doc.xpath("(//article//table)[1]//tr[td]"):
                    key = row.find("td[2]/code").text_content()
                    assert row.find("td/a").text_content() == names[key], (lang, key)
                for key in catalog:
                    setup, = doc.xpath('//*[@data-source=$key]/@href', key=key)
                    assert doc.xpath('//article//h3[@id=$anchor]', anchor=unquote(setup[1:])), (lang, key, setup)
            assert doc.xpath('//header//a[@class="brand"]/@href') == [landing(lang)]
            assert doc.xpath(controls) == homepage.xpath(controls), path
            assert len(doc.xpath('//header//*[@id="contact-list"]/a')) == 3
            assert len(doc.xpath('//header//*[@id="theme"]')) == 1
            assert doc.xpath('//header//*[@id="languages"]/a/@href') == [
                "/" + route_for(code, page) for code in LANGS
            ]
            for href in doc.xpath('//header//a/@href'):
                if href.startswith(landing(lang) + "#"):
                    assert href.split("#")[1] in home_ids or href == landing(lang) + "#donate", href
            assert landing(lang) + "#donate" in doc.xpath('//header//a/@href')
            verify_preview(doc, ROOT + path, lang, seen, sitemap, article=True)
            related = RELATED[page]
            assert page not in related and len(set(related)) == len(related) == 3
            assert doc.xpath('//div[@class="related"]//a/@href') == [
                "/" + route_for(lang, other) for other in related
            ]
            article = doc.xpath("//article")[0]
            text = article.text_content()
            if lang == "en" and page == "integrations.html":
                assert "x-api-key meaningless" not in text.lower(), path
                assert "never leaves the browser" not in text.lower(), path
            if lang == "uk":
                for typo in ("шкіпець", "хіппет", "меасураці", "генативн", "повередення"):
                    assert typo not in text.lower(), (path, typo)
            if page == "examples/agent-lessons.html":
                for token in ("Claude Code", "Codex", "OpenCode", "Gemini CLI", "DeepSeek Harness"):
                    assert token in text, (path, token)
            for fragment in article.xpath(".//text()[not(ancestor::code or ancestor::pre)]"):
                assert not any(bad in fragment for bad in ("�", "▁", "<0xF0>", "□")), path
            headline, = doc.xpath("//h1")
            name = " ".join(headline.text_content().split())
            assert name and name not in headings, (path, name)
            headings.add(name)
            assert (
                len(doc.xpath("//head/title"))
                == len(doc.xpath('//head/meta[@name="description"]'))
                == 1
            )
            assert doc.xpath('//link[@rel="canonical"]/@href') == [ROOT + path]
            if not doc.xpath('//meta[@name="robots" and contains(@content,"noindex")]'):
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
