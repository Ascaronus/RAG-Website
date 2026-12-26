# RAG Engine Website

Official product website for [RAG Engine](https://github.com/Ascaronus/RAG).

Production: https://ragengine.dev/

The retrieval engine, API, MCP server and technical documentation remain in the [main RAG repository](https://github.com/Ascaronus/RAG).

## Development

Requires Node.js 24. No npm dependencies are required.

```sh
node scripts/build-pages.cjs
```

The generated static website is in `build/pages/`. Serve this directory with a local HTTP server to preview all 15 languages. The HTML template and assets are in `docs/`.

## Deployment

GitHub Actions builds and publishes the static output to GitHub Pages. Select **GitHub Actions** under Settings → Pages. Transfer the `ragengine.dev` custom domain from the main repository only after a successful preview deployment, then enable HTTPS. Keep the existing DNS records and verified-domain TXT record intact.

See [the RAG project](https://github.com/Ascaronus/RAG) for installation, documentation, issues and releases.
