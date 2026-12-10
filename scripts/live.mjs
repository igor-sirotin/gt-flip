#!/usr/bin/env node
// Runs the extension against the real translate.google.com (needs network access to it).
// Same scenarios as the e2e check, but on Google's page, so it catches changes to their markup.
// Usage: npm run live [-- <screenshot-dir>]
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const extDir = path.resolve(import.meta.dirname, '..');
const shotDir = process.argv[2];
if (shotDir) mkdirSync(shotDir, { recursive: true });
const extId = [...createHash('sha256').update(extDir).digest('hex').slice(0, 32)]
  .map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');

const ctx = await chromium.launchPersistentContext(mkdtempSync(path.join(tmpdir(), 'gtflip-')), {
  channel: 'chromium',
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`],
  viewport: { width: 1280, height: 800 },
  locale: 'en-US',
});
const options = await ctx.newPage();
await options.goto(`chrome-extension://${extId}/src/options.html`);
const settings = (s) => options.evaluate((s) => globalThis.chrome.storage.sync.set(s), s);

const page = await ctx.newPage();
page.on('console', (m) => { if (m.text().startsWith('[GT Flip]')) console.log('   ', m.text()); });
const target = () => page.evaluate(() => new URLSearchParams(location.search).get('tl'));

async function open(query) {
  await page.goto(`https://translate.google.com/?op=translate&hl=en&${query}`);
  if (page.url().includes('consent.google.')) {
    await page.getByRole('button', { name: /reject all/i }).first().click();
    await page.waitForURL(/translate\.google\.com/);
  }
  await page.locator('textarea').first().waitFor();
}
async function type(text) {
  const box = page.locator('textarea').first();
  await box.fill('');
  await box.pressSequentially(text, { delay: 30 });
  await page.waitForTimeout(2500);
}
let failed = 0;
let n = 0;
async function expectTarget(code, step) {
  await page.waitForFunction((c) => new URLSearchParams(location.search).get('tl') === c, code, { timeout: 5000 }).catch(() => {});
  const got = await target();
  const detected = await page.evaluate(() => [...document.querySelectorAll('[role=tablist]')]
    .find((t) => t.getClientRects().length && t.querySelector('[data-language-code=auto]'))
    ?.querySelector('[role=tab][aria-selected=true]')?.textContent.trim());
  const ok = got === code;
  if (!ok) failed++;
  console.log(`${ok ? 'ok' : 'not ok'} - ${step} (source: ${detected}, target: ${got})`);
  if (shotDir) await page.screenshot({ path: path.join(shotDir, `${String(++n).padStart(2, '0')}.png`) });
}

await settings({ pair: ['en', 'ru'], enabled: true });
await open('sl=auto&tl=en');
await type('Привет, как дела?');
await expectTarget('en', 'Russian keeps English');
await type('Good morning, how are you?');
await expectTarget('ru', 'English switches to Russian');
await type('Добрый вечер');
await expectTarget('en', 'Russian switches back to English');
await type('hi');
await expectTarget('ru', 'a two-letter English word');
await type('да');
await expectTarget('en', 'a two-letter Russian word');
await type('Guten Morgen, wie geht es dir heute?');
await expectTarget('en', 'a German sentence is left alone');

await settings({ pair: ['en', 'ja'], enabled: true });
await open('sl=auto&tl=ru');
await type('Thank you very much');
await expectTarget('ja', 'Japanese, not in the recent tabs, from the full list');
await type('ありがとうございます');
await expectTarget('en', 'Japanese switches back to English');

await settings({ pair: ['en', 'ru'], enabled: true });
await open('sl=auto&tl=en&text=Good%20evening%20everyone');
await expectTarget('ru', 'text from a link');

await open('sl=auto&tl=en');
await type('Как дела?');
await page.locator('[role=tablist]').filter({ visible: true }).nth(1)
  .locator('[role=tab]:not([data-language-code=en]):not([data-language-code=ru])').first().click();
await page.waitForTimeout(1000);
const manual = await target();
await type('Как дела у тебя сегодня?');
await expectTarget(manual, `a target picked by hand (${manual}) stays`);

await settings({ pair: ['en', 'ru'], enabled: false });
await open('sl=auto&tl=en');
await type('Good morning');
await expectTarget('en', 'disabled does nothing');

await page.goto('https://translate.google.com/?sl=auto&tl=en&op=translate&hl=ru');
await settings({ pair: ['en', 'ru'], enabled: true });
await page.locator('textarea').first().waitFor();
await type('Good morning');
await expectTarget('ru', 'Russian interface');

await ctx.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
