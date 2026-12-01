'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { parseNames, readFileNames, familyCandidates, listInstalledFamilies, listUserFamilies, uninstallFamilies,
  installFonts, isInFontsDir, entriesOf, parseRegExport } = require('./installer');

// Font giả tối thiểu: sfnt với bảng name (platform 3, UTF-16BE)
function fakeFont(records, cff) {
  const strs = records.map(([, s]) => Buffer.from(s, 'utf16le').swap16());
  let so = 0;
  const hdr = Buffer.alloc(6 + 12 * records.length);
  hdr.writeUInt16BE(records.length, 2);
  hdr.writeUInt16BE(hdr.length, 4);
  records.forEach(([id], i) => {
    const r = 6 + 12 * i;
    hdr.writeUInt16BE(3, r); hdr.writeUInt16BE(1, r + 2); hdr.writeUInt16BE(0x409, r + 4);
    hdr.writeUInt16BE(id, r + 6); hdr.writeUInt16BE(strs[i].length, r + 8); hdr.writeUInt16BE(so, r + 10);
    so += strs[i].length;
  });
  const name = Buffer.concat([hdr, ...strs]);
  const nt = cff ? 2 : 1;
  const head = Buffer.alloc(12 + 16 * nt);
  head.writeUInt32BE(0x00010000, 0); head.writeUInt16BE(nt, 4);
  const tags = cff ? ['CFF ', 'name'] : ['name'];
  tags.forEach((t, i) => {
    head.write(t, 12 + 16 * i, 'latin1');
    head.writeUInt32BE(t === 'name' ? head.length : 0, 12 + 16 * i + 8);
    head.writeUInt32BE(t === 'name' ? name.length : 0, 12 + 16 * i + 12);
  });
  return Buffer.concat([head, name]);
}
const reader = (b) => (o, l) => b.subarray(o, o + l);

// parser
let r = parseNames(reader(fakeFont([[1, 'Roboto Light'], [2, 'Regular'], [4, 'Roboto Light'], [16, 'Roboto'], [17, 'Light']])));
assert.deepStrictEqual(r, { family: 'Roboto', full: 'Roboto Light', isCff: false });
r = parseNames(reader(fakeFont([[1, 'Archivo Black'], [2, 'Regular']], true)));
assert.deepStrictEqual(r, { family: 'Archivo Black', full: 'Archivo Black Regular', isCff: true });
const tmp = path.join(require('os').tmpdir(), 'fd-test.ttf');
fs.writeFileSync(tmp, fakeFont([[1, 'Lato'], [4, 'Lato Bold']]));
assert.strictEqual(readFileNames(tmp).family, 'Lato');
fs.unlinkSync(tmp);

// chuẩn hoá tên
const has = (v, f) => assert(familyCandidates(v).includes(f), `${v} -> ${f}`);
has('Roboto Bold Italic (TrueType)', 'Roboto');
has('Open Sans Condensed Light (TrueType)', 'Open Sans Condensed');
has('Inter Variable (TrueType)', 'Inter');
has('Archivo Black (TrueType)', 'Archivo Black');
has('Arial & Arial Black (TrueType)', 'Arial');
has('Source Sans 3 SemiBold (OpenType)', 'Source Sans 3');
has('Noto Sans 400 (TrueType)', 'Noto Sans');

// path an toàn + lọc theo family
const D = path.win32.join('C:\\', 'Users', 'u', 'AppData', 'Local', 'Microsoft', 'Windows', 'Fonts');
assert(isInFontsDir(path.join(D, 'a.ttf'), D));
assert(isInFontsDir(path.join(D.toLowerCase(), 'sub', 'a.ttf'), D));
assert(!isInFontsDir(path.join(D, '..', '..', 'evil.ttf'), D));
assert(!isInFontsDir('C:\\Windows\\Fonts\\arial.ttf', D));
assert(!isInFontsDir(D, D));
const ents = [{ name: 'A', fams: ['Roboto'] }, { name: 'B', fams: ['Roboto Flex'] }, { name: 'C', fams: ['Lato Bold', 'Lato'] }];
assert.deepStrictEqual(entriesOf(ents, 'roboto').map((e) => e.name), ['A']);
assert.deepStrictEqual(entriesOf(ents, 'LATO').map((e) => e.name), ['C']);

// reg export: unescape + tên non-ASCII
const rx = parseRegExport('Windows Registry Editor Version 5.00\r\n\r\n[HKEY_X]\r\n"Tên Việt (TrueType)"="C:\\\\a\\\\b.ttf"\r\n"x"=hex(2):41,00\r\n');
assert.deepStrictEqual(rx, [{ name: 'Tên Việt (TrueType)', data: 'C:\\a\\b.ttf' }]);

// chạy thật trên máy này, phải nhanh
(async () => {
  const t = Date.now();
  const list = await listInstalledFamilies();
  const ms = Date.now() - t;
  assert(Array.isArray(list));
  // vòng cài -> gỡ thật bằng font giả (cài per-user, tự dọn)
  const fam = 'FDTest Zz Qq';
  const f = path.join(require('os').tmpdir(), 'FDTestZzQq-Regular.ttf');
  fs.writeFileSync(f, fakeFont([[1, fam], [2, 'Regular'], [4, fam + ' Regular']]));
  await installFonts([f]);
  assert((await listUserFamilies()).includes(fam));
  assert((await listInstalledFamilies()).includes(fam));
  assert.strictEqual((await uninstallFamilies([fam]))[fam], 'removed');
  assert(!(await listUserFamilies()).includes(fam));
  assert(!(await listInstalledFamilies()).includes(fam));
  assert.strictEqual((await uninstallFamilies([fam, 'Arial']))[fam], 'not-found');
  assert.strictEqual((await uninstallFamilies(['Arial'])).Arial, 'system');
  fs.unlinkSync(f);

  // 2 file trùng full name, cài song song -> 2 value khác nhau, cả 2 file bị gỡ; thêm 1 file mồ côi
  const fam2 = 'FDTest Dup Ww', dir = path.join(require('os').tmpdir(), 'fd-dup');
  fs.mkdirSync(dir, { recursive: true });
  const a = path.join(dir, 'FDDup[wght].ttf'), b = path.join(dir, 'FDDup-Regular.ttf');
  const font2 = fakeFont([[1, fam2], [2, 'Regular'], [4, fam2 + ' Regular']]);
  fs.writeFileSync(a, font2); fs.writeFileSync(b, font2);
  await Promise.all([installFonts([a]), installFonts([b])]);
  const udir = path.join(process.env.LOCALAPPDATA, 'Microsoft', 'Windows', 'Fonts');
  const cu = require('child_process').execFileSync('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts'], { encoding: 'utf8' });
  assert.strictEqual(cu.split(/\r?\n/).filter((l) => /FDDup/.test(l)).length, 2);
  fs.copyFileSync(a, path.join(udir, 'FDOrphan.ttf'));
  assert((await listUserFamilies()).includes(fam2));
  assert.strictEqual((await uninstallFamilies([fam2]))[fam2], 'removed');
  assert(!(await listUserFamilies()).includes(fam2));
  assert(!fs.readdirSync(udir).some((x) => /^FDDup|^FDOrphan/.test(x)));
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`OK (${list.length} family, ${ms}ms)`);
})();
