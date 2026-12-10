#!/usr/bin/env node
// Loads the unpacked extension into Chromium and runs it against test/fixtures/translate.html,
// served as https://translate.google.com/ so the content script matches. No network needed.
// Usage: npm run e2e
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const extDir = path.resolve(import.meta.dirname, '..');
const fixture = readFileSync(path.join(extDir, 'test/fixtures/translate.html'), 'utf8');
const extId = [...createHash('sha256').update(extDir).digest('hex').slice(0, 32)]
  .map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');

const ctx = await chromium.launchPersistentContext(mkdtempSync(path.join(tmpdir(), 'gtflip-')), {
  channel: 'chromium',
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`],
});
await ctx.route('https://translate.google.com/**', (route) => route.fulfill({ contentType: 'text/html', body: fixture }));

const options = await ctx.newPage();
await options.goto(`chrome-extension://${extId}/src/options.html`);
const settings = (s) => options.evaluate((s) => globalThis.chrome.storage.sync.set(s), s);

const page = await ctx.newPage();
const target = () => page.evaluate(() => new URLSearchParams(location.search).get('tl'));
async function type(text) {
  await page.fill('textarea', text);
  await page.waitForTimeout(700);
}
async function expectTarget(code, step) {
  await page.waitForFunction((c) => new URLSearchParams(location.search).get('tl') === c, code, { timeout: 3000 })
    .catch(() => {});
  assert.equal(await target(), code, step);
  console.log(`ok - ${step}`);
}

let failed = false;
async function scenario(name, fn) {
  try {
    await fn();
  } catch (e) {
    failed = true;
    console.log(`not ok - ${name}: ${e.message}`);
  }
}

await scenario('en/ru pair', async () => {
  await settings({ pair: ['en', 'ru'], enabled: true });
  await page.goto('https://translate.google.com/?sl=auto&tl=en&op=translate');
  await type('Привет, как дела?');
  await expectTarget('en', 'Russian keeps English');
  await type('good morning');
  await expectTarget('ru', 'English switches to Russian');
  await type('Привет');
  await expectTarget('en', 'Russian switches back to English');
  await type('да');
  await expectTarget('en', 'short Cyrillic misdetected as Macedonian still counts as Russian');
  await type('Guten Morgen, wie geht es dir heute?');
  await expectTarget('en', 'a language outside the pair is left alone');
});

await scenario('manual target stays', async () => {
  await page.goto('https://translate.google.com/?sl=auto&tl=en&op=translate');
  await type('Привет, как дела?');
  await page.click('#text-mode .tgt [data-language-code="es"]');
  await type('Привет, как дела сегодня?');
  await expectTarget('es', 'a target picked by hand stays while the language is the same');
  await type('hello there');
  await expectTarget('ru', 'typing the other language applies the pair again');
});

await scenario('language not in the recent tabs', async () => {
  await settings({ pair: ['en', 'ja'], enabled: true });
  await page.goto('https://translate.google.com/?sl=auto&tl=ru&op=translate');
  await type('thank you');
  await expectTarget('ja', 'picked from the full language list');
  await type('ありがとう');
  await expectTarget('en', 'and back via the tab');
});

await scenario('manual source language', async () => {
  await settings({ pair: ['en', 'ru'], enabled: true });
  await page.goto('https://translate.google.com/?sl=en&tl=en&op=translate');
  await page.waitForTimeout(500);
  await expectTarget('ru', 'source picked as English sets the target to Russian');
});

await scenario('disabled', async () => {
  await settings({ pair: ['en', 'ru'], enabled: false });
  await page.goto('https://translate.google.com/?sl=auto&tl=en&op=translate');
  await type('good morning');
  await page.waitForTimeout(500);
  assert.equal(await target(), 'en', 'disabled does nothing');
  console.log('ok - disabled does nothing');
  await settings({ enabled: true });
  await type('good morning to you');
  await expectTarget('ru', 'turning it back on applies at once');
});

await ctx.close();
process.exit(failed ? 1 : 0);
