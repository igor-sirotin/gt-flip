// Pure logic of GT Flip, shared by the content script, the options page and the tests.
(function (root) {
  'use strict';

  const FALLBACK_PAIR = ['en', 'ru'];

  // Browser locale codes that Google Translate spells differently.
  const ALIASES = {
    he: 'iw', jv: 'jw', fil: 'tl', nb: 'no', nn: 'no',
    zh: 'zh-CN', 'zh-hans': 'zh-CN', 'zh-sg': 'zh-CN', 'zh-hant': 'zh-TW', 'zh-hk': 'zh-TW', 'zh-mo': 'zh-TW',
  };

  // Maps a browser locale (e.g. "de-AT", "pt-BR", "zh-TW") to a Google Translate code from `codes`.
  function toGtCode(locale, codes) {
    if (!locale) return null;
    const lower = String(locale).replace('_', '-').toLowerCase();
    const byLower = new Map(codes.map((c) => [c.toLowerCase(), c]));
    const base = lower.split('-')[0];
    for (const c of [lower, ALIASES[lower], ALIASES[base], base]) {
      if (c && byLower.has(c.toLowerCase())) return byLower.get(c.toLowerCase());
    }
    return null;
  }

  // Default pair: English and the browser's language; English and Russian if the browser is in English.
  function defaultPair(uiLocale, codes) {
    const ui = toGtCode(uiLocale, codes);
    if (!ui || ui === 'en') return FALLBACK_PAIR.slice();
    return ['en', ui];
  }

  function validPair(pair, codes) {
    return Array.isArray(pair) && pair.length === 2 && pair[0] !== pair[1] && pair.every((c) => codes.includes(c));
  }

  // Finds which language a Google Translate label names, e.g. "Russian - Detected" or
  // "английский (определен автоматически)". `names` is a list of [displayName, code] pairs as shown
  // in the page's own language list, so this works in every interface language. The longest name
  // that occurs in the label wins, so "Malayalam - Detected" is not taken for Malay.
  function matchLanguage(label, names) {
    const text = String(label || '').toLowerCase();
    if (!text) return null;
    let best = null;
    for (const [name, code] of names) {
      const n = String(name || '').trim().toLowerCase();
      if (n && text.includes(n) && (!best || n.length > best.len)) best = { code, len: n.length };
    }
    return best ? best.code : null;
  }

  // Writing system of each language that doesn't use the Latin alphabet (Google Translate codes).
  const SCRIPTS = {
    Cyrillic: ['ru', 'uk', 'be', 'bg', 'mk', 'sr', 'kk', 'ky', 'mn', 'tg', 'tt', 'ba', 'cv', 'ce', 'av', 'os', 'sah', 'udm', 'kv', 'chm', 'tyv', 'bua', 'crh'],
    Greek: ['el'],
    Arabic: ['ar', 'fa', 'fa-AF', 'ur', 'ps', 'ug', 'sd', 'ckb', 'pa-Arab', 'ms-Arab', 'bal'],
    Hebrew: ['iw', 'yi'],
    Han: ['zh-CN', 'zh-TW', 'yue'],
    Japanese: ['ja'],
    Hangul: ['ko'],
    Devanagari: ['hi', 'mr', 'ne', 'sa', 'mai', 'bho', 'doi', 'new', 'gom', 'awa', 'mwr'],
    Bengali: ['bn', 'as'],
    Thai: ['th'],
    Georgian: ['ka'],
    Armenian: ['hy'],
    Ethiopic: ['am', 'ti'],
    Tamil: ['ta'],
    Telugu: ['te'],
    Kannada: ['kn'],
    Malayalam: ['ml'],
    Gujarati: ['gu'],
    Gurmukhi: ['pa'],
    Khmer: ['km'],
    Lao: ['lo'],
    Myanmar: ['my'],
    Sinhala: ['si'],
    Tibetan: ['bo', 'dz'],
    Thaana: ['dv'],
    Oriya: ['or'],
    Meetei_Mayek: ['mni-Mtei'],
    Ol_Chiki: ['sat'],
    Canadian_Aboriginal: ['iu'],
    Tifinagh: ['ber'],
    Nko: ['bm-Nkoo'],
  };
  const SCRIPT_RE = {
    Latin: /\p{Script=Latin}/u,
    Japanese: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u,
  };
  const scriptOf = (code) => Object.keys(SCRIPTS).find((s) => SCRIPTS[s].includes(code)) ?? 'Latin';
  const scriptRe = (s) => SCRIPT_RE[s] ?? new RegExp(`\\p{Script=${s}}`, 'u');

  // Google Translate guesses short input poorly ("да" comes back as Macedonian). For a word or two,
  // when its guess is not one of the pair and the two languages use different alphabets, a
  // non-Latin alphabet settles which one it is. Longer text is left to Google Translate, so a
  // sentence in a third language is not taken for one of the pair. The trade-off: a short word in a
  // third language with the same alphabet (Ukrainian "привіт" with en/ru) counts as that pair language;
  // Google can't tell those apart reliably at that length either.
  // Returns a code from `pair`, or null when unsure.
  const HINT_MAX_LETTERS = 15;
  function scriptHint(text, pair) {
    const [a, b] = pair.map(scriptOf);
    if (a === b) return null;
    const letters = [...String(text || '')].filter((ch) => /\p{L}/u.test(ch));
    if (!letters.length || letters.length > HINT_MAX_LETTERS) return null;
    const share = (s) => letters.filter((ch) => scriptRe(s).test(ch)).length / letters.length;
    const [sa, sb] = [share(a), share(b)];
    // Only a non-Latin alphabet is a useful hint: dozens of languages write in Latin, so a short
    // Latin word may well be a third language ("Guten Morgen" with en/ru), and Google detects short
    // English reliably anyway.
    if (sa >= 0.6 && sb <= 0.2 && a !== 'Latin') return pair[0];
    if (sb >= 0.6 && sa <= 0.2 && b !== 'Latin') return pair[1];
    return null;
  }

  // Decides whether to switch the target language.
  //   pair:   the two languages, e.g. ['en', 'ru']
  //   source: the source language Google Translate is using (the detected one with "Detect language"),
  //           or null when nothing is detected (empty input); that changes nothing
  //   target: the selected target language
  //   last:   the source this decision was last made for
  // Returns { switchTo: code | null, last }. The target switches when the source changes to one
  // of the pair, or when source and target are the same. A target the user picked by hand stays
  // until the source language changes.
  function decide({ pair, source, target, last }) {
    if (!source) return { switchTo: null, last }; // empty input: a hand-picked target survives clearing
    if (!pair.includes(source)) return { switchTo: null, last: source };
    const want = pair[0] === source ? pair[1] : pair[0];
    if (target === want) return { switchTo: null, last: source };
    if (source !== last || target === source) return { switchTo: want, last: source };
    return { switchTo: null, last };
  }

  const api = { toGtCode, defaultPair, validPair, matchLanguage, scriptHint, decide, FALLBACK_PAIR };
  root.GtFlipCore = api;
  if (typeof module === 'object') module.exports = api;
})(globalThis);
