const test = require('node:test');
const assert = require('node:assert');
const core = require('../src/core.js');
const LANGS = require('../src/languages.js');

const CODES = LANGS.map(([code]) => code);
const EN_NAMES = LANGS.map(([code, name]) => [name, code]);
const PAIR = ['en', 'ru'];

test('decide: switches the target to the other language of the pair', () => {
  assert.deepStrictEqual(core.decide({ pair: PAIR, source: 'en', target: 'en', last: null }), { switchTo: 'ru', last: 'en' });
  assert.deepStrictEqual(core.decide({ pair: PAIR, source: 'ru', target: 'ru', last: 'en' }), { switchTo: 'en', last: 'ru' });
  assert.deepStrictEqual(core.decide({ pair: PAIR, source: 'en', target: 'de', last: null }), { switchTo: 'ru', last: 'en' });
});

test('decide: does nothing when the target is already right', () => {
  assert.deepStrictEqual(core.decide({ pair: PAIR, source: 'ru', target: 'en', last: null }), { switchTo: null, last: 'ru' });
});

test('decide: keeps a target the user picked until the source language changes', () => {
  // Russian detected, the extension chose English, then the user picked German by hand.
  assert.deepStrictEqual(core.decide({ pair: PAIR, source: 'ru', target: 'de', last: 'ru' }), { switchTo: null, last: 'ru' });
  // Now the user types English: the pair takes over again.
  assert.deepStrictEqual(core.decide({ pair: PAIR, source: 'en', target: 'de', last: 'ru' }), { switchTo: 'ru', last: 'en' });
});

test('decide: always fixes a target equal to the source', () => {
  assert.deepStrictEqual(core.decide({ pair: PAIR, source: 'ru', target: 'ru', last: 'ru' }), { switchTo: 'en', last: 'ru' });
});

test('decide: ignores languages outside the pair and empty input', () => {
  assert.deepStrictEqual(core.decide({ pair: PAIR, source: 'de', target: 'ru', last: 'en' }), { switchTo: null, last: 'de' });
  // Clearing the input keeps a hand-picked target for the same language...
  assert.deepStrictEqual(core.decide({ pair: PAIR, source: null, target: 'de', last: 'ru' }), { switchTo: null, last: 'ru' });
  assert.deepStrictEqual(core.decide({ pair: PAIR, source: 'ru', target: 'de', last: 'ru' }), { switchTo: null, last: 'ru' });
  // ...and on first use, or after a third language, the pair applies.
  assert.deepStrictEqual(core.decide({ pair: PAIR, source: 'ru', target: 'de', last: null }), { switchTo: 'en', last: 'ru' });
  assert.deepStrictEqual(core.decide({ pair: PAIR, source: 'ru', target: 'de', last: 'de' }), { switchTo: 'en', last: 'ru' });
});

test('decide: never loops once the target is set', () => {
  let state = { source: 'en', target: 'en', last: null };
  const r1 = core.decide({ pair: PAIR, ...state });
  assert.strictEqual(r1.switchTo, 'ru');
  const r2 = core.decide({ pair: PAIR, source: 'en', target: 'ru', last: r1.last });
  assert.strictEqual(r2.switchTo, null);
});

test('matchLanguage: reads detected labels in any interface language', () => {
  assert.strictEqual(core.matchLanguage('Russian - Detected', EN_NAMES), 'ru');
  assert.strictEqual(core.matchLanguage('English - Detected', EN_NAMES), 'en');
  const ruNames = [['английский', 'en'], ['русский', 'ru'], ['немецкий', 'de']];
  assert.strictEqual(core.matchLanguage('английский (определен автоматически)', ruNames), 'en');
  assert.strictEqual(core.matchLanguage('Detect language', EN_NAMES), null);
  assert.strictEqual(core.matchLanguage('', EN_NAMES), null);
});

test('matchLanguage: the longest name wins', () => {
  assert.strictEqual(core.matchLanguage('Malayalam - Detected', EN_NAMES), 'ml');
  assert.strictEqual(core.matchLanguage('Malay - Detected', EN_NAMES), 'ms');
  assert.strictEqual(core.matchLanguage('Chinese (Traditional) - Detected', EN_NAMES), 'zh-TW');
  assert.strictEqual(core.matchLanguage('Portuguese (Portugal) - Detected', EN_NAMES), 'pt-PT');
});

test('scriptHint: the alphabet decides between languages that write differently', () => {
  assert.strictEqual(core.scriptHint('да', PAIR), 'ru');
  assert.strictEqual(core.scriptHint('ok', PAIR), null); // Latin: could be any of dozens of languages
  assert.strictEqual(core.scriptHint('Guten Morgen', PAIR), null);
  assert.strictEqual(core.scriptHint('привет, hi', PAIR), null);
  assert.strictEqual(core.scriptHint('123 !?', PAIR), null);
  assert.strictEqual(core.scriptHint('ありがとう', ['en', 'ja']), 'ja');
  assert.strictEqual(core.scriptHint('שלום', ['iw', 'en']), 'iw');
  assert.strictEqual(core.scriptHint('Γειά', ['de', 'el']), 'el');
});

test('scriptHint: longer text is left to Google Translate', () => {
  assert.strictEqual(core.scriptHint('Guten Morgen, wie geht es dir?', PAIR), null);
  assert.strictEqual(core.scriptHint('Доброе утро, друзья', PAIR), null);
});

test('scriptHint: less common alphabets are not taken for Latin', () => {
  assert.strictEqual(core.scriptHint('ok', ['ru', 'dv']), null);
  assert.strictEqual(core.scriptHint('ދިވެހި', ['en', 'dv']), 'dv');
  assert.strictEqual(core.scriptHint('ଧନ୍ୟବାଦ', ['en', 'or']), 'or');
});

test('scriptHint: no hint when both languages share an alphabet', () => {
  assert.strictEqual(core.scriptHint('hallo', ['en', 'de']), null);
  assert.strictEqual(core.scriptHint('привіт', ['ru', 'uk']), null);
  assert.strictEqual(core.scriptHint('谢谢', ['ja', 'zh-CN']), null);
});

test('toGtCode and defaultPair follow the browser language', () => {
  assert.strictEqual(core.toGtCode('de-AT', CODES), 'de');
  assert.strictEqual(core.toGtCode('pt-PT', CODES), 'pt-PT');
  assert.strictEqual(core.toGtCode('pt-BR', CODES), 'pt');
  assert.strictEqual(core.toGtCode('zh-TW', CODES), 'zh-TW');
  assert.strictEqual(core.toGtCode('zh_CN', CODES), 'zh-CN');
  assert.strictEqual(core.toGtCode('he', CODES), 'iw');
  assert.strictEqual(core.toGtCode('nb', CODES), 'no');
  assert.strictEqual(core.toGtCode('zh', CODES), 'zh-CN');
  assert.strictEqual(core.toGtCode('zh-HK', CODES), 'zh-TW');
  assert.strictEqual(core.toGtCode('xx', CODES), null);
  assert.deepStrictEqual(core.defaultPair('de-DE', CODES), ['en', 'de']);
  assert.deepStrictEqual(core.defaultPair('en-GB', CODES), ['en', 'ru']);
  assert.deepStrictEqual(core.defaultPair('', CODES), ['en', 'ru']);
});

test('validPair', () => {
  assert.ok(core.validPair(['en', 'ru'], CODES));
  assert.ok(!core.validPair(['en', 'en'], CODES));
  assert.ok(!core.validPair(['en'], CODES));
  assert.ok(!core.validPair(['en', 'xx'], CODES));
  assert.ok(!core.validPair(null, CODES));
});

test('language list has unique codes and names', () => {
  assert.strictEqual(new Set(CODES).size, CODES.length);
  assert.strictEqual(new Set(LANGS.map(([, n]) => n)).size, LANGS.length);
  for (const c of [...PAIR, 'iw', 'zh-CN', 'pt-PT']) assert.ok(CODES.includes(c), c);
});
