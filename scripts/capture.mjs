#!/usr/bin/env node
// Captures docs/translate.png for store screenshot 1 from the real translate.google.com, with the
// extension loaded: types an English sentence with the target set to English and waits for the
// flip to Russian. Needs network access to translate.google.com, so run it on a desktop, then
// `npm run store:assets`.
// Usage: npm run capture
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const extDir = path.resolve(import.meta.dirname, '..');
const out = path.join(extDir, 'docs/translate.png');
const extId = [...createHash('sha256').update(extDir).digest('hex').slice(0, 32)]
  .map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');

const ctx = await chromium.launchPersistentContext(mkdtempSync(path.join(tmpdir(), 'gtflip-')), {
  channel: 'chromium',
  args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`],
  viewport: { width: 1120, height: 560 },
  deviceScaleFactor: 1,
  locale: 'en-US',
  colorScheme: 'light',
});
const options = await ctx.newPage();
await options.goto(`chrome-extension://${extId}/src/options.html`);
await options.evaluate(() => globalThis.chrome.storage.sync.set({ pair: ['en', 'ru'], enabled: true }));
await options.close();

const page = await ctx.newPage();
await page.goto('https://translate.google.com/?sl=auto&tl=en&op=translate&hl=en');
// In the EU/UK Google first asks about cookies: decline.
if (page.url().includes('consent.google.')) {
  await page.getByRole('button', { name: /reject all/i }).first().click();
  await page.waitForURL(/translate\.google\.com/);
}
const box = page.locator('textarea').first();
await box.waitFor();
await box.click();
await page.keyboard.type('Good morning! Are we still meeting for lunch tomorrow?', { delay: 20 });
await page.waitForFunction(() => new URLSearchParams(location.search).get('tl') === 'ru', null, { timeout: 15000 });
await page.waitForTimeout(1500); // let the translation render
await page.mouse.move(0, 0);
mkdirSync(path.dirname(out), { recursive: true });
await page.screenshot({ path: out });
console.log(out);
await ctx.close();
