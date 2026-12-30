# Development

The extension runs directly from this folder. Load it unpacked and refresh MakerWorld after reloading the extension.

## Test

With Node.js, Playwright and its Chromium browser installed, run `node smoke.cjs`. The test uses local fixtures and a temporary browser profile. Set `CHROMIUM_PATH` to use a Chrome for Testing executable or `EXTENSION_DIR` to test an extracted release.

## Releases

Update the version in `manifest.json` and add matching bullet points under `## vX.Y.Z` in `CHANGELOG.md` for a release. Pull requests run the packaged Chromium test. A merge or direct push to `main` that changes the manifest runs the test again and publishes the ZIP and changelog if the version tag is new.

Run `bash package.sh` to preview the ZIP and release notes in `dist/`.
