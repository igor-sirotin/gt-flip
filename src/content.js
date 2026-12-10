// GT Flip content script for translate.google.com.
//
// Google Translate renders one language bar per mode (text, images, documents, websites); only the
// one for the current mode is visible. Each bar has a source tablist (its first tab is "Detect
// language", data-language-code="auto", whose label becomes e.g. "Russian - Detected"), a target
// tablist with the recently used languages, and two hidden listboxes with every language
// ([role=option][data-language-code]). Clicking a tab or an option is how a user switches, so the
// extension does the same: no class names, no URL rewriting unless the page offers nothing else.
(function () {
  'use strict';

  const ext = globalThis.chrome;
  const core = globalThis.GtFlipCore;
  const LANGS = globalThis.GtFlipLanguages;
  const CODES = LANGS.map(([code]) => code);
  const log = (...args) => console.debug('[GT Flip]', ...args);

  let settings = null; // null until the stored settings are read: nothing happens before that
  let last = null; // source language the last decision was made for
  let pending = null; // { code, from, until, viaUrl } while a switch we made is settling

  // ── Reading the page ────────────────────────────────────────────────────────

  const visible = (el) => el.getClientRects().length > 0;
  const codeSel = (code) => `[data-language-code="${CSS.escape(code)}"]`;
  const selectedCode = (tablist) =>
    tablist?.querySelector('[role="tab"][aria-selected="true"]')?.getAttribute('data-language-code') ?? null;

  function ancestorWith(el, selector, count) {
    let a = el?.parentElement;
    while (a && a.querySelectorAll(selector).length < count) a = a.parentElement;
    return a;
  }

  // The language bar of the current mode: { srcTabs, tgtTabs, srcList, tgtList } (lists may be null).
  function findBar() {
    const sources = [...document.querySelectorAll('[role="tablist"]')]
      .filter((t) => t.querySelector('[role="tab"][data-language-code="auto"]'));
    const srcTabs = sources.find(visible) ?? sources[0];
    if (!srcTabs) return null;
    const pair = ancestorWith(srcTabs, '[role="tablist"]', 2);
    const tgtTabs = pair && [...pair.querySelectorAll('[role="tablist"]')]
      .find((t) => t !== srcTabs && t.querySelector('[role="tab"][data-language-code]'));
    if (!tgtTabs) return null;
    let srcList = null;
    let tgtList = null;
    // The full lists live in the same bar; if the nearest container with two lists also holds
    // another bar's tablists, they are not this bar's, so use the tabs only.
    const scope = ancestorWith(srcTabs, '[role="listbox"]', 2);
    const ownLists = scope && scope.querySelectorAll('[role="tablist"]').length <= 2;
    for (const lb of ownLists ? scope.querySelectorAll('[role="listbox"]') : []) {
      if (lb.querySelector('[role="option"][data-language-code="auto"]')) srcList ??= lb;
      else if (lb.querySelector('[role="option"][data-language-code]')) tgtList ??= lb;
    }
    return { srcTabs, tgtTabs, srcList, tgtList };
  }

  // [name, code] pairs in the page's interface language, read from the source language list.
  const namesCache = new WeakMap();
  function languageNames(srcList) {
    if (!srcList) return LANGS.map(([code, name]) => [name, code]);
    if (namesCache.has(srcList)) return namesCache.get(srcList);
    const names = [];
    for (const opt of srcList.querySelectorAll('[role="option"][data-language-code]')) {
      const code = opt.getAttribute('data-language-code');
      if (code === 'auto') continue;
      const copy = opt.cloneNode(true);
      copy.querySelectorAll('i').forEach((icon) => icon.remove()); // material icon ligatures
      const name = copy.textContent.trim();
      if (name) names.push([name, code]);
    }
    if (names.length) namesCache.set(srcList, names);
    return names.length ? names : LANGS.map(([code, name]) => [name, code]);
  }

  function sourceText() {
    const boxes = [...document.querySelectorAll('textarea')];
    return (boxes.find(visible) ?? boxes[0])?.value ?? '';
  }

  function readState(bar) {
    const selected = selectedCode(bar.srcTabs);
    let source = selected;
    if (selected === 'auto') {
      const label = bar.srcTabs.querySelector('[role="tab"][data-language-code="auto"]')?.textContent ?? '';
      source = core.matchLanguage(label, languageNames(bar.srcList));
      if (!settings.pair.includes(source)) source = core.scriptHint(sourceText(), settings.pair) ?? source;
    }
    const target = selectedCode(bar.tgtTabs) ?? new URLSearchParams(location.search).get('tl');
    return { source, target };
  }

  // ── Switching ───────────────────────────────────────────────────────────────

  // Last resort, reloads the page. Only in text mode, where the text is in the URL too; in the
  // image, document and website modes a reload would lose what the user loaded.
  function switchByUrl(code) {
    const url = new URL(location.href);
    if ((url.searchParams.get('op') ?? 'translate') !== 'translate') return;
    if (url.searchParams.get('tl') === code) return;
    url.searchParams.set('tl', code);
    log('switching target via URL to', code);
    location.replace(url.href);
  }

  function switchTarget(bar, code) {
    const tab = bar.tgtTabs.querySelector(`[role="tab"]${codeSel(code)}`);
    if (tab) {
      log('switching target to', code, '(tab)');
      tab.click();
      return true;
    }
    const option = bar.tgtList?.querySelector(`[role="option"]${codeSel(code)}`);
    if (option) {
      log('switching target to', code, '(language list)');
      option.click();
      return true;
    }
    return false;
  }

  // ── Main loop ───────────────────────────────────────────────────────────────

  function evaluate() {
    if (!settings?.enabled) return;
    const bar = findBar();
    if (!bar) return;
    const { source, target } = readState(bar);

    if (pending) {
      if (target === pending.code) {
        pending = null;
      } else if (Date.now() < pending.until) {
        return; // our click is still being applied
      } else {
        // The click did not take: fall back to the URL once, unless the target changed to
        // something else in the meantime (the user picked one) or the source moved on.
        const { code, from, viaUrl } = pending;
        pending = null;
        const want = core.decide({ pair: settings.pair, source, target, last: null }).switchTo;
        if (!viaUrl && target === from && want === code) {
          pending = { code, from, until: Date.now() + 3000, viaUrl: true };
          switchByUrl(code);
        }
        return;
      }
    }

    const result = core.decide({ pair: settings.pair, source, target, last });
    last = result.last;
    if (!result.switchTo) return;
    log(`source ${source}, target ${target} → ${result.switchTo}`);
    pending = { code: result.switchTo, from: target, until: Date.now() + 3000, viaUrl: false };
    if (!switchTarget(bar, result.switchTo)) {
      pending.viaUrl = true;
      switchByUrl(result.switchTo);
    }
  }

  let timer = null;
  function schedule() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      evaluate();
    }, 80);
  }

  function applySettings(stored) {
    settings = {
      enabled: stored.enabled !== false,
      pair: core.validPair(stored.pair, CODES) ? stored.pair : core.defaultPair(ext.i18n.getUILanguage(), CODES),
    };
    last = null;
    pending = null;
    schedule();
  }

  ext.storage.sync.get({ enabled: true, pair: null }).then(applySettings);
  ext.storage.onChanged.addListener((_changes, area) => {
    if (area === 'sync') ext.storage.sync.get({ enabled: true, pair: null }).then(applySettings);
  });

  new MutationObserver(schedule).observe(document.documentElement, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['aria-selected'],
  });
  document.addEventListener('input', schedule, true);
  // Pending switches time out without any DOM change, so check again now and then.
  setInterval(() => { if (pending) schedule(); }, 500);
})();
