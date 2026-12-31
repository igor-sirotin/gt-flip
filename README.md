# GT Flip

A Chrome extension for [Google Translate](https://translate.google.com) if you translate back and
forth between the same two languages. Type in one of them and the target switches to the other:
with English and Russian, typing English translates to Russian, and typing Russian translates to English.

![Google Translate with English detected and Russian picked as the target](docs/translate.png)

- Uses Google Translate's own language detection; for a word or two in a non-Latin alphabet (Cyrillic,
  Greek, Japanese, ...) it also looks at the alphabet, because Google guesses short input poorly ("да" comes back as Macedonian).
- Picks the target from the recent-language tabs, or from the full language list when it is not there.
- Works with *Detect language* or with either of your languages picked as the source.
- A target you pick by hand stays until you type in the other language.
- Any interface language of Google Translate; any two of its languages. The default pair is English
  and your browser's language (English and Russian if the browser is in English).
- No data collected, no requests of its own. The only permission is `storage`, for your two languages.

## Install

From the Chrome Web Store (link on [igorsirotin.dev/projects/gt-flip](https://igorsirotin.dev/projects/gt-flip/)
once it is published), or unpacked: `chrome://extensions` → enable *Developer mode* → *Load unpacked* → pick this directory.

Click the toolbar icon to pick your two languages or turn flipping off.

## How it works

Google Translate renders a language bar per mode (text, images, documents, websites) and shows the one for
the current mode. Each bar has a source tablist whose first tab, *Detect language*
(`data-language-code="auto"`), turns into e.g. "Russian - Detected"; a target tablist with recent
languages; and two hidden listboxes with every language (`[role=option][data-language-code]`).
`src/content.js` reads the detected language from that tab, matching it against the names in the
page's own source list (so every interface language works), and switches the target by clicking the
tab or the list option, exactly as a user would. Only if neither exists does it set `tl=` in the URL
and reload. It relies on ARIA roles and `data-language-code`, not on Google's generated class names.
The decision logic is in `src/core.js`, without DOM access, and unit-tested.

## Development

```sh
npm install           # Playwright, for e2e, screenshots and store images
npm test              # unit tests (src/core.js)
npm run e2e           # loads the extension in Chromium against test/fixtures/translate.html (no network)
npm run live          # the same kind of scenarios on the real translate.google.com (needs network)
npm run package       # dist/gt-flip-<version>.zip, checks manifest/package.json versions agree
npm run capture       # docs/translate.png from the real translate.google.com (needs network; run on a desktop)
npm run shots -- <dir>      # options popup screenshots, light and dark
npm run shots -- --store    # docs/options.png for store screenshot 2
npm run store:assets  # icons from store/icon.svg, promo tile and 1280x800 store screenshots from docs/
```

The fixture copies the structure of translate.google.com as of December 2026. If Google changes the
page and the extension stops working, `npm run live` shows which scenario broke; update the fixture to
the new structure first, then the content script.

The options popup follows the Igor Sirotin Design System (Claude Design): `src/tokens.css` is copied
verbatim from it, `src/options.css` adapts its base styles and form components, and the fonts in
`src/fonts/` are bundled so the page makes no outside requests.

## Releasing

1. Bump `version` in `manifest.json`, `package.json` and `package-lock.json`, and add a CHANGELOG entry.
2. Merge, then publish a GitHub Release `vX.Y.Z` with the CHANGELOG entry as notes.
3. `.github/workflows/release.yml` tests, checks the tag against the manifest, attaches the zip to the
   release, waits for approval in the `chrome-web-store` environment, then uploads to the Chrome Web
   Store and submits it for review (`scripts/cws-publish.sh`, CWS API v2, keyless auth).

The first upload to the store is manual (`npm run package`, then *New item* in the developer dashboard).
Store listing text and privacy answers live in [`store/listing.md`](store/listing.md); the privacy
policy is at [igorsirotin.dev/projects/gt-flip/privacy](https://igorsirotin.dev/projects/gt-flip/privacy/).

## License

[MIT](LICENSE). The fonts are under the SIL Open Font License 1.1, see [`src/fonts`](src/fonts).

Not affiliated with, endorsed by or connected to Google. Google Translate is a trademark of Google LLC.
