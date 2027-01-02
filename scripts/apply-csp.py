"""Apply the same CSP to the final preview and production HTML before archiving."""
from base64 import b64encode
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit
from xml.etree import ElementTree

POLICY = Path(__file__).with_name("csp.txt").read_text().strip()
META = f'<meta http-equiv="Content-Security-Policy" content="{POLICY}">'


class CheckScripts(HTMLParser):
    inline = False
    headings = 0

    def handle_starttag(self, tag, attrs):
        if tag == "h1":
            self.headings += 1
        if tag == "meta":
            meta = dict(attrs)
            if meta.get("name", "").lower().strip() in {"robots", "googlebot", "bingbot"}:
                flags = set(re.split(r"[,\s]+", meta.get("content", "").lower()))
                if flags & {"noindex", "nofollow", "none"}:
                    raise ValueError(f"Restricted search visibility: {flags}")
        if tag != "script":
            return
        attr = dict(attrs)
        src = attr.get("src")
        if src is not None:
            url = urlsplit(src)
            if (url.scheme or src.startswith("//")) and not (
                url.scheme == "https" and url.netloc in {"static.cloudflareinsights.com", "ragengine.dev"}
            ):
                raise ValueError(f"Unexpected script source: {src}")
        elif attr.get("type") not in {"application/json", "application/ld+json"}:
            self.inline = True

    def handle_endtag(self, tag):
        if tag == "script":
            self.inline = False

    def handle_data(self, data):
        if self.inline and data.strip():
            digest = b64encode(sha256(data.encode()).digest()).decode()
            if f"'sha256-{digest}'" not in POLICY:
                raise ValueError("Unapproved inline JavaScript (check the theme initializer)")


def protect(site):
    urls = ElementTree.parse(site / "sitemap.xml").findall(".//{*}loc")
    required = set()
    for loc in urls:
        route = urlsplit(loc.text).path.lstrip("/")
        required.add(site / route / "index.html" if loc.text.endswith("/") else site / route)
    files = set(site.rglob("*.html"))
    if not required or required != files or len(required) != len(urls):
        raise ValueError(f"Duplicate or inconsistent sitemap HTML paths: {required ^ files}")
    languages = set()
    for page in sorted(files):
        html = page.read_text(encoding="utf-8")
        # Keep the charset first and enforce CSP before any scripts or styles.
        head = re.search(r'<head\b[^>]*>(?:\s*<meta\s+charset=[^>]+>)?', html, re.I)
        if not head:
            raise ValueError(f"Missing head in {page}")
        if META not in html:
            html = html[:head.end()] + "\n" + META + html[head.end():]
            page.write_text(html, encoding="utf-8")
        if html.count(META) != 1 or not html[head.end():].lstrip().startswith(META):
            raise ValueError(f"Invalid CSP placement in {page}")
        if page in required:
            languages.add(re.search(r'<html[^>]* lang="([^"]+)"', html)[1])
            try:
                parser = CheckScripts()
                parser.feed(html)
                parser.close()
                if parser.headings != 1:
                    raise ValueError(f"Expected one H1, got {parser.headings}")
            except ValueError as error:
                raise ValueError(f"{page}: {error}") from error
    print(f"CSP: {len(files)} HTML files, {len(required)} sitemap routes, {sorted(languages)}")


if __name__ == "__main__":
    protect(Path(sys.argv[1]))
