#!/usr/bin/env bash
# Run from the RAG checkout with the landing pages already staged in _site.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
python3 -m venv "$tmp/env"
python="$tmp/env/bin/python"
"$python" -m pip install --disable-pip-version-check -r "$here/requirements.txt"
curl -fsSL --retry 3 https://registry.npmjs.org/mermaid/-/mermaid-11.17.2.tgz -o "$tmp/mermaid.tgz"
echo "6ad2f42c3fc26bbf9e45cbb6d11898972573ea52b33a5f4ff51952899f950ffd  $tmp/mermaid.tgz" | sha256sum -c -
tar -xzf "$tmp/mermaid.tgz" -C "$tmp" package/dist/mermaid.min.js package/LICENSE
"$python" "$here/../scripts/solutions.py" _site --sitemap
"$python" "$here/build.py" --strict --mermaid "$tmp/package/dist/mermaid.min.js" "$@"
cp "$tmp/package/LICENSE" _site/doc-assets/mermaid-LICENSE.txt
"$python" "$here/verify.py"
