"""Generate localized static documentation beside the rendered landing pages."""

import argparse
import hashlib
import html as ht
import json
import posixpath
import re
import shutil
import sys
from copy import deepcopy
from functools import lru_cache
from pathlib import Path
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree as ET

from lxml import html
from lastmod import guide_dates, source_dates
from paragraphs import BLOCKS, boundaries, identify, overrides
from paragraphs import replace as replace_paragraph
from pygments import highlight
from pygments.formatters import HtmlFormatter
from pygments.lexers import get_lexer_by_name
from pygments.util import ClassNotFound
from source import GUIDES, article_path, key, read_article, source_for, units

HERE = Path(__file__).resolve().parent
ROOT = "https://ragengine.dev/"
REPO = "https://github.com/Ascaronus/RAG"
NAV = json.loads((HERE / "navigation.json").read_text())
ICONS = json.loads((HERE / "icons.json").read_text())
RELATED = json.loads((HERE / "related.json").read_text())
UI = json.loads((HERE / "ui.json").read_text())
LANGS = list(UI)
PAGES = {route: (n, icon) for n, (_, rows) in enumerate(NAV) for route, icon, _ in rows}
SOURCES = {source_for(route): route for route in PAGES}
SOURCES.update(
    {source_for(route).removesuffix("/README.md"): route for route in GUIDES}
)


@lru_cache(maxsize=12)
def versioned(path):
    version = hashlib.sha256(path.read_bytes()).hexdigest()[:12]
    return f"{path.name}?v={version}"


DOC_STYLE = versioned(HERE / "layout.css")
DOC_INTERACTION = versioned(HERE / "actions.js")
DIRECTORY = HERE.parent / "docs" / "rag-page"
DIRECTORY_HEAD = (
    f'<link rel="stylesheet" href="/rag-page/{versioned(DIRECTORY / "directory.css")}">\n'
    f'<script defer src="/rag-page/{versioned(DIRECTORY / "directory.js")}"></script>'
)
TEMPLATE = (HERE / "template.html").read_text()
esc = ht.escape
NS = "http://www.sitemaps.org/schemas/sitemap/0.9"
X = "http://www.w3.org/1999/xhtml"
ET.register_namespace("", NS)
ET.register_namespace("xhtml", X)


def route_for(lang, route):
    return route if lang == "ru" else lang + "/" + route


def landing(lang):
    return "/" if lang == "en" else "/" + lang + "/"


def icon(name):
    return f'<svg class="ic {name}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="{ICONS[name]}"/></svg>'


def markup(el):
    return html.tostring(el, encoding="unicode", with_tail=False)


def anchor_ids(tree):
    used = set()
    for h in tree.xpath(".//h2|.//h3|.//h4|.//h5|.//h6"):
        title = h.text_content().strip().lower()
        name = re.sub(r"[^\w\s-]", "", title).replace(" ", "-") or "section"
        name = re.sub("-+", "-", name)
        ident = name
        n = 0
        while ident in used:
            n += 1
            ident = f"{name}-{n}"
        used.add(ident)
        h.set("id", ident)


def uncovered(tree, route, paragraphs, words, required):
    """Whole-block translations replace prose, but not nested lists or link labels."""
    absent = {k for k in required if not (words.get(k) or words.get(route + ":" + k))}
    if not absent or route not in paragraphs:
        return absent
    copy = deepcopy(tree)
    before = {key(text) for _, _, text in units(copy)}
    for node, translation in overrides(copy, route, paragraphs):
        # Preserve every inline object, including links with translatable labels.
        slots = re.findall(r"\{\d+\}", translation)
        replace_paragraph(node, " ".join(slots))
    remaining = {key(text) for _, _, text in units(copy)}
    return absent - (before - remaining)


def translate(tree, words, lang, route):
    for el, attr, text in units(tree):
        item = key(text)
        edited = words.get(route + ":" + item)
        new = edited or words.get(item)
        if not new:
            continue
        src = getattr(el, attr)
        new = boundaries(text, new)
        if not new:
            setattr(el, attr, " " if src.strip() else src)
            continue
        # Inline emphasis, code and links split text nodes at word boundaries.
        start = src[0].isspace()
        end = src[-1].isspace()
        if lang in {"zh-CN", "zh-TW", "ja"}:
            start = start and new[0].isascii()
            end = end and new[-1].isascii()
        else:
            if attr == "tail" and src[0] in ",;:." and new[0].isalnum():
                start = True
            if new[0] in ",.;:!?)]}，。；、！？）»":
                start = False
            if new[-1] in "([{（«":
                end = False
        setattr(el, attr, (" " if start else "") + new + (" " if end else ""))


def rewrite_links(tree, lang, route, titles):
    # Some guides use inline repository paths instead of Markdown links.
    for code in tree.xpath(".//code[not(ancestor::a or ancestor::pre)]"):
        target = code.text_content().rstrip("/")
        if target in SOURCES and SOURCES[target] in GUIDES and SOURCES[target] != route:
            code.tag = "a"
            code.set("href", "/" + route_for(lang, SOURCES[target]))
    for a in tree.xpath(".//a[@href]"):
        link = a.get("href")
        file, sep, frag = link.partition("#")
        if file.startswith(ROOT + "ru/"):
            a.set("href", landing(lang) + file[len(ROOT + "ru/") :] + sep + frag)
            continue
        if file.startswith(ROOT) and file[len(ROOT) :] in PAGES:
            a.set("href", "/" + route_for(lang, file[len(ROOT) :]) + sep + frag)
            continue
        if file.startswith((REPO + "/tree/main/", REPO + "/blob/main/")):
            target = file.split("/main/", 1)[1].rstrip("/")
        elif not file or file.startswith("/") or urlsplit(file).scheme:
            continue
        else:
            target = posixpath.normpath(
                posixpath.join(posixpath.dirname(source_for(route)), file)
            )
        page = SOURCES.get(target)
        if page:
            a.set("href", "/" + route_for(lang, page) + sep + frag)
            if a.text_content().endswith((".md", "/")) or route == "README.html":
                for child in list(a):
                    a.remove(child)
                a.text = titles[page]
        else:
            kind = (
                "tree"
                if file.endswith("/")
                or target == "examples/plugins/echo-source"
                or "/tree/main/" in file
                else "blob"
            )
            a.set("href", f"{REPO}/{kind}/main/{target}" + sep + frag)
    for img in tree.xpath(".//img[@src]"):
        path = img.get("src")
        if path.startswith("../assets/brand/"):
            img.set("src", "/doc-assets/" + posixpath.basename(path))
            img.set("loading", "lazy")


@lru_cache(maxsize=512)
def syntax(name, source):
    try:
        return highlight(
            source,
            get_lexer_by_name(name, stripnl=False, ensurenl=False),
            HtmlFormatter(nowrap=True),
        ).removesuffix("\n")
    except ClassNotFound:
        return esc(source)


def content(tree, ui, quick):
    for tab in tree.xpath(".//table"):
        frame = html.Element("div", {"class": "table", "tabindex": "0"})
        tab.getparent().replace(tab, frame)
        frame.append(tab)
    diagrams = False
    for code in tree.xpath(".//pre/code"):
        name = code.get("class", "language-text").removeprefix("language-")
        source = code.text_content().removesuffix("\n")
        safe = esc(name)
        pre = code.getparent()
        fragment = f'<section class="codebox" dir="ltr"><div>{icon("term")}<b>{safe}</b><button class="copy" aria-label="{esc(ui["copy"])}">{icon("copy")}{icon("check")}<span>{esc(ui["copy"])}</span></button></div><pre tabindex="0"><code>{syntax(name, source)}</code></pre></section>'
        if name == "mermaid":
            diagrams = True
            fragment = f'<div class="diagram"><div class="drawing" dir="ltr"></div><details open><summary>Mermaid</summary>{fragment}</details></div>'
        pre.getparent().replace(pre, html.fragment_fromstring(fragment))
    if quick:
        first = tree.find("h2")
        if first is not None:
            first.text = ui["requirements"]
            ul = first.getnext()
            if ul is not None and ul.tag == "ul" and len(ul) == 5:
                ul.set("class", "checklist")
                limits = html.fragment_fromstring(
                    f'<details class="limits"><summary>{icon("cpu")}{esc(ui["resources"])}{icon("down")}</summary></details>'
                )
                for li in list(ul)[3:]:
                    li.tag = "p"
                    limits.append(li)
                for li in ul:
                    span = html.Element("span")
                    span.text, li.text = li.text, None
                    span.extend(list(li))
                    li.extend([html.fragment_fromstring(icon("circle")), span])
                ul.addnext(limits)
    if quick and tree.find("h2") is not None:
        # Keep all source paragraphs accessible without duplicating the lead.
        intro = html.fragment_fromstring(
            f'<details class="limits about"><summary>{icon("book")}RAG Engine · {esc(ui["pages"]["README.html"])}{icon("down")}</summary></details>'
        )
        for el in list(tree):
            if el.tag == "h2":
                break
            if el.tag != "h1":
                intro.append(el)
        if len(intro) > 1:
            tree.insert(1, intro)
    parts = []
    toc = []
    block = None
    steps = 0
    for el in list(tree):
        if el.tag == "h1":
            continue
        if el.tag == "h2":
            ident = el.attrib.pop("id")
            title = el.text_content().strip()
            if quick and 1 <= len(toc) <= 6:
                steps += 1
                match = re.match(r"^[^0-9]{0,15}[1-6]\s*[.:、。)]?\s*(.+)$", title)
                if match:
                    title = match[1]
                title = title or el.text_content().strip()
                el.clear()
                badge = html.Element("span", {"class": "num"})
                badge.text = str(steps)
                el.append(badge)
                a = html.Element("a", href="#" + ident)
                a.text = title
                el.append(a)
                title = str(steps) + ". " + title
            else:
                a = html.Element("a", href="#" + ident)
                a.text, el.text = el.text, None
                a.extend(list(el))
                el.append(a)
            toc.append(f'<a href="#{esc(ident)}">{esc(title)}</a>')
            block = html.Element("section", {"class": "chapter", "id": ident})
            parts.append(block)
        if block is None:
            block = html.Element("section", {"class": "intro"})
            parts.append(block)
        block.append(el)
    if quick and len(parts) > 1 and parts[0].find("details") is not None:
        parts[1].append(parts[0].find("details"))
        parts.pop(0)
    return "".join(map(markup, parts)), "".join(toc), diagrams


def localized_ui(lang):
    labels = json.loads(
        (HERE.parent / "docs/rag-page/locales" / f"{lang}.json").read_text()
    )
    return {**labels, **UI[lang]}


def header(site, lang, ui):
    tree = html.fromstring(
        (site / landing(lang).lstrip("/") / "index.html").read_text()
    )
    # Use the actual landing header, retaining the controls, popovers and order.
    bar = tree.find(".//header")
    for image in bar.xpath(".//img"):
        image.set("src", "/" + image.get("src").lstrip("./"))
    bar.find('.//a[@class="brand"]').set("href", landing(lang))
    fund = bar.find('.//button[@id="fund"]')
    fund.tag = "a"
    for attribute in ("data-fund", "aria-haspopup"):
        fund.attrib.pop(attribute, None)
    fund.set("href", landing(lang) + "#donate")
    for link in bar.xpath(".//nav/a"):
        href = link.get("href")
        link.set("href", landing(lang) + href if href.startswith("#") else "/" + route_for(lang, "README.html"))
    languages = bar.find('.//div[@id="languages"]')
    for child in list(languages):
        languages.remove(child)
    languages.text = "LANGUAGE_LINKS"
    symbols = html.Element("svg", width="0", height="0")
    symbols.set("aria-hidden", "true")
    symbols.set("class", "symbols")
    for name in ("stellar", "five", "wallet", "mail", "linkedin", "globe"):
        node = deepcopy(tree.xpath("//defs/*[@id=$name]", name=name)[0])
        if name == "stellar":
            node.tag = "linearGradient"
        symbols.append(node)
    # Use the same rendered directory on both pages. The guide jumps locally.
    panel = tree.get_element_by_id("source-catalog")
    for link in panel.xpath(".//a[@data-source]"):
        link.set("href", "#" + link.get("href").split("#", 1)[1])
    for image in panel.xpath(".//img"):
        image.set("src", "/" + image.get("src").lstrip("./"))
    return {
        "directory": markup(panel),
        "sources": {
            a.get("data-source"): (a.find("bdi").text_content(), unquote(a.get("href")[1:]))
            for a in panel.xpath(".//a[@data-source]")
        },
        "site_bar": markup(symbols) + markup(bar),
    }


def sidebar(lang, ui, current):
    links = ""
    for n, (_, group) in enumerate(NAV):
        links += (
            f"<details open><summary>{esc(ui['groups'][n])}{icon('down')}</summary>"
        )
        for page, symbol, _ in group:
            attr = ' aria-current="page"' if page == current else ""
            links += f'<a href="/{route_for(lang, page)}"{attr}>{icon(symbol)}{esc(ui["pages"][page])}</a>'
        links += "</details>"
    return links


def variants(route, available):
    if not available:
        return []
    default = "en" if "en" in available else "ru" if "ru" in available else available[0]
    return [(lang, ROOT + route_for(lang, route)) for lang in available] + [
        ("x-default", ROOT + route_for(default, route))
    ]


def source_labels(tree, sources):
    """Use the directory's reviewed names in the guide and in its search index."""
    headings = {}
    for row in tree.xpath("(//table)[1]//tr[td]"):
        cell = row.find("td")
        key = row.find("td[2]/code").text_content()
        name, anchor = sources[key]
        link = cell.find("a")
        if link is None:
            cell.text = None
            link = html.Element("a")
            cell.append(link)
        # GitHub preserves repeated hyphens in fragments. Our historical URLs collapse them.
        link.set("href", "#" + anchor)
        link.text = name
        label = f"{name} ({key})" if key in {"youtrack-att", "rest-api"} else name
        headings.setdefault(anchor, []).append(label)
    for heading in tree.xpath("//h3[@id]"):
        if heading.get("id") in headings:
            heading.text = " / ".join(headings[heading.get("id")])


def render(lang, route, tree, seo, ui, shared, available):
    missing = lang not in available
    entry = seo["pages"][route]
    title = entry["title"] + " | RAG Engine"
    desc = entry["description"]
    label = ui["pages"][route]
    quick = route == "QUICKSTART.html"
    related = "".join(
        f'<li><a href="/{route_for(lang, page)}">{esc(seo["pages"][page]["title"])}</a></li>'
        for page in RELATED[route]
    )
    name = esc(label)
    if route == "README.html":
        name = esc(ui["docs"]) + " <em>RAG</em>"
    elif " " in name and len(name) < 36:
        a, b = name.rsplit(" ", 1)
        name = a + " <em>" + b + "</em>"
    if route == "SOURCES.html":
        source_labels(tree, shared["sources"])
    rewrite_links(tree, lang, route, ui["pages"])
    search = " ".join(tree.text_content().split())
    article, toc, diagram = content(tree, ui, quick)
    path = route_for(lang, route)
    other = "".join(
        f'<link rel="alternate" href="{url}" hreflang="{code}">'
        for code, url in variants(route, available)
    )
    languages = "".join(
        f'<a lang="{code}" hreflang="{code}" dir="auto" href="/{route_for(code, route)}"'
        + (' aria-current="page"' if code == lang else "")
        + ">"
        + esc(NAMES[code])
        + "</a>"
        for code in LANGS
    )
    notice = (
        ""
        if lang == "ru"
        else f'<div class="notice">{esc(ui["machine"])} · <a href="/{route}" lang="ru">{esc(ui["source"])} (RU)</a></div>'
    )
    page_list = list(PAGES)
    k = page_list.index(route)
    pager = ""
    for j, side in [(k - 1, "prev"), (k + 1, "next")]:
        if 0 <= j < len(page_list):
            page = page_list[j]
            pager += f'<a rel="{side}" href="/{route_for(lang, page)}">{esc(ui["pages"][page])}</a>'
    group = ui["groups"][PAGES[route][0]]
    js = {
        k: ui[k]
        for k in [
            "manual",
            "copy",
            "copied",
            "docs",
            "contents",
            "empty",
            "find",
            "language",
        ]
    }
    js.update(index="/doc-assets/" + lang + ".js", url="/" + path)
    home = ROOT.rstrip("/") + landing(lang)
    overview = ROOT + route_for(lang, "README.html")
    trail = [("RAG Engine", home)]
    if route != "README.html":
        trail.append((ui["docs"], overview))
    trail.append((entry["title"], ROOT + path))
    breadcrumbs = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": i, "name": name, "item": href}
            for i, (name, href) in enumerate(trail, 1)
        ],
    }
    schema = {
        "@context": "https://schema.org",
        "@type": "TechArticle",
        "headline": entry["title"],
        "@id": ROOT + path + "#article",
        "mainEntityOfPage": ROOT + path,
        "articleSection": group,
        "about": {"@type": "SoftwareApplication", "@id": ROOT + "#software", "name": "RAG Engine"},
        "publisher": {"@type": "Organization", "@id": ROOT + "#organization", "name": "Ascaronus RAG", "url": ROOT},
        "image": ROOT + "rag-page/social.png",
        "description": desc,
        "inLanguage": lang,
        "url": ROOT + path,
    }
    params = {**shared, **{k: esc(v) for k, v in ui.items() if isinstance(v, str)}}
    params.update({"ic_" + k: icon(k) for k in ICONS})
    params.update(
        lang=lang,
        dir="rtl" if lang == "ar" else "ltr",
        canonical=ROOT + path,
        title=esc(title),
        desc=esc(desc),
        name=name,
        article=article,
        toc=toc,
        directory=shared["directory"] if route == "SOURCES.html" else "",
        directory_head=DIRECTORY_HEAD if route == "SOURCES.html" else "",
        doc_style=DOC_STYLE,
        doc_script=DOC_INTERACTION,
        home=landing(lang),
        quick_link="/" + route_for(lang, "QUICKSTART.html"),
        notice=notice,
        alternates=other,
        site_header=shared["site_bar"].replace("LANGUAGE_LINKS", languages),
        header_style=versioned(DIRECTORY / "header.css"),
        header_script=versioned(DIRECTORY / "header.js"),
        group=esc(group),
        pager=pager,
        related=related,
        related_title=esc(seo["related"]),
        breadcrumbs=json.dumps(breadcrumbs, ensure_ascii=False).replace("<", r"\u003c"),
        sidebar=sidebar(lang, ui, route),
        overview="/" + route_for(lang, "README.html"),
        github=REPO + "/blob/main/" + source_for(route),
        repo=REPO,
        js=json.dumps(js, ensure_ascii=False).replace("<", r"\u003c"),
        schema=json.dumps(schema, ensure_ascii=False).replace("<", r"\u003c"),
        diagram='<script defer src="/doc-assets/mermaid.min.js"></script>'
        if diagram
        else "",
        robots='<meta name="robots" content="noindex">' if missing else '<meta name="robots" content="max-image-preview:large">',
    )
    result = re.sub(r"\{\{(\w+)\}\}", lambda m: params[m[1]], TEMPLATE)
    return result, [label, "/" + path, group, desc, search]


def build(args):
    docs, site = args.docs, args.site
    meta = json.loads(args.metadata.read_text()) | GUIDES
    assert set(PAGES) == set(meta), "Sync navigation.json and docs-seo.json"
    assert {
        str(p.relative_to(docs).with_suffix(".html")) for p in docs.rglob("*.md")
    } == set(PAGES) - GUIDES.keys(), "Unlisted documents"
    assets = site / "doc-assets"
    assets.mkdir(exist_ok=True)
    for name in ["actions.js", "layout.css"]:
        shutil.copyfile(HERE / name, assets / name)
    shutil.copyfile(args.mermaid, assets / "mermaid.min.js")
    for name in ("rag-architecture.png", "rag-search-pipeline.png"):
        if (docs.parent / "assets/brand" / name).is_file():
            shutil.copyfile(docs.parent / "assets/brand" / name, assets / name)
    trees = {}
    for route in PAGES:
        tree = read_article(article_path(docs, route))
        anchor_ids(tree)
        trees[route] = tree
    sitemap = ET.parse(site / "sitemap.xml")
    generated = {route_for(lang, route) for route in PAGES for lang in args.languages}
    for node in list(sitemap.getroot()):
        if node.findtext(f"{{{NS}}}loc").removeprefix(ROOT) in generated:
            sitemap.getroot().remove(node)
    # Determine coverage before writing any alternate links, even in Russian.
    required = {
        route: {key(text) for _, _, text in units(tree)}
        for route, tree in trees.items()
    }
    sources = source_dates(docs.resolve().parent, {route: source_for(route) for route in PAGES})
    paragraphs = {
        route: {identify(block) for block in tree.xpath(BLOCKS)}
        for route, tree in trees.items()
    }
    dates = {lang: guide_dates(lang, sources, required, paragraphs) for lang in args.languages}
    for route in PAGES:
        if route != "QUICKSTART.html":
            required[route].add(key(meta[route][1]))
    catalogs = {}
    available = {route: [] for route in PAGES}
    reviews = {}
    for lang in args.languages:
        reviews[lang] = json.loads(
            (HERE / "reviewed" / f"{lang}.json").read_text(encoding="utf8")
        )
        words = (
            {}
            if lang == "ru"
            else json.loads((HERE / "i18n" / f"{lang}.json").read_text())
        )
        words.update(reviews[lang]["units"])
        catalogs[lang] = words
        for route, keys in required.items():
            missing = 0 if lang == "ru" else len(uncovered(
                trees[route], route, reviews[lang]["paragraphs"], words, keys
            ))
            if missing:
                print(
                    f"{lang}/{route}: {missing} new translation units", file=sys.stderr
                )
                if args.strict:
                    raise ValueError(f"Missing translation in {lang}/{route}")
            else:
                available[route].append(lang)
    for lang, words in catalogs.items():
        reviewed = reviews[lang]["paragraphs"]
        ui = localized_ui(lang)
        assert set(ui["pages"]) == set(PAGES)
        seo = json.loads((HERE / "seo" / f"{lang}.json").read_text())
        assert set(seo["pages"]) == set(RELATED) == set(PAGES)
        shared = header(site, lang, ui)
        index = []
        for route in PAGES:
            tree = deepcopy(trees[route])
            edits = overrides(tree, route, reviewed)
            translate(tree, words, lang, route)
            for node, value in edits:
                replace_paragraph(node, value)
            result, item = render(
                lang, route, tree, seo, ui, shared, available[route]
            )
            dest = site / route_for(lang, route)
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_text(result, encoding="utf8")
            index.append(item)
        (assets / (lang + ".js")).write_text(
            "window.ragDocIndex="
            + json.dumps(index, ensure_ascii=False).replace("<", r"\u003c")
            + ";\n"
        )
        home = site / landing(lang).lstrip("/") / "index.html"
        text = home.read_text()
        for route in PAGES:
            text = text.replace(
                'href="' + ROOT + route + '"',
                'href="' + ROOT + route_for(lang, route) + '"',
            )
        home.write_text(text)
        print(f"{lang}: {len(index)} guides", flush=True)
    for route in PAGES:
        for lang in available[route]:
            url = ET.SubElement(sitemap.getroot(), f"{{{NS}}}url")
            ET.SubElement(url, f"{{{NS}}}loc").text = ROOT + route_for(lang, route)
            ET.SubElement(url, f"{{{NS}}}lastmod").text = dates[lang][route]
            for code, href in variants(route, available[route]):
                ET.SubElement(
                    url, f"{{{X}}}link", rel="alternate", hreflang=code, href=href
                )
    ET.indent(sitemap)
    sitemap.write(site / "sitemap.xml", encoding="utf-8", xml_declaration=True)


NAMES = {lang: localized_ui(lang)["name"] for lang in LANGS}

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--docs", type=Path, default=Path("docs"))
    parser.add_argument("--site", type=Path, default=Path("_site"))
    parser.add_argument("--metadata", type=Path, default=Path("scripts/docs-seo.json"))
    parser.add_argument("--mermaid", type=Path, required=True)
    parser.add_argument("--languages", nargs="+", choices=LANGS, default=LANGS)
    parser.add_argument("--strict", action="store_true")
    build(parser.parse_args())
