# RAG documentation

The source of truth is the Russian Markdown in Ascaronus/RAG under `docs/` and the selected subdirectory READMEs listed in `guides.json`. Metadata for the former lives in `scripts/docs-seo.json`. The latter use their repository directory as the page path with an `.html` extension. This directory owns the reader, translation catalogs, layout and checks. Generated pages and search data belong to the Pages artifact. Do not commit them to either repository.

## Build from the RAG repository root

Check out Ascaronus/RAG-Website as `website-source/` inside a local copy of Ascaronus/RAG. Use Linux, Python 3.12 with venv, Node 24, curl and tar. The build downloads the pinned parser, highlighter and Mermaid bundle. It sends no text to a translation service.

```sh
node website-source/scripts/build-pages.cjs
mkdir -p _site
cp -R website-source/build/pages/. _site/
bash website-source/documentation/publish.sh --strict
python3 -m http.server 8080 -d _site
```

Open `/README.html` for Russian or `/en/README.html` for English. The Russian pages keep their historical URLs. Every language uses the same heading identifiers to keep links stable when switching languages. Search loads the current language index on demand. The reader keeps original code, Mermaid source, and embedded figures.

The production Pages workflow in Ascaronus/RAG calls `scripts/docs-seo.py` after staging the website. It checks the landing sitemap, runs this renderer when available, then the workflow adds analytics. Merge the website changes first and the RAG integration second. A website-only update reaches the custom domain at the next scheduled or manually triggered RAG Pages build.

## Review translations

The initial translations are drafts made locally with Argos models using CTranslate2. Most languages use English as a pivot. The Ukrainian catalog was rebuilt directly from Russian using Helsinki-NLP/opus-mt-ru-uk, with editorial corrections. The Brazilian Portuguese catalog starts with a general Portuguese model. Traditional Chinese was converted from Simplified Chinese with OpenCC. Some terms and the quick-start instructions have been edited. Have technical reviewers check terminology, negations and instructions before relying on these drafts.

From the RAG root, install the dependencies in `website-source/documentation/requirements.txt` into a virtual environment. Export a language for review, edit the translated values and import the result. Use `--missing` on export to limit the file to untranslated text.

```sh
python website-source/documentation/catalog.py en > review.json
python website-source/documentation/catalog.py en --apply review.json
```

Each key identifies a normalized source segment. Repeated segments share one translation by default. To override a fragment in one guide, add a key of the form `SEARCH.html:<segment hash>` to that language catalog. The review export includes active overrides and validates them on import. Editing Markdown invalidates only matching segments. The regular build falls back to Russian for uncovered text, marks affected translations noindex, and excludes those pages from the sitemap. Strict mode rejects missing translations. Translation updates are reviewed in this repository.

When adding a new guide, add its route to the RAG metadata (or `guides.json` for a subdirectory README) and to `navigation.json`, then add the localized menu labels to `ui.json`. Keep the route sets in sync. Run the strict build and check the guide on mobile and desktop. The verifier compares fenced code to Markdown, checks links, fragments, canonical URLs, language alternates, search coverage and sitemap entries.

## Editing complete sentences

The generator reads `reviewed/<language>.json` alongside the original catalog. The
`units` map overrides individual source fragments, including original metadata. The
`paragraphs` map takes precedence for whole blocks. Entries are scoped by page
and by a fingerprint of the original prose, inline content and link destinations.
A changed source block no longer matches an old override.

Use `paragraphs.flatten(block)` to see the source with numbered slots and
`paragraphs.identify(block)` for the key. A translator can reorder slots, but
must use each once. They represent original DOM nodes such as inline code and
links. Translations are inserted as text. Use fragment edits to preserve inline
emphasis, as complete paragraph replacements flatten formatting around slots.
Run `python -m unittest discover -s documentation` before building the site.

## Search previews and related guides

Edit `seo/<language>.json` when changing a guide. The localized title and summary
drive the browser title, visible introduction, social cards, search index and
article metadata. The original metadata is still checked for translation coverage
and serves as a fallback in the legacy renderer. Keep the short sidebar labels
in `ui.json`. Map each route to three relevant guides in `related.json`.
The verifier compares HTML, structured data and the sitemap across locales.
