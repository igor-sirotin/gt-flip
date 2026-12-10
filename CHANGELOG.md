# Changelog

## 1.2.0 (unreleased)

Rewrite of the content script; first Chrome Web Store release.

### Fixed

- The target only switched when the language was among the three recent target tabs; otherwise the
  extension changed `tl=` with `history.replaceState`, which Google Translate ignores, so nothing happened.
  It now picks the language from Google Translate's full language list.
- Detection used `chrome.i18n.detectLanguage` on the textarea, which often disagreed with Google
  Translate on short input and ignored text loaded from a link, the swap button or the source-language tabs.
  It now follows Google Translate's own detection, with an alphabet check for a word or two.
- The language bars of the hidden image, document and website modes were picked up as if they were
  the visible one (`[role=tablist]` index 1).
- Matching languages by English display names broke in other interface languages ("Английский").
  Languages are now matched by `data-language-code` and by the names in the page's own list.
- A short input such as "да" did nothing because Google detects it as another language.
- A 1.5 s lockout after each switch dropped language changes made during it.
- Nothing runs before the saved settings are read, so a turned-off extension or another pair is never overridden by the defaults.

### Added

- Options popup (toolbar icon): any two Google Translate languages, swap, on/off. Saved in
  `storage.sync`. Designed with the Igor Sirotin Design System, light and dark.
- A target picked by hand stays until the source language changes, also when the input is cleared.
- Unit tests, an e2e check against a fixture of the page, `npm run live` against the real site, CI, packaging, a release workflow to the
  Chrome Web Store, store listing and images.

### Removed

- `icons/create-icons.js`; icons are rendered from `store/icon.svg` by `npm run store:assets`.
