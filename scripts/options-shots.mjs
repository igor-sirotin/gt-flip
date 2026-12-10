#!/usr/bin/env node
// Screenshots the options popup in light and dark: <out-dir>/<prefix>-{light,dark}.png (2x).
// With --store it writes docs/options.png (light), used for store screenshot 2.
// Usage: node scripts/options-shots.mjs <out-dir> [prefix] | node scripts/options-shots.mjs --store
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const extDir = path.resolve(import.meta.dirname, '..');
const store = process.argv[2] === '--store';
const outDir = store ? path.join(extDir, 'docs') : path.resolve(process.argv[2] || 'shots');
const prefix = process.argv[3] || 'options';
mkdirSync(outDir, { recursive: true });
// Chrome derives unpacked extension IDs from the directory path.
const extId = [...createHash('sha256').update(extDir).digest('hex').slice(0, 32)]
  .map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');

for (const scheme of store ? ['light'] : ['light', 'dark']) {
  const ctx = await chromium.launchPersistentContext(mkdtempSync(path.join(tmpdir(), 'gtflip-')), {
    channel: 'chromium',
    args: [`--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`],
    viewport: { width: 400, height: 300 },
    deviceScaleFactor: 2,
    colorScheme: scheme,
  });
  const page = await ctx.newPage();
  const url = `chrome-extension://${extId}/src/options.html`;
  await page.goto(url);
  await page.evaluate(() => globalThis.chrome.storage.sync.set({ pair: ['en', 'ru'], enabled: true }));
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  const out = path.join(outDir, store ? 'options.png' : `${prefix}-${scheme}.png`);
  await page.screenshot({ path: out, fullPage: true });
  console.log(out);
  await ctx.close();
}
