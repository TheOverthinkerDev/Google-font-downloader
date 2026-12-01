'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { getCatalog, downloadFamily, getIconCatalog, getIconSvg, getTags, getFamilyDetail } = require('./gfonts');

(async () => {
  assert.throws(() => getFamilyDetail(''), /Invalid/);
  assert.throws(() => getFamilyDetail('x'.repeat(101)), /Invalid/);
  assert.throws(() => getFamilyDetail({}), /Invalid/);
  if (process.env.OFFLINE) return console.log('OK (offline: network checks skipped)');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gfonts-'));
  const cat = await getCatalog({ cacheDir: tmp });
  assert(cat.length > 1000, 'catalog too small');
  const r = cat.find((f) => f.family === 'Roboto');
  for (const k of ['category', 'subsets', 'axes', 'fonts', 'popularity', 'trending', 'dateAdded', 'designers', 'stroke', 'classifications', 'colorCapabilities'])
    assert(k in r, 'missing ' + k);
  assert((await getCatalog({ cacheDir: tmp })).length === cat.length, 'cache read');
  const files = await downloadFamily('Roboto', path.join(tmp, 'dl'));
  assert(files.length >= 1 && files.every((f) => path.isAbsolute(f) && fs.statSync(f).size > 1000));
  const ic = await getIconCatalog({ cacheDir: tmp });
  assert(ic.icons.length > 3000 && ic.icons.every((i) => i.name && Array.isArray(i.categories)), 'icon catalog');
  for (const o of [{ style: 'rounded', fill: 1, wght: 700 }, { grad: -25 }, { opsz: 48 }, { wght: 100, grad: 200, fill: 1, opsz: 20 }])
    assert((await getIconSvg('home', o)).startsWith('<svg'), 'svg ' + JSON.stringify(o));
  await assert.rejects(getIconSvg('../x'), /Invalid/);
  await assert.rejects(getIconSvg('no_such_icon_zzz'), /not found/);
  const tg = await getTags({ cacheDir: tmp });
  assert(tg.groups.length >= 6 && tg.groups.find((g) => g.label === 'Feeling').tags.some((t) => t.label === 'Calm'), 'tag groups');
  const names = new Set(cat.map((f) => f.family));
  for (const g of tg.groups) for (const t of g.tags) {
    assert(t.sampleFamily, 'no sample ' + t.id);
    if (t.id === 'Not text') continue; // upstream has no family rows for it
    assert(Object.keys(t.families).some((f) => names.has(f)), 'tag without families: ' + g.label + '/' + t.id);
  }
  console.log('OK', cat.length, 'families;', files.length, 'files');
  fs.rmSync(tmp, { recursive: true, force: true });
})().catch((e) => { console.error(e); process.exit(1); });
