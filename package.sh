#!/usr/bin/env bash
set -euo pipefail

tag="v$(node -p "require('./manifest.json').version")"
[[ "$tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Invalid manifest version" >&2; exit 1; }
mkdir -p dist
archive="dist/makerworld-advanced-search-$tag.zip"
# Start fresh so an older ZIP cannot contribute extra files.
zip -qX -MM - manifest.json content.js filter.js style.css icons/{16,32,48,128}.png LICENSE > "$archive"
awk -v tag="$tag" '
  /^## / { selected = ($2 == tag); next }
  selected && /^- / { print; found = 1 }
  END { if (!found) exit 1 }
' CHANGELOG.md > dist/notes.md || { echo "Missing changelog entries for $tag" >&2; exit 1; }
