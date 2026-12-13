#!/usr/bin/env bash
# Give every script and the stylesheet the same new ?v= so no browser mixes old and new
# files after an update. Run it before each commit that changes js/, an index.html or style.css:
#   scripts/stamp.sh          tests, then stamps a version from the clock
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")/.."
for f in js/*.js js/three/*.js; do node --check "$f"; done
node --test test/ >/dev/null || { node --test test/; exit 1; }
v=$(date +%Y%m%d%H%M%S)
files=(index.html v1/index.html js/*.js js/three/*.js)
sed -i -E "s/\?v=[0-9a-z]+/?v=$v/g" "${files[@]}"
left=$(grep -ohE '\?v=[0-9a-z]+' "${files[@]}" | sort -u | wc -l)
[[ "$left" == 1 ]] || { echo "versions disagree:" >&2; grep -nE '\?v=' "${files[@]}" >&2; exit 1; }
echo "tests pass; every file now asks for ?v=$v"
