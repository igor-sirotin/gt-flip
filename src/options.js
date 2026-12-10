const ext = globalThis.chrome;
const core = globalThis.GtFlipCore;
const LANGS = globalThis.GtFlipLanguages;
const CODES = LANGS.map(([code]) => code);
const NAMES = new Map(LANGS);
const $ = (id) => document.getElementById(id);

let statusTimer = null;
function status(text) {
  $('status').textContent = text;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { $('status').textContent = ''; }, 1500);
}

function fill(select) {
  for (const [code, name] of LANGS) select.append(new Option(name, code));
}

function summary() {
  const a = NAMES.get($('lang-a').value);
  const b = NAMES.get($('lang-b').value);
  $('summary').textContent = `Type in ${a} to get ${b}, and in ${b} to get ${a}.`;
}

async function save() {
  const pair = [$('lang-a').value, $('lang-b').value];
  const enabled = $('enabled').checked;
  if (!core.validPair(pair, CODES)) {
    // Keep the on/off choice even while the pair is incomplete.
    await ext.storage.sync.set({ enabled });
    $('summary').textContent = 'Pick two different languages.';
    return;
  }
  summary();
  await ext.storage.sync.set({ pair, enabled });
  status('Saved');
}

async function load() {
  $('version').textContent = `v${ext.runtime.getManifest().version}`;
  fill($('lang-a'));
  fill($('lang-b'));
  const stored = await ext.storage.sync.get({ pair: null, enabled: true });
  const pair = core.validPair(stored.pair, CODES) ? stored.pair : core.defaultPair(ext.i18n.getUILanguage(), CODES);
  [$('lang-a').value, $('lang-b').value] = pair;
  $('enabled').checked = stored.enabled !== false;
  summary();
}

for (const id of ['lang-a', 'lang-b', 'enabled']) $(id).addEventListener('change', save);
$('swap').addEventListener('click', () => {
  [$('lang-a').value, $('lang-b').value] = [$('lang-b').value, $('lang-a').value];
  save();
});

load();
