# MakerWorld Advanced Search

Filter MakerWorld models and collections by words or phrases in the result cards. Works in Chrome and Edge.

## Install

1. [Download the extension ZIP](https://github.com/prntss/makerworld-advanced-search/releases/latest) and extract it to a folder you’ll keep.
2. Open `chrome://extensions` or `edge://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the folder containing `manifest.json`.

## Use

Search [MakerWorld](https://makerworld.com/) and click the green sliders in the search bar. For example, search for `pegboard`, enter `hook, holder` under **Require at least one**, and enter `skadis, ikea` under **Hide if any match**.

Under **Hide**, choose Collections, Crowdfunded, MakerLab, or Discover more. All four are off by default.

Use double quotes for phrases like `"wall mount"`. Matching ignores case and accents. Filters reset when you refresh.

Auto-load scrolls up to five times to find 24 matches. The spinner and inline notice show when results are loading. Click **Stop** or turn it off to browse manually.

Filtering runs locally on MakerWorld. The extension collects no analytics and sends no filter terms to external services.

Independent project, unaffiliated with MakerWorld. [MIT license](LICENSE).
