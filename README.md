# RAG Engine Website

Official product website for [RAG Engine](https://github.com/Ascaronus/RAG).

[ragengine.dev](https://ragengine.dev/) · [Русский](https://ragengine.dev/ru/) · [Sitemap](https://ragengine.dev/sitemap.xml)

The retrieval engine, API, MCP server and technical documentation remain in the [main RAG repository](https://github.com/Ascaronus/RAG).

## Development

Requires Node.js 24 and a full Git checkout. No npm dependencies are required.

```sh
node scripts/build-pages.cjs
```

The generated static website is in `build/pages/`. Serve this directory with a local HTTP server to preview all 15 languages. The Spectra template is in `docs/index.html`. Edit the localized landing text, examples and sponsorship levels in `docs/spectra/<language>.json`. Shared navigation, SEO and resource strings live in `docs/rag-page/locales/`. Every page is rendered in its language before it is served. The browser loads only the current language’s demo and wallet messages.

The default landing page is English at `/`. Unprefixed guides retain their historical Russian URLs. For example, the English guide is `/en/README.html` and the Russian guide is `/README.html`. The documentation renderer reuses the landing page’s navigation, contact destinations and support actions. The production verifier checks these links, including the integration section anchors.

`docs/rag-page/page.js` handles interactive controls and `scene.js` renders motion above the original prism and memory illustrations. Reduced motion, offscreen canvases and open dialogs suspend the animation. Keep both QR images synchronized with the exact addresses in `page.js` when changing recipients.

## Deployment

This repository publishes a preview. The [RAG Pages workflow](https://github.com/Ascaronus/RAG/actions/workflows/pages.yml) in the main repository checks out this site and publishes it with the technical documentation at https://ragengine.dev/. Run that workflow on main for an immediate refresh. It also runs daily. Keep both Pages sources set to GitHub Actions.

See [the RAG project](https://github.com/Ascaronus/RAG) for installation, documentation, issues and releases.

## Release badge

Pages builds fetch the latest published RAG release from GitHub once and render [release.svg](https://ragengine.dev/release.svg) for compatibility. Both project READMEs use the Shields.io GitHub release badge directly, so they can refresh independently of Pages. The production build refreshes it daily or on a manual Pages run. Offline builds and failed lookups use a generic GitHub releases badge. Visitors never need to call the GitHub API.

## Sitemap dates

Keep one UTC `lastmod` on each published URL. Both Pages checkouts need
`fetch-depth: 0`. The landing build reads the latest first-parent commit
for the shared HTML, embedded license and the two current language files.
A changed template can affect every language. Stylesheets, build scripts,
release badges and deployment times do not advance the dates.

The documentation build combines each source Markdown file's Git history
in RAG with the relevant translations, reviewed paragraphs, page titles,
descriptions, navigation labels and related links in this repository.
Keep the date inputs in sync when adding new content sources. Commit
content changes before checking their timestamps locally. The production
verifier rejects missing, duplicate, malformed and future dates.
