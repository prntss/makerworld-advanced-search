# <img src="icons/32.png" width="32" height="32" alt=""> MakerWorld Advanced Search

[MakerWorld](https://makerworld.com/)’s search box didn’t support the advanced search operators I wanted, so I built this simple Chrome extension to help me find models. It also works in Edge.

## Install

1. [Download the extension ZIP](https://github.com/prntss/makerworld-advanced-search/releases/latest) and extract it.
2. Open `chrome://extensions` or `edge://extensions` and enable **Developer mode**.
3. Click **Load unpacked**, select the folder containing `manifest.json`, and refresh MakerWorld.

## Search

Type `pegboard +"wall mount" -skadis -ikea` and press Enter or click the magnifying glass.

- `pegboard` is the search MakerWorld runs.
- `+"wall mount"` requires the exact phrase. Use `+` for single words too.
- `-skadis -ikea` hides cards containing either word.

The full query stays editable. Refining it keeps the current MakerWorld tab, filters, and sort order. Matching ignores case and accents.

## Filters

Click the **green sliders** in the search bar. A dot means filters are active.

- Require all terms, require at least one, or hide matches. Separate terms with commas or spaces.
- Hide collections, crowdfunding campaigns, MakerLab cards, or **Discover more** suggestions independently.
- See how many loaded cards match. **Clear filters** restores the base search. Refreshing resets filters.

**Auto-load** scrolls up to five times to find 24 matches. Click **Stop** or turn it off to browse manually. The icon spins while loading. A green notice tells you when loading pauses or no results match.

Filtering runs locally using card text, including creator names. MakerWorld can see what you type. The extension briefly uses tab storage to carry filters to the results page.

Independent project, unaffiliated with MakerWorld. [MIT license](LICENSE).
