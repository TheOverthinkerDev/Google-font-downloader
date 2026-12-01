'use strict';
const fs = require('fs');
const path = require('path');

const CATALOG_URL = 'https://fonts.google.com/metadata/fonts';
const DETAIL_URL = 'https://fonts.google.com/metadata/fonts/';
const DOWNLOAD_URL = 'https://fonts.google.com/download/list?family=';
const TTL = 24 * 3600 * 1000;

// Strip the XSSI prefix )]}' that some Google endpoints prepend.
const parse = (t) => JSON.parse(t.replace(/^\)\]\}'\s*/, ''));

const MAX_FILE = 50 * 1024 * 1024;

// fetch + body read under one timeout (a hung network must never block startup/install). kind: 'text' | 'buffer'.
async function get(url, ms = 20000, kind = 'text') {
  try {
    const r = await fetch(url, { headers: { 'user-agent': 'FontDock' }, signal: AbortSignal.timeout(ms) });
    if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`);
    if (kind === 'text') return await r.text();
    if (+r.headers.get('content-length') > MAX_FILE) throw new Error(`${url}: file too large`);
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length > MAX_FILE) throw new Error(`${url}: file too large`);
    return b;
  } catch (e) {
    if (e.name === 'TimeoutError') throw new Error(`Hết thời gian chờ (${ms / 1000}s): ${url}`);
    throw e;
  }
}
const getJson = async (url) => parse(await get(url));

function defaultCacheDir() {
  try { return require('electron').app.getPath('userData'); } catch { return path.join(require('os').tmpdir(), 'fontdock'); }
}

// Google's own data has "NaN" designer entries (27 Rubik families); drop them.
const clean = (list) => list.map((f) => ({ ...f, designers: (f.designers || []).filter((d) => d && d !== 'NaN') }));

// Returns familyMetadataList with every field as served by fonts.google.com.
// Note: `languages` is [] in the bulk endpoint; use getFamilyDetail() for it.
async function getCatalog({ cacheDir = defaultCacheDir(), force = false } = {}) {
  const file = path.join(cacheDir, 'catalog.json');
  let cached;
  try { cached = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  if (cached && !force && Date.now() - cached.fetchedAt < TTL) return clean(cached.families);
  try {
    const j = await getJson(CATALOG_URL);
    if (!Array.isArray(j.familyMetadataList) || !j.familyMetadataList.length) throw new Error('bad catalog');
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ fetchedAt: Date.now(), families: j.familyMetadataList, axisRegistry: j.axisRegistry }));
    return clean(j.familyMetadataList);
  } catch (e) {
    if (cached) return clean(cached.families); // offline: stale cache beats nothing
    throw e;
  }
}

// Per-family detail: languages ("vi_Latn"...), coverage, description, designers[{name,bio}], stats...
const getFamilyDetail = (family) => {
  if (typeof family !== 'string' || !family.trim() || family.length > 100) throw new Error('Invalid family name');
  return getJson(DETAIL_URL + encodeURIComponent(family));
};

// variant: 'all' | 'static' | 'variable'. Google's zip keeps variable files at the root and statics in static/;
// a family without a static/ folder has only one set, so every variant returns it.
async function downloadFamily(family, destDir, onFile = () => {}, variant = 'all') {
  const { manifest } = await getJson(DOWNLOAD_URL + encodeURIComponent(family));
  const all = (manifest.fileRefs || []).filter((f) => /\.(ttf|otf)$/i.test(f.filename));
  const statics = all.filter((f) => /^static\//i.test(f.filename));
  const refs = !statics.length || variant === 'all' ? all
    : variant === 'static' ? statics : all.filter((f) => !statics.includes(f));
  if (!refs.length) throw new Error(`No font files for "${family}"`);
  const dest = path.resolve(destDir);
  fs.mkdirSync(dest, { recursive: true });
  const out = [];
  onFile(0, refs.length);
  for (const f of refs) {
    if (!/^https:\/\/fonts\.gstatic\.com\//.test(f.url)) throw new Error('Unexpected URL ' + f.url);
    // basename only: blocks traversal via filename ("../", absolute paths)
    const target = path.join(dest, path.basename(f.filename.replace(/\\/g, '/')));
    if (path.dirname(target) !== dest) throw new Error('Unsafe filename ' + f.filename);
    fs.writeFileSync(target, await get(f.url, 60000, 'buffer'));
    out.push(target);
    onFile(out.length, refs.length);
  }
  return out;
}

// ---- Material Symbols (fonts.google.com/icons) ----
const ICON_URL = 'https://fonts.google.com/metadata/icons?key=material_symbols&incomplete=true';
const SVG_BASE = 'https://fonts.gstatic.com/s/i/short-term/release/';

// Full catalog object { host, asset_url_pattern, families, icons[{name,version,popularity,codepoint,categories,tags,sizes_px,...}] }.
async function getIconCatalog({ cacheDir = defaultCacheDir(), force = false } = {}) {
  const file = path.join(cacheDir, 'icons.json');
  let cached;
  try { cached = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  if (cached && !force && Date.now() - cached.fetchedAt < TTL) return cached.data;
  try {
    const data = await getJson(ICON_URL);
    if (!Array.isArray(data.icons) || !data.icons.length) throw new Error('bad icon catalog');
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ fetchedAt: Date.now(), data }));
    return data;
  } catch (e) {
    if (cached) return cached.data;
    throw e;
  }
}

const snap = (v, list) => list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
const svgCache = new Map();

// Variant folder is e.g. default | fill1 | wght300 | wght300grad200fill1 | gradN25 (order: wght, grad, fill; wght400/grad0/fill0 omitted).
async function getIconSvg(name, { style = 'outlined', fill = 0, wght = 400, grad = 0, opsz = 24 } = {}) {
  if (!/^[a-z0-9_]+$/.test(name)) throw new Error('Invalid icon name: ' + name);
  if (!['outlined', 'rounded', 'sharp'].includes(style)) throw new Error('Invalid style: ' + style);
  const w = snap(+wght || 400, [100, 200, 300, 400, 500, 600, 700]);
  const g = snap(+grad || 0, [-25, 0, 200]);
  const variant = (w !== 400 ? 'wght' + w : '') + (g ? 'grad' + (g < 0 ? 'N' + -g : g) : '') + (fill ? 'fill1' : '') || 'default';
  const url = `${SVG_BASE}materialsymbols${style}/${name}/${variant}/${snap(+opsz || 24, [20, 24, 40, 48])}px.svg`;
  if (!svgCache.has(url)) {
    const t = await get(url).catch((e) => { throw /HTTP 404/.test(e.message) ? new Error(`Icon "${name}" (${style}, ${variant}) not found: HTTP 404`) : e; });
    if (!t.startsWith('<svg')) throw new Error('Unexpected response for ' + url);
    svgCache.set(url, t);
  }
  return svgCache.get(url);
}

// ---- Tags (Feeling / Appearance / ... filter panel) ----
// Source: Google's own google/fonts repo (tags/tags_ui_details.textproto = the layout fonts.google.com uses,
// tags/all/families.csv = "Family,,/Tag/Path,weight"). No metadata endpoint on fonts.google.com serves tags.
const TAGS_RAW = 'https://raw.githubusercontent.com/google/fonts/main/tags/';
const q = (block, key) => [...block.matchAll(new RegExp(key + ':\\s*"([^"]*)"', 'g'))].map((m) => m[1]);

function buildTags(proto, csv, catalog) {
  const blocks = (kind) => [...proto.matchAll(new RegExp(kind + ' \\{\\s*key: "([^"]*)"\\s*value: \\{([\\s\\S]*?)\\n  \\}', 'g'))];
  const members = Object.fromEntries(blocks('id_to_group_member').map(([, id, b]) => [id, b]));
  const groups = Object.fromEntries(blocks('id_to_group').map(([, id, b]) => [id, b]));
  const rows = [];
  for (const line of csv.split(/\r?\n/)) {
    const m = line.match(/^(.*?),,(\/[^,]*),([\d.]+)$/);
    if (m) rows.push([m[1], m[2], +m[3]]);
  }
  const layout = q(proto.match(/ui_layout \{[\s\S]*?\n\}/)[0], 'ui_group_id');
  return {
    source: TAGS_RAW,
    groups: layout.map((gid) => ({
      id: gid,
      label: q(groups[gid], 'group_label')[0] || gid,
      icon: q(groups[gid], 'group_icon')[0],
      tags: q(groups[gid], 'group_member_id').map((mid) => {
        const b = members[mid];
        const tagNames = q(b, 'tag_names');
        const families = Object.create(null); // family names are untrusted keys ("__proto__")
        const hit = (path) => tagNames.some((t) => (t.endsWith('/*') ? path.startsWith(t.slice(0, -1)) : path === t || path === t + ' Script')); // " Script": upstream CSV spells /Script/Upright as "Upright Script"
        for (const [fam, path, w] of rows) if (hit(path)) families[fam] = Math.max(families[fam] || 0, w);
        // Technology has no CSV rows: derive from catalog (Variable = has axes, Color = colorCapabilities).
        if (tagNames.includes('/Technology/Variable')) for (const f of catalog) if (f.axes.length) families[f.family] = 100;
        if (tagNames.includes('/Technology/Color')) for (const f of catalog) if (f.colorCapabilities.length) families[f.family] = 100;
        return { id: mid, label: q(b, 'display_name')[0] || mid, sampleFamily: q(b, 'display_font')[0], fontSize: q(b, 'display_font_size')[0], tagNames, families };
      }),
    })),
  };
}

// { groups:[{id,label,icon,tags:[{id,label,sampleFamily,fontSize,tagNames,families:{[family]:weight}}]}] ; sampleFamily = Google's display_font for the button.
async function getTags({ cacheDir = defaultCacheDir(), force = false } = {}) {
  const file = path.join(cacheDir, 'tags.json');
  let cached;
  try { cached = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {}
  if (cached && !force && Date.now() - cached.fetchedAt < TTL) return cached.data;
  try {
    const [proto, csv, catalog] = await Promise.all([get(TAGS_RAW + 'tags_ui_details.textproto'), get(TAGS_RAW + 'all/families.csv'), getCatalog({ cacheDir })]);
    const data = buildTags(proto, csv, catalog);
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ fetchedAt: Date.now(), data }));
    return data;
  } catch (e) {
    if (cached) return cached.data;
    throw e;
  }
}

module.exports = { getCatalog, getFamilyDetail, downloadFamily, getIconCatalog, getIconSvg, getTags };
