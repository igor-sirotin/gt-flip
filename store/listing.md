# Chrome Web Store listing

Source of truth for the fields the CWS API can't set. Paste into the Developer Dashboard
on first submission and whenever this file changes.
Keep the description free of keyword lists (e.g. lists of supported languages): CWS rejects them as spam ("Yellow Argon").

## Package

- Zip: `npm run package` → `dist/gt-flip-<version>.zip` (CI attaches it to each GitHub Release).

## Store listing tab

**Name** (from manifest): GT Flip

**Summary** (from manifest description, ≤132 chars):
Flips the Google Translate target between your two languages: type one, get the other.

**Description:**

```
For people who translate back and forth between the same two languages on Google Translate.

Pick your two languages once. Type in one of them and the target switches to the other: with English and Russian, typing English translates to Russian, and typing Russian translates to English. No more clicking the target language every time you change direction.

• Follows Google Translate's own language detection, with an extra check for a word or two, where Google's guess is often wrong
• Works with "Detect language" or with either of your languages picked as the source
• A target you pick by hand stays until you type in the other language
• Any two of Google Translate's languages, in any interface language
• Turn it off from the toolbar icon at any time
• No analytics, no tracking, no network requests of its own; the only thing it stores is your two languages

An independent project, not affiliated with or endorsed by Google.

Open source: https://github.com/igor-sirotin/gt-flip
```

**Category:** Tools
**Language:** English
**Icon:** `icons/icon128.png`
**Screenshots (1280×800):** `store/out/screenshot-1.png`, `store/out/screenshot-2.png`
**Small promo tile (440×280):** `store/out/promo-440x280.png`
**Homepage URL:** https://igorsirotin.dev/projects/gt-flip/
**Support URL:** https://github.com/igor-sirotin/gt-flip/issues

Regenerate images with `npm run capture` (screenshot 1, on a desktop), `npm run shots -- --store`
(screenshot 2) and `npm run store:assets`.

## Privacy tab

**Single purpose:**
Switch the target language on Google Translate to the other of two languages the user picked, based on the language of the text being translated.

**Permission justifications:**
- `storage`: Saves the user's two languages and whether flipping is on.
- Host permission (content script on `https://translate.google.com/*`): Reads which language Google Translate detected and selects the target language on the page.

**Remote code:** No, I am not using remote code.

**Data usage:**
- Collected: nothing. Leave every category unticked. The page is read locally to find the detected language; nothing leaves the browser.
- Certify all three: not sold to third parties; not used or transferred for purposes unrelated to the single purpose; not used or transferred to determine creditworthiness or for lending.

**Privacy policy URL:** https://igorsirotin.dev/projects/gt-flip/privacy/

## Distribution tab

Public, all regions.
