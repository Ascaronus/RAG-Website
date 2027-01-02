#!/usr/bin/env bash
# Keep the Pages archive free of hidden files except the public disclosure policy.
set -euo pipefail
site=$1
python3 "$(dirname "$0")/solutions.py" "$site" --sitemap
python3 "$(dirname "$0")/apply-csp.py" "$site"
archive="${RUNNER_TEMP:?}/artifact.tar"
source_file="$(dirname "$0")/../docs/public/.well-known/security.txt"
entry=./.well-known/security.txt
test -s "$source_file"
cmp "$source_file" "$site/$entry"
tar --hard-dereference --exclude='.[^/]*' -C "$site" -cf "$archive" .
tar -C "$site" --no-recursion -rf "$archive" ./.well-known "$entry"
tar -xOf "$archive" "$entry" | cmp "$source_file" -
