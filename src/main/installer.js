'use strict';
// Cài font per-user (không cần admin) và liệt kê family đã cài. Xem CONTRACT.md.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const FONTS_DIR = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
  'Microsoft', 'Windows', 'Fonts'
);
const REG_PATH = 'Software\\Microsoft\\Windows NT\\CurrentVersion\\Fonts';

// ---- Bảng name của TTF/OTF/TTC. read(offset, len) -> Buffer ----
function decode(buf, platform) {
  if (platform === 3 || platform === 0) return Buffer.from(buf).swap16().toString('utf16le');
  return buf.toString('latin1'); // shortcut: Mac Roman coi như latin1, đủ cho tên Google Fonts
}

function parseNames(read) {
  let base = 0;
  let head = read(0, 12);
  if (head.toString('latin1', 0, 4) === 'ttcf') { base = read(12, 4).readUInt32BE(0); head = read(base, 12); }
  const n = head.readUInt16BE(4);
  const dir = read(base + 12, n * 16);
  let off = 0, len = 0, isCff = false;
  for (let i = 0; i < n; i++) {
    const tag = dir.toString('latin1', i * 16, i * 16 + 4);
    if (tag === 'CFF ') isCff = true;
    if (tag === 'name') { off = dir.readUInt32BE(i * 16 + 8); len = dir.readUInt32BE(i * 16 + 12); }
  }
  if (!len) throw new Error('Không có bảng name');
  const t = read(off, len);
  const count = t.readUInt16BE(2), strOff = t.readUInt16BE(4);
  const best = {}; // nameID -> {score, text}
  for (let i = 0; i < count; i++) {
    const r = 6 + i * 12;
    const platform = t.readUInt16BE(r), lang = t.readUInt16BE(r + 4), id = t.readUInt16BE(r + 6);
    const l = t.readUInt16BE(r + 8), o = t.readUInt16BE(r + 10);
    if (![1, 2, 4, 16, 17].includes(id)) continue;
    const score = platform === 3 ? (lang === 0x409 ? 4 : 3) : platform === 0 ? 2 : platform === 1 ? 1 : 0;
    if (!score || (best[id] && best[id].score >= score)) continue;
    best[id] = { score, text: decode(t.subarray(strOff + o, strOff + o + l), platform) };
  }
  const g = (id) => best[id] && best[id].text;
  const family = g(16) || g(1);
  if (!family) throw new Error('Không có tên family');
  return { family, full: g(4) || [family, g(17) || g(2)].filter(Boolean).join(' '), isCff };
}

function readFileNames(file) {
  const fd = fs.openSync(file, 'r');
  try {
    return parseNames((o, l) => { const b = Buffer.alloc(l); fs.readSync(fd, b, 0, l, o); return b; });
  } finally { fs.closeSync(fd); }
}

// ---- Chuẩn hoá tên value registry -> tên family ----
const STYLE_RE = /\s+(thin|extra ?light|ultra ?light|light|regular|book|medium|semi ?bold|demi ?bold|bold|extra ?bold|ultra ?bold|black|heavy|italic|oblique|variable|vf|[1-9]00)$/i;

// Trả [tên gốc, tên đã bỏ hậu tố]. Ví dụ "Archivo Black" -> cả "Archivo Black" lẫn "Archivo"
// shortcut: font HKLM chỉ có "X Black" sẽ báo nhầm "X" đã cài; HKCU thì đọc file nên chính xác.
function familyCandidates(valueName) {
  const out = [];
  for (let part of valueName.replace(/\s*\((TrueType|OpenType)\)\s*$/i, '').replace(/\s*\[[^\]]*\]\s*$/, '').split(' & ')) {
    part = part.trim();
    if (!part) continue;
    out.push(part);
    let s = part;
    while (STYLE_RE.test(s)) s = s.replace(STYLE_RE, '');
    if (s && s !== part) out.push(s);
  }
  return out;
}

// ---- reg query ----
function run(cmd, args) {
  return new Promise((resolve, reject) =>
    execFile(cmd, args, { windowsHide: true, maxBuffer: 32 << 20, encoding: 'utf8' },
      (e, stdout, stderr) => (e ? reject(Object.assign(e, { stderr })) : resolve(stdout))));
}

// reg export ghi UTF-16 nên tên non-ASCII không hỏng như stdout của reg query (codepage OEM).
function parseRegExport(text) {
  const rows = [];
  const un = (x) => x.replace(/\\(.)/g, '$1');
  for (const line of text.split(/\r?\n/)) {
    const m = /^"((?:[^"\\]|\\.)*)"="((?:[^"\\]|\\.)*)"$/.exec(line);
    if (m) rows.push({ name: un(m[1]), data: un(m[2]) });
  }
  return rows;
}

async function regValues(hive) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fontdock-'));
  try {
    const f = path.join(tmp, 'r.reg');
    await run('reg.exe', ['export', hive + '\\' + REG_PATH, f, '/y']);
    return parseRegExport(fs.readFileSync(f, 'utf16le'));
  } catch (_) { return []; } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// Family của một value: đọc từ file; file mất/hỏng -> đoán theo tên value
function entryFams(name, data) {
  try { return [readFileNames(data).family]; } catch (_) { return familyCandidates(name); }
}

async function listInstalledFamilies() {
  const [lm, cu] = await Promise.all([regValues('HKLM'), regValues('HKCU')]);
  const set = new Set();
  for (const { name, data } of lm) familyCandidates(name).forEach((f) => set.add(f));
  for (const { name, data } of cu) {
    (/^[a-z]:\\/i.test(data) ? entryFams(name, data) : familyCandidates(name)).forEach((f) => set.add(f));
  }
  return [...set];
}

// ---- Cài đặt: Node đọc tên, một lần PowerShell copy + registry + AddFontResource + broadcast ----
const PS_HEAD = String.raw`
param([string]$Manifest, [string]$RegPath)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -Namespace FD -Name W -MemberDefinition @'
[DllImport("gdi32.dll", CharSet=CharSet.Unicode)] public static extern int AddFontResourceW(string f);
[DllImport("gdi32.dll", CharSet=CharSet.Unicode)] public static extern bool RemoveFontResourceW(string f);
[DllImport("kernel32.dll", CharSet=CharSet.Unicode)] public static extern bool MoveFileExW(string a, string b, int f);
[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr SendMessageTimeoutW(IntPtr h, uint m, UIntPtr w, IntPtr l, uint f, uint t, out UIntPtr r);
'@
`;

const PS_INSTALL = String.raw`
# PS 5.1 ConvertFrom-Json emits a JSON array as ONE object; @(...) would wrap it again, so enumerate it directly
$items = ConvertFrom-Json (Get-Content -Raw -Encoding UTF8 -LiteralPath $Manifest)
$reg = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($RegPath)
$err = @{}
$fresh = @()
foreach ($i in $items) {
  try {
    if (-not (Test-Path -LiteralPath $i.dest)) { $fresh += $i }
    if ($i.src -ne $i.dest) {
      $same = $false
      if (Test-Path -LiteralPath $i.dest) {
        $a = Get-Item -LiteralPath $i.src; $b = Get-Item -LiteralPath $i.dest
        $same = ($a.Length -eq $b.Length) -and ((Get-FileHash -LiteralPath $i.src).Hash -eq (Get-FileHash -LiteralPath $i.dest).Hash)
        # font cũ đã nạp trong tiến trình này sẽ khoá file: gỡ ra trước khi ghi đè
        if (-not $same) { for ($k = 0; $k -lt 20 -and [FD.W]::RemoveFontResourceW($i.dest); $k++) {} }
      }
      if (-not $same) {
        try { Copy-Item -LiteralPath $i.src -Destination $i.dest -Force }
        catch { throw "Không ghi đè được $($i.dest): file đang bị ứng dụng khác dùng (đóng ứng dụng đó rồi thử lại). $($_.Exception.Message)" }
      }
    }
    # value cũ cùng file nhưng khác tên (định dạng tên trước đây) -> bỏ để không bị lặp
    foreach ($n in $reg.GetValueNames()) { if ($n -ne $i.name -and [string]$reg.GetValue($n) -eq $i.dest) { $reg.DeleteValue($n) } }
    $reg.SetValue($i.name, $i.dest, 'String')
    [void][FD.W]::AddFontResourceW($i.dest)
  } catch { $err[[string]$i.src] = $_.Exception.Message } # [string]: PSObject keys break ConvertTo-Json
}
# một file lỗi -> hoàn tác các file mới của lượt này (file đã có từ trước giữ nguyên)
if ($err.Count -gt 0) {
  foreach ($i in $fresh) {
    try {
      for ($k = 0; $k -lt 20 -and [FD.W]::RemoveFontResourceW($i.dest); $k++) {}
      $reg.DeleteValue($i.name, $false)
      if (Test-Path -LiteralPath $i.dest) { Remove-Item -LiteralPath $i.dest -Force }
    } catch {}
  }
}
`;

// Gỡ: manifest [{name, path}] đã được Node lọc (path nằm trong thư mục Fonts của user). Giá trị trả về theo path: 'reboot' hoặc lỗi.
const PS_UNINSTALL = String.raw`
$items = ConvertFrom-Json (Get-Content -Raw -Encoding UTF8 -LiteralPath $Manifest)
$reg = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($RegPath)
$err = @{}
foreach ($i in $items) {
  try {
    for ($k = 0; $k -lt 50 -and [FD.W]::RemoveFontResourceW($i.path); $k++) {}
    # xoá file trước: nếu không xoá được thì giữ value, không để file mồ côi
    if (Test-Path -LiteralPath $i.path) {
      try { Remove-Item -LiteralPath $i.path -Force }
      catch {
        if ([FD.W]::MoveFileExW($i.path, $null, 4)) { $err[[string]$i.path] = 'reboot' }
        else { throw "file đang bị ứng dụng khác khoá, không xoá được ($($_.Exception.Message))" }
      }
    }
    if ($i.name) { $reg.DeleteValue($i.name, $false) }
  } catch { $err[[string]$i.path] = $_.Exception.Message }
}
`;

const PS_TAIL = String.raw`
$r = [UIntPtr]::Zero
[void][FD.W]::SendMessageTimeoutW([IntPtr]0xFFFF, 0x1D, [UIntPtr]::Zero, [IntPtr]::Zero, 2, 1000, [ref]$r)
ConvertTo-Json -Compress -InputObject $err
`;

// Một lần PowerShell cho cả lô: trả object {khoá: thông điệp} (rỗng = ổn hết)
async function runPs(body, items) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fontdock-'));
  try {
    const manifest = path.join(tmp, 'm.json'), script = path.join(tmp, 'i.ps1');
    fs.writeFileSync(manifest, JSON.stringify(items), 'utf8');
    fs.writeFileSync(script, '﻿' + PS_HEAD + body + PS_TAIL, 'utf8'); // BOM để PowerShell 5.1 đọc đúng UTF-8
    const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', script, '-Manifest', manifest, '-RegPath', REG_PATH]);
    return JSON.parse(out.trim().split(/\r?\n/).pop() || '{}');
  } catch (e) {
    throw new Error(e.stderr ? `${e.message}\n${e.stderr}` : e.message);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

async function installFonts(filePaths) {
  if (!filePaths || !filePaths.length) return;
  fs.mkdirSync(FONTS_DIR, { recursive: true });
  const items = filePaths.map((src) => {
    src = path.resolve(src);
    const { full, isCff } = readFileNames(src);
    // luôn kèm tên file: variable/static trùng full name (vd "Roboto Regular") và cài song song không đè value của nhau
    const name = `${full} [${path.parse(src).name}] (${isCff ? 'OpenType' : 'TrueType'})`;
    return { src, dest: path.join(FONTS_DIR, path.basename(src)), name };
  });
  const errs = await runPs(PS_INSTALL, items);
  const keys = Object.keys(errs);
  if (keys.length) throw new Error(keys.map((k) => `${path.basename(k)}: ${errs[k]}`).join('\n') + '\n(các file mới của lượt cài này đã được hoàn tác)');
}

// ---- Gỡ font (chỉ per-user) ----
// Chặn path traversal: chỉ chấp nhận file nằm trực tiếp/lồng trong thư mục Fonts của user.
function isInFontsDir(p, dir = FONTS_DIR) {
  const rel = path.relative(path.resolve(dir).toLowerCase(), path.resolve(p).toLowerCase());
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

// Các value HKCU trỏ vào thư mục Fonts của user, kèm family (đọc từ file; file mất -> đoán theo tên value, mồ côi).
async function userEntries() {
  const out = [], known = new Set();
  for (const { name, data } of await regValues('HKCU')) {
    if (!/^[a-z]:\\/i.test(data) || !isInFontsDir(data)) continue;
    const p = path.resolve(data);
    known.add(p.toLowerCase());
    out.push({ name, path: p, fams: entryFams(name, p) });
  }
  // file mồ côi (không còn value trỏ tới) nhưng bảng name đọc được: name=null để PS bỏ qua bước xoá value
  let files = [];
  try { files = fs.readdirSync(FONTS_DIR); } catch (_) { /* chưa có thư mục */ }
  for (const f of files) {
    const p = path.join(FONTS_DIR, f);
    if (!/\.(ttf|otf|ttc|otc)$/i.test(f) || known.has(p.toLowerCase())) continue;
    try { out.push({ name: null, path: p, fams: [readFileNames(p).family] }); } catch (_) { /* không phải font */ }
  }
  return out;
}

const entriesOf = (entries, family) => entries.filter((e) => e.fams.some((f) => f.toLowerCase() === family.toLowerCase()));

async function listUserFamilies() {
  const set = new Set();
  // file đọc được -> fams[0] là family thật; mồ côi -> phần tử cuối (đã bỏ hậu tố)
  for (const e of await userEntries()) set.add(e.fams[e.fams.length - 1]);
  return [...set];
}

async function uninstallFamilies(families) {
  const result = {};
  const [entries, lm] = [await userEntries(), await regValues('HKLM')];
  const system = new Set(lm.flatMap((r) => familyCandidates(r.name).map((f) => f.toLowerCase())));
  const items = [], owner = {}; // path -> family
  for (const fam of families) {
    const hits = entriesOf(entries, fam);
    if (!hits.length) { result[fam] = system.has(fam.toLowerCase()) ? 'system' : 'not-found'; continue; }
    result[fam] = 'removed';
    for (const e of hits) { items.push({ name: e.name, path: e.path }); owner[e.path] = fam; }
  }
  if (!items.length) return result;
  let errs;
  try { errs = await runPs(PS_UNINSTALL, items); } catch (e) {
    for (const fam of new Set(Object.values(owner))) result[fam] = 'error: ' + e.message;
    return result;
  }
  for (const [p, msg] of Object.entries(errs)) {
    const fam = owner[path.resolve(p)];
    if (fam) result[fam] = 'error: ' + (msg === 'reboot' ? 'sẽ xoá sau khi khởi động lại' : msg);
  }
  return result;
}

module.exports = { installFonts, listInstalledFamilies, listUserFamilies, uninstallFamilies,
  parseNames, readFileNames, familyCandidates, isInFontsDir, entriesOf, parseRegExport };
