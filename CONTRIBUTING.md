# Development

The extension runs directly from this folder. Load it unpacked and refresh MakerWorld after reloading the extension.

## Test

With Node.js, Playwright and its Chromium browser installed, run `node smoke.cjs`. The test uses local fixtures and a temporary browser profile. Set `CHROMIUM_PATH` to use a Chrome for Testing executable or `EXTENSION_DIR` to test an extracted release.

## Package

From a tagged checkout, run the following commands to build a ZIP with the manifest at the root.

```sh
version=$(node -p "require('./manifest.json').version")
mkdir -p dist
git archive --format=zip -o "dist/makerworld-advanced-search-v$version.zip" "v$version" -- manifest.json content.js filter.js style.css LICENSE
```
