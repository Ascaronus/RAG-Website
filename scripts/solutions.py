"""Build static product guides with the shared landing header and per-language demos."""
import hashlib
import html
import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
ASSETS = DOCS / "rag-page"
COPY = DOCS / "solutions"
ORIGIN = "https://ragengine.dev"
ROUTES = {
    "token": "token-savings-calculator.html",
    "memory": "claude-code-codex-memory.html",
    "cpu": "self-hosted-rag-without-gpu.html",
    "search": "jira-slack-gitlab-search.html",
}
LANGS = list(json.loads((ROOT / "documentation/ui.json").read_text()))
NS = "http://www.sitemaps.org/schemas/sitemap/0.9"
X = "http://www.w3.org/1999/xhtml"
esc = html.escape


def prefix(lang):
    return "/" if lang == "en" else f"/{lang}/"


def variants(route):
    return {k: ORIGIN + prefix(k) + route for k in LANGS} | {"x-default": ORIGIN + "/" + route}


def timestamp(lang, kind):
    art = {"token": ["wave", "orbit"], "memory": [], "cpu": ["chip"], "search": []}
    paths = [
        "scripts/solutions.py", "docs/rag-page/solutions.js", "docs/index.html",
        f"docs/solutions/{lang}.json", f"docs/spectra/{lang}.json",
        f"docs/rag-page/locales/{lang}.json", *[f"docs/solutions/{a}.svg" for a in art[kind]],
    ]
    stamp = subprocess.check_output(
        ["git", "log", "--first-parent", "-1", "--format=%ct", "--", *paths], cwd=ROOT
    )
    return datetime.fromtimestamp(int(stamp), timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def sitemap(site):
    # The parent workflow validates 15 home pages before the documentation pass.
    # Add the product families at the final assembly stage in both workflows.
    tree = ET.parse(site / "sitemap.xml")
    root = tree.getroot()
    ET.register_namespace("", NS)
    ET.register_namespace("xhtml", X)
    expected = {url for route in ROUTES.values() for url in variants(route).values()}
    for row in list(root):
        if row.findtext("{*}loc") in expected:
            root.remove(row)
    for kind, route in ROUTES.items():
        group = variants(route)
        for lang in LANGS:
            path = site / prefix(lang).lstrip("/") / route
            if not path.is_file():
                raise ValueError(f"Missing {path}")
            url = ET.SubElement(root, f"{{{NS}}}url")
            ET.SubElement(url, f"{{{NS}}}loc").text = group[lang]
            ET.SubElement(url, f"{{{NS}}}lastmod").text = timestamp(lang, kind)
            for code, target in group.items():
                ET.SubElement(url, f"{{{X}}}link", rel="alternate", hreflang=code, href=target)
    ET.indent(tree)
    tree.write(site / "sitemap.xml", encoding="utf-8", xml_declaration=True)


def metadata(home, lang, kind, title, description, name):
    group = variants(ROUTES[kind])
    url = group[lang]
    seo = home.split("<!-- SEO -->", 1)[1].split("<!-- /SEO -->", 1)[0]
    graph = json.loads(re.search(r'<script type="application/ld\+json">(.+?)</script>', seo)[1])
    graph["@graph"] = [n for n in graph["@graph"] if n["@type"] in ("Organization", "WebSite", "SoftwareApplication")]
    crumbs = [{"@type": "ListItem", "position": i+1, "name": label, "item": href}
              for i, (label, href) in enumerate([("RAG Engine", ORIGIN+prefix(lang)), (name, url)])]
    graph["@graph"].extend([
        {"@type": "WebPage", "@id": url+"#page", "name": title, "url": url, "inLanguage": lang,
         "description": description, "isPartOf": {"@id": ORIGIN+"/#website"},
         "mainEntity": {"@id": url+"#guide"}, "breadcrumb": {"@id": url+"#breadcrumbs"}},
        {"@type": "BreadcrumbList", "@id": url+"#breadcrumbs", "itemListElement": crumbs},
        {"@type": "TechArticle", "@id": url+"#guide", "url": url, "mainEntityOfPage": url,
         "headline": name, "inLanguage": lang, "description": description,
         "about": {"@id": ORIGIN+"/#software"}, "publisher": {"@id": ORIGIN+"/#organization"},
         "dateModified": timestamp(lang, kind)},
    ])
    if kind == "token":
        graph["@graph"].append({"@type": "WebApplication", "@id": url+"#calculator",
            "name": title, "url": url, "description": description, "inLanguage": lang,
            "applicationCategory": "DeveloperApplication", "operatingSystem": "Web",
            "isPartOf": {"@id": url+"#page"}})
    tags = [f"<title>{esc(title)}</title>", f'<meta name="description" content="{esc(description)}">',
            '<meta name="robots" content="index,follow,max-image-preview:large">',
            f'<link rel="canonical" href="{url}">']
    tags.extend(f'<link rel="alternate" hreflang="{code}" href="{target}">' for code, target in group.items())
    for tag in seo.splitlines():
        if not tag.startswith(('<meta property="og:', '<meta name="twitter:')):
            continue
        key = tag.split('"')[1].split(":", 1)[1]
        value = {"title": title, "image:alt": title, "url": url, "description": description, "type": "article"}.get(key)
        tags.append(tag.split('content="')[0]+f'content="{esc(value)}">' if value else tag)
    data = json.dumps(graph, ensure_ascii=False, separators=(",", ":")).replace("<", r"\u003c")
    tags.append(f'<script type="application/ld+json">{data}</script>')
    return "\n".join(tags)


def shell(home, lang, route):
    # Keep the exact header markup, including contacts, icons and mobile controls.
    header = home.split("<body>", 1)[1].split("</header>", 1)[0] + "</header>"
    header = re.sub(r'<button id="fund".*?>(.*?)</button>',
                    r'<a class="give-money" id="fund" href="#donate">\1</a>', header)
    header = re.sub(r'(<a [^>]*?href=")#', r'\1'+prefix(lang)+'#', header)
    header = re.sub(r'(<a lang="([^"]+)" hreflang="[^"]+" dir="auto" href=")[^"]+"',
                    lambda m: m[1]+prefix(m[2])+route+'"', header)
    return header


def calculator(t, p):
    fields = []
    for key, label, n, high in zip(("docs", "found", "base"), ("entire", "excerpts", "fixed"),
                                  (60000, 6000, 5000), (120000, 20000, 20000)):
        fields.append(f'''<div class="control"><label id="lab-{key}" for="{key}">{p[label]}</label>
<input id="{key}" dir="ltr" type="text" data-count="{n}" data-slider="{key}-range" inputmode="numeric" autocomplete="off" value="{n}">
<input type="range" id="{key}-range" min="0" max="{high}" value="{n}" aria-labelledby="lab-{key}"></div>''')
    return f'''<div class="center">{art("wave")}<small>{t["calculator"]}</small>
<h1>{t["heading"]}</h1><p>{t["tokenDescription"]}</p></div>
<div class="calc box wrap"><div class="fields"><div class="row"><h2>{t["input"]}</h2>
<button id="reset">{p["reset"]}</button></div>{"".join(fields)}<p class="fine">{p["calcNote"]}</p></div>
<div class="result" aria-live="polite">{art("orbit")}
<small id="metric" data-zero="{t["noBase"]}" data-less="{t["saving"]}" data-more="{t["growth"]}" data-same="{t["equal"]}">{t["saving"]}</small>
<output id="pct" dir="ltr" for="docs found base">−83%</output>
<div id="delta"><bdi id="diff">54 000</bdi> · {p["calcTitle"]}</div>
<div class="compare"><div class="row"><span>{p["entire"]}</span><strong id="before">65 000</strong></div>
<div class="track"><div style="width:100%"></div></div>
<div class="row"><span>{p["withEngine"]}</span><strong id="after">11 000</strong></div>
<div class="track"><div style="width:16.923%"></div></div></div></div></div>
<details class="wrap math"><summary>{t["explain"]}</summary>
<pre id="formula">60 000 + 5 000 = 65 000
6 000 + 5 000 = 11 000</pre><p>{p["savingsNote"]}</p></details>
<div class="wrap end row"><a href="{ROUTES['cpu']}">{p["host"]} →</a></div>'''


def art(name):
    return (COPY / (name + ".svg")).read_text()


def memory(t, p, ui, demo, guide):
    steps = list(map(esc, demo["steps"]))
    icons = ['<img src="@i/claude.svg" alt="">', '✓', '<img class="openai" src="@i/openai.svg" alt="">']
    tabs, panels = [], []
    texts = [t["cause"] + " " + t["answer"], esc(demo["memoryBenefit"]), t["answer"]]
    questions = [t["delay"], steps[1], t["check"]]
    for i, tool in enumerate(["save_lesson", "confirm_lesson", "search_lessons"]):
        action = steps[i+3] if i < 2 else ui["restart"]
        tabs.append(f'<button data-next="{action}" aria-pressed="{str(i==0).lower()}">{icons[i]} {i+1}. {steps[i]}</button>')
        hidden = " hidden" if i else ""
        panels.append(f'<div data-step{hidden}><small dir="ltr" style="text-transform:none">{tool}</small>'
                      f'<h3>{questions[i]}</h3><p>{texts[i]}</p></div>')
    return f'''<div class="hero wrap"><div class="copy"><small>{p["shared"]} · MCP</small>
<h1>{t["heading"]}</h1><p>{t["memoryDescription"]}</p>
<div class="ctas"><a class="primary" href="{guide}examples/agent-lessons.html">{ui["cliLink"]} ↗</a><a href="#lesson-steps">{p["how"]} ↓</a></div></div>
<div class="art" aria-hidden="true"><img class="archive" src="@archive.webp" alt="">
<svg viewBox="0 0 600 500" class="lines"><path id="wire" d="M98 88H184Q196 88 206 98L280 176Q300 196 300 220V270Q300 300 325 325L398 396Q408 406 423 406H503" fill="none" stroke="#8abdff" stroke-width="1.4"/>
<use href="#wire" class="spark" stroke="#fff" stroke-width="2.5" fill="none"/></svg>
<div class="node claude"><img src="@i/claude.svg" alt="">Claude Code</div>
<div class="node codex"><img src="@i/openai.svg" alt="">Codex</div></div></div>
<div class="wrap lower" id="lesson-steps"><div class="row"><h2>{t["sessions"]}</h2><small>{p["sampleData"]}</small></div>
<div class="steps">{"".join(tabs)}</div><div class="box story">
<div aria-live="polite">{"".join(panels)}</div><button id="advance">{steps[3]} →</button></div></div>
<div class="wrap lower guide"><h2>{esc(demo["setup"])}</h2><p>{t["memorySetup"]}</p>
<p><a href="{guide}CONFIGURATION.html"><code dir="ltr">RAG_LESSONS_ENABLED=1</code></a> ·
<a href="{guide}examples/lesson-collector.html"><code dir="ltr">RAG_LESSONS_COLLECTOR_ENABLED=1</code></a></p>
<p>{p["memoryNote"]}</p><a href="{guide}examples/lesson-collector.html">{ui["collectorLink"]} ↗</a></div>'''


def cpu(t, p, ui, guide):
    first = ["git clone https://github.com/Ascaronus/RAG.git", "cd RAG"]
    blocks = []
    for prompt, cmd, check in [("$", "bash scripts/install.sh", "curl -sS"),
                               ("PS>", r".\scripts\install.ps1", "Invoke-RestMethod")]:
        lines = "\n".join(f'<span data-prompt="{prompt}">{line}</span>'
                          for line in [*first, cmd, check+" http://127.0.0.1:8080/health"])
        hidden = " hidden" if blocks else ""
        blocks.append(f'<pre dir="ltr" tabindex="0"{hidden}><code>{lines}</code></pre>')
    return f'''<div class="hero wrap"><div class="copy"><small>{p["run"]} · Docker Compose</small>
<h1>{t["heading"]}</h1><p>{t["cpuDescription"]}</p>
<div class="ctas"><a class="primary" href="#install">❯_ &nbsp;{p["host"]}</a><a href="#resources">{t["requirements"]} ↓</a></div></div>{art("chip")}</div>
<div class="wrap lower setup" id="install"><div><small>{ui["quick"]}</small><h2>{t["install"]}</h2>
<p>{t["script"]}</p><a href="{guide}INSTALLATION.html">{p["setupGuide"]} ↗</a></div>
<div class="terminal box"><div class="row"><div class="os" dir="ltr"><button aria-pressed="true">Linux</button><button aria-pressed="false">Windows</button></div>
<button id="copy" data-done="{ui["copied"]}" aria-live="polite">{ui["copy"]}</button></div>
{"".join(blocks)}</div></div>
<div class="wrap lower guide" id="resources"><h2>{t["requirements"]}</h2><p>{t["limits"]}</p>
<div class="ctas"><a href="{guide}RESOURCES.html">{t["requirements"]} ↗</a>
<a href="{guide}QUICKSTART.html">{ui["quick"]} ↗</a></div></div>'''


def search(t, p, ui, examples, guide):
    sources = ("Jira", "Slack", "GitLab")
    ids = [("PAY-284", "#payments", "payments.md"), ("AUTH-72", "#identity", "sso.md"),
           ("SHIP-93", "#logistics", "delivery.md")]
    buttons, hits = [], []
    for i, ex in enumerate(examples):
        hidden = " hidden" if i else ""
        buttons.append(f'<button aria-pressed="{str(i==0).lower()}" data-question="{esc(ex["question"])}">{esc(ex["label"])}</button>')
        for source, ref in zip(sources, ids[i]):
            slug = source.lower()
            title, extra = re.split(r'(?<=[。])|(?<=\.)\s+', ex[slug], maxsplit=1)
            assert extra.strip(), (slug, ex)
            hits.append(f'''<article class="box"{hidden}><div class="row"><img src="@i/{slug}.svg" alt="">
<bdi>{source}</bdi><span>{ref}</span></div><h2>{esc(title)}</h2>
<details><summary>{t["more"]}</summary><p>{esc(extra)}</p></details></article>''')
    icons = "".join(f'<span><img src="@i/{s.lower()}.svg" alt=""></span>' for s in sources)
    setup = "".join(f'<a href="{guide}SOURCES.html#{s.lower()}">{s} ↗</a>' for s in sources)
    return f'''<div class="center"><small>{p["demoTitle"]}</small><h1>{t["heading"]}</h1><p>{t["searchDescription"]}</p></div>
<div class="prism" aria-hidden="true"><img src="@prism.webp" alt=""><div class="icons">{icons}</div><b></b>
<div class="node context">✓ {ui["sources"]}</div></div>
<div class="wrap search"><div class="queries"><small>{p["sampleData"]}</small>{"".join(buttons)}</div>
<form id="ask" role="search"><svg width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7"><use href="#find"/></svg>
<textarea rows="1" aria-label="{ui["search"]}" id="question" maxlength="240" autocomplete="off" placeholder="{ui["search"]}">{esc(examples[0]["question"])}</textarea>
<button aria-label="{ui["search"]}" type="submit">→</button></form>
<p class="fine" role="status" id="hint" data-label="{ui["sources"]}" data-empty="{t["empty"]}">{ui["sources"]} · 3</p></div>
<div class="wrap hits" id="hits">{"".join(hits)}</div>
<div class="wrap lower guide"><h2>{p["how"]}</h2><p>{t["local"]}</p><p>{p["servicesBody"]}</p>
<div class="ctas">{setup}<a href="{guide}SOURCES.html">{p["allSources"]} ↗</a></div></div>'''


def build(site):
    def load(path):
        return json.loads(path.read_text())
    def strings(obj):
        return {k: esc(v) for k, v in obj.items() if isinstance(v, str)}
    def version(asset):
        return asset+"?v="+hashlib.sha256((ASSETS / asset).read_bytes()).hexdigest()[:12]
    master = load(COPY / "en.json")
    assert {f.stem for f in COPY.glob("*.json")} == set(LANGS)
    for lang in LANGS:
        raw = load(COPY / f"{lang}.json")
        assert raw.keys() == master.keys() and len(raw["examples"]) == 3
        for item in raw["examples"]:
            assert item.keys() == master["examples"][0].keys()
            assert all(value.strip() for value in item.values())
        t = strings(raw)
        assert len(t) == len(master)-1 and all(v.strip() for v in t.values())
        folder = site / prefix(lang).lstrip("/")
        home = (folder / "index.html").read_text()
        value = load(DOCS / f"spectra/{lang}.json")
        p, ui = strings(value["page"]), strings(load(ASSETS / f"locales/{lang}.json"))
        guide = ORIGIN + ("/" if lang == "ru" else f"/{lang}/")
        root = prefix(lang)
        titles = {kind: raw["calculator"] if kind == "token" else raw[kind+"Heading"].replace("~","")
                  for kind in ROUTES}
        for kind, route in ROUTES.items():
            assert f'href="{route}"' in home
            heading = raw[kind+"Heading"]
            plain, accent = heading.split("~")
            t["heading"] = esc(plain)+"<em>"+esc(accent)+"</em>"
            meta = metadata(home, lang, kind, titles[kind]+" | RAG Engine",
                            raw[kind+"Description"], plain+accent)
            intro = home.split("<!-- SEO -->", 1)[0]
            assets = "./rag-page/" if lang == "en" else "../rag-page/"
            top = shell(home, lang, route)
            if kind == "token":
                body = calculator(t,p)
            elif kind == "memory":
                body = memory(t,p,ui,value["demo"],guide)
            elif kind == "cpu":
                body = cpu(t,p,ui,guide)
            else:
                body = search(t,p,ui,raw["examples"],guide)
            related = "".join(f'<a href="{path}">{esc(titles[key])} →</a>' for key, path in ROUTES.items() if key != kind)
            support = strings(value["support"])
            page = f'''{intro}{meta}
<link rel="preload" as="font" href="{assets}type/Inter-UI.woff2" type="font/woff2" crossorigin>
<link rel="icon" href="{assets}mark.svg">
<link rel="stylesheet" href="{assets}{version('header.css')}">
<link rel="stylesheet" href="{assets}{version('solutions.css')}">
<script defer src="{assets}{version('header.js')}"></script>
<script defer src="{assets}{version('solutions.js')}"></script>
</head><body>{top}
<main><section id="{('sources' if kind=='search' else 'tokens' if kind=='token' else kind)}">
{body.replace('src="@','src="'+assets)}
</section><div class="wrap footlinks">{related}</div></main>
<footer class="wrap row lower"><a href="{root}">RAG Engine</a>
<div class="row"><a href="https://github.com/Ascaronus/RAG">{support["star"]}</a>
<a href="{root}#donate">{support["give"]}</a></div>
<div class="row"><a href="mailto:vicommsk@gmail.com">Email</a>
<a href="https://discord.com/users/510544732620062721">Discord</a>
<a href="https://www.linkedin.com/in/deminigor/">LinkedIn</a></div></footer>
</body></html>'''
            assert page.count("<h1>")==1 and "noindex" not in page and "{{" not in page
            assert all(f'href="{prefix(k)}{route}"' in top for k in LANGS)
            (folder / route).write_text(page, encoding="utf8")
    print(f"Rendered {len(ROUTES) * len(LANGS)} localized product guides")


if __name__ == "__main__":
    output = Path(sys.argv[1])
    if "--sitemap" in sys.argv:
        sitemap(output)
    else:
        build(output)

