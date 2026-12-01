import '@material/web/textfield/outlined-text-field.js';
import '@material/web/select/outlined-select.js';
import '@material/web/select/select-option.js';
import '@material/web/checkbox/checkbox.js';
import '@material/web/button/filled-button.js';
import '@material/web/button/text-button.js';
import '@material/web/slider/slider.js';
import '@material/web/switch/switch.js';
import { applyInstallProgress, settleProgress } from './progress.js';
import './tooltip.js';
import './loading.js';
import '@material/web/button/outlined-button.js';
import '@material/web/dialog/dialog.js';
import '@material/web/iconbutton/icon-button.js';
import '@material/web/button/filled-tonal-button.js';
import { openDetail, refreshDetail } from './detail.js';
import { showIcons } from './icons.js';
import '@material/web/select/filled-select.js';
import { initFilters, buildFilters, renderActive } from './filters.js';
import { initSettings } from './settings.js';
import { initTopbar, updateBag, refreshCarets, caretButton, hasVariable, openVariantMenu } from './topbar.js';
import '@material/web/iconbutton/filled-tonal-icon-button.js';
import '@material/web/icon/icon.js';

const $ = (id) => document.getElementById(id);
const api = window.fontdock;
const PAGE = 48;
const rank = (n) => (typeof n === 'number' ? n : 1e9);
const SORTS = {
  trending: ['Thịnh hành', (a, b) => (b.trending || 0) - (a.trending || 0)],
  popularity: ['Phổ biến nhất', (a, b) => rank(a.popularity) - rank(b.popularity)],
  newest: ['Mới nhất', (a, b) => String(b.dateAdded || '').localeCompare(String(a.dateAdded || ''))],
  name: ['Tên (A–Z)', (a, b) => a.family.localeCompare(b.family)],
  relevance: ['Liên quan', (a, b) => relOf(b) - relOf(a) || rank(a.popularity) - rank(b.popularity)],
};
// độ liên quan = weight cao nhất của font trong các tag đang chọn (0 nếu chưa chọn tag)
function relOf(f) {
  let m = 0;
  for (const [gid, set] of Object.entries(S.tagSel)) for (const tid of set) { const w = (S.tagObj.get(gid + '/' + tid) || {}).families; if (w && w[f.family] > m) m = w[f.family]; }
  return m;
}
const SCRIPT_VN = { vietnamese: 'Tiếng Việt', latin: 'Latin', 'latin-ext': 'Latin mở rộng', cyrillic: 'Kirin', 'cyrillic-ext': 'Kirin mở rộng', greek: 'Hy Lạp', 'greek-ext': 'Hy Lạp mở rộng', arabic: 'Ả Rập', hebrew: 'Do Thái', thai: 'Thái', devanagari: 'Devanagari', japanese: 'Nhật', korean: 'Hàn', 'chinese-simplified': 'Hán giản thể', 'chinese-traditional': 'Hán phồn thể', 'chinese-hongkong': 'Hán Hồng Kông' };
const VN = { Handwriting: 'Chữ viết tay' };
const DEFAULT_TEXT = 'Hãy thử gõ chữ của bạn ở đây';
const defText = () => S.defText || DEFAULT_TEXT; // câu mẫu khi ô xem trước trống (đổi được trong Cài đặt)

const S = {
  fams: [], inst: new Set(), view: [], shown: 0, sel: new Set(), prog: new Map(),
  q: '', sort: 'popularity', script: '', cat: new Set(), cls: new Set(), stroke: new Set(),
  tech: new Set(), prop: new Set(), minStyles: 0, installed: '', noto: false, onlySel: false,
  ready: new Set(), busy: new Set(), counted: new Set(), batch: { total: 0, finished: 0 },
  text: '', size: 40, weight: 400,
  tags: [], tagSel: {}, tagIdx: new Map(), tagObj: new Map(), lang: '', variant: 'static', viewMode: 'grid',
};

// ---- helpers ----
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const styleCount = (f) => Object.keys(f.fonts || {}).length;
const axisTags = (f) => new Set((f.axes || []).map((a) => a.tag));
const isVariable = (f) => (f.axes || []).length > 0;
const hasItalic = (f) => Object.keys(f.fonts || {}).some((k) => k.endsWith('i'));
const isInstalled = (f) => S.inst.has(f.family.toLowerCase());
const byName = (n) => S.fams.find((f) => f.family === n);
const PROPS = {
  wght: ['Nhiều độ đậm', (f) => axisTags(f).has('wght') || new Set(Object.keys(f.fonts || {}).map((k) => parseInt(k))).size > 1],
  wdth: ['Độ rộng', (f) => axisTags(f).has('wdth')],
  slnt: ['Độ nghiêng', (f) => axisTags(f).has('slnt') || axisTags(f).has('ital') || hasItalic(f)],
  axes: ['Từ 2 trục biến thiên', (f) => (f.axes || []).length >= 2],
};
const TECH = { variable: ['Variable', isVariable], color: ['Font màu', (f) => (f.colorCapabilities || []).length > 0] };
const unique = (get) => [...new Set(S.fams.flatMap((f) => [].concat(get(f) ?? [])).filter(Boolean))].sort();

// ---- lọc + sắp xếp ----
function applyFilters() {
  const q = S.q.trim().toLowerCase();
  const tagGroups = Object.entries(S.tagSel).filter(([, s]) => s.size).map(([gid, s]) => [...s].map((tid) => S.tagIdx.get(gid + '/' + tid)));
  const list = S.fams.filter((f) => {
    if (q && !f.family.toLowerCase().includes(q)) return false;
    if (!S.noto && f.isNoto) return false;
    if (S.script && !(f.subsets || []).includes(S.script)) return false;
    if (S.cat.size && !S.cat.has(f.category)) return false;
    if (S.cls.size && !(f.classifications || []).some((c) => S.cls.has(c))) return false;
    if (S.stroke.size && !S.stroke.has(f.stroke)) return false;
    for (const t of S.tech) if (!TECH[t][1](f)) return false;
    for (const p of S.prop) if (!PROPS[p][1](f)) return false;
    if (styleCount(f) < S.minStyles) return false;
    if (S.installed === 'yes' && !isInstalled(f)) return false;
    if (S.installed === 'no' && isInstalled(f)) return false;
    if (S.onlySel && !S.sel.has(f.family)) return false;
    for (const sets of tagGroups) if (!sets.some((st) => st && st.has(f.family))) return false; // OR trong nhóm, AND giữa các nhóm
    return true;
  });
  S.view = list.sort(SORTS[S.sort][1]);
  S.shown = 0;
  $('grid').replaceChildren();
  cardOf.clear();
  $('empty').hidden = S.view.length > 0;
  $('count').textContent = `${S.view.length.toLocaleString('vi')} / ${S.fams.length.toLocaleString('vi')} font`;
  renderActive();
  more();
}

// ---- thẻ font ----
const cardOf = new Map();
function makeCard(f, i = 0) {
  const el = document.createElement('div');
  el.className = 'card';
  el.dataset.family = f.family;
  el.style.setProperty('--i', i % 12);
  const meta = [VN[f.category] || f.category, `${styleCount(f)} kiểu`, isVariable(f) ? 'Variable' : '', (f.colorCapabilities || []).length ? 'Màu' : '', f.designers && f.designers[0]].filter(Boolean).map(esc).join(' · ');
  el.innerHTML = `<div class="card-head"><md-checkbox aria-label="Chọn ${esc(f.family)}"></md-checkbox><button type="button" class="name" aria-label="Xem chi tiết ${esc(f.family)}">${esc(f.family)}</button><span class="status"></span></div><div class="prog"></div><div class="aa" aria-hidden="true">Aa</div><div class="meta">${meta}</div><div class="preview"></div>`;
  const cb = el.querySelector('md-checkbox');
  cb.checked = S.sel.has(f.family);
  el.classList.toggle('sel', cb.checked);
  cb.addEventListener('change', () => {
    cb.checked ? S.sel.add(f.family) : S.sel.delete(f.family);
    el.classList.toggle('sel', cb.checked);
    refreshBar();
  });
  cardOf.set(f.family, el);
  io.observe(el);
  paintCard(el, f);
  return el;
}
function paintCard(el, f = byName(el.dataset.family)) {
  const p = S.prog.get(f.family);
  const state = p && p.state !== 'done' ? p.state : isInstalled(f) ? (isUserInstalled(f) ? 'ok-user' : 'ok') : '';
  if (el._state !== state) {
    el._state = state;
    const L = { downloading: ['busy', 'Đang tải'], installing: ['busy', 'Đang cài'], error: ['err', 'Lỗi'], ok: ['ok', 'Đã cài'], 'ok-user': ['ok', 'Đã cài'] }[state];
    const btn = state === 'ok' ? ['done', 'check', 'Font hệ thống – cần gỡ trong Cài đặt Windows'] : state === 'ok-user' ? ['done rm', 'check', 'Gỡ font'] : state === 'error' ? ['err', 'refresh', 'Thử lại'] : state ? null : ['', 'download', 'Cài font này'];
    el.querySelector('.status').innerHTML =
      (L ? `<span class="badge ${L[0]}" ${p && p.error ? `title="${esc(p.error)}"` : ''}>${L[1]}</span>` : '') +
      (btn ? `<md-filled-tonal-icon-button class="qi ${btn[0]}" aria-label="${btn[2]}" title="${btn[2]}"><md-icon class="i-main">${btn[1]}</md-icon>${state === 'ok-user' ? '<md-icon class="i-del">delete</md-icon>' : ''}</md-filled-tonal-icon-button>` : '');
    const box = el.querySelector('.prog'), busy = state === 'downloading' || state === 'installing';
    if (busy) { if (!box.querySelector('wavy-progress:not(.wp-out)')) box.innerHTML = `<wavy-progress aria-label="Tiến độ cài ${esc(f.family)}"></wavy-progress>`; }
    else settleProgress(box, state === 'error');
    el.classList.toggle('failed', state === 'error');
  }
  applyInstallProgress(el.querySelector('wavy-progress'), p);
  const pv = el.querySelector('.preview');
  pv.textContent = S.text || defText();
  pv.classList.toggle('loading', !S.ready.has(f.family));
  pv.style.fontFamily = `'${f.family}',sans-serif`; // cỡ/độ đậm lấy từ biến CSS trên #grid (applyPreviewStyle)
  el.querySelector('.aa').style.fontFamily = `'${f.family}',sans-serif`;
}

// ---- nạp font lười qua Google Fonts CSS2 (&text= cho nhẹ) ----
// Gom: mỗi lượt IntersectionObserver tạo MỘT <link> cho tối đa BATCH family (css2 nhận nhiều family=).
// Gỡ: link mà mọi family của nó đã có link mới hơn (đổi chữ xem trước) hoặc không còn thẻ trên lưới.
const BATCH = 12;
const fontText = () => [...new Set((S.text || defText()) + 'Aa')].join('');
const linkOf = new Map(); // family → { link, text } đang phục vụ family đó
function famSpec(f) {
  const ax = (f.axes || []).find((a) => a.tag === 'wght');
  if (ax) return `:wght@${ax.min}..${ax.max}`;
  const w = [...new Set(Object.keys(f.fonts || {}).filter((k) => !k.endsWith('i')).map(parseFloat))].sort((a, b) => a - b);
  return w.length ? `:wght@${w.join(';')}` : '';
}
function pruneLinks() {
  for (const l of document.querySelectorAll('link[data-fams]')) {
    const fams = l._fams;
    if (fams.every((n) => (linkOf.get(n) || {}).link !== l || !cardOf.has(n))) {
      l.remove();
      fams.forEach((n) => { if ((linkOf.get(n) || {}).link === l) linkOf.delete(n); });
    }
  }
}
let pending = new Set(), flushT = false;
function loadFont(el) {
  const f = byName(el.dataset.family);
  if (!f) return;
  const cur = linkOf.get(f.family);
  if (cur && cur.text === fontText()) return;
  pending.add(f);
  if (!flushT) { flushT = true; queueMicrotask(flushFonts); } // gom mọi thẻ trong cùng một lượt observer (rAF đứng khi cửa sổ ở nền)
}
function flushFonts() {
  flushT = false;
  const text = fontText(), list = [...pending];
  pending = new Set();
  for (let i = 0; i < list.length; i += BATCH) fontLink(list.slice(i, i + BATCH), text);
}
function fontLink(fams, text) {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.dataset.fams = fams.length;
  l._fams = fams.map((f) => f.family);
  l.href = `https://fonts.googleapis.com/css2?${fams.map((f) => 'family=' + encodeURIComponent(f.family).replace(/%20/g, '+') + famSpec(f)).join('&')}&text=${encodeURIComponent(text)}&display=swap`;
  const ready = () => fams.forEach((f) => {
    const mark = () => { S.ready.add(f.family); const c = cardOf.get(f.family); if (c) c.querySelector('.preview').classList.remove('loading'); };
    document.fonts.load(`${S.weight} ${S.size}px "${f.family}"`, text).then(mark, mark);
  });
  l.onload = () => { ready(); pruneLinks(); }; // gỡ link cũ chỉ khi link mới đã có, tránh nháy font dự phòng
  l.onerror = () => { // css2 trả 400 cho cả lượt nếu một family sai → tách từng family
    if (fams.length > 1) { l.remove(); fams.forEach((f) => fontLink([f], text)); } else ready();
  };
  document.head.append(l);
  fams.forEach((f) => linkOf.set(f.family, { link: l, text }));
}
const visible = new Set();
const scroller = $('grid').parentElement;
const io = new IntersectionObserver((es) => {
  for (const e of es) e.isIntersecting ? (visible.add(e.target), loadFont(e.target)) : visible.delete(e.target);
}, { root: scroller, rootMargin: '300px' });
let tDebounce;
// đổi chữ xem trước: chỉ thay chữ trên thẻ, nạp lại glyph cho thẻ đang thấy sau 300ms
function previewChanged() {
  const t = S.text || defText();
  document.querySelectorAll('#grid .preview').forEach((p) => { p.textContent = t; });
  clearTimeout(tDebounce);
  tDebounce = setTimeout(() => visible.forEach(loadFont), 300);
}
// cỡ / độ đậm: chỉ đổi biến CSS, không vẽ lại thẻ (font đã nạp đủ dải độ đậm)
function applyPreviewStyle() {
  const g = $('grid');
  g.style.setProperty('--pv-size', S.size + 'px');
  g.style.setProperty('--pv-weight', S.weight);
}
applyPreviewStyle();

// phân trang: thêm PAGE thẻ khi cuộn gần cuối
function more() {
  const frag = document.createDocumentFragment();
  S.view.slice(S.shown, S.shown + PAGE).forEach((f, i) => frag.append(makeCard(f, i)));
  S.shown += PAGE;
  $('grid').append(frag);
}
const sentIO = new IntersectionObserver((es) => { if (es[0].isIntersecting && S.shown < S.view.length) more(); }, { root: scroller, rootMargin: '600px' });
sentIO.observe($('sentinel'));

// ---- bộ lọc UI ----
function chips(title, opts, set, labelOf = (x) => x) { // nhóm filled toggle button (M3 Expressive)
  const d = document.createElement('div');
  d.className = 'fgroup';
  d.innerHTML = `${title ? `<h3>${title}</h3>` : ''}<div class="btn-group" role="group"></div>`;
  const g = d.querySelector('.btn-group');
  for (const o of opts) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tgl';
    b.textContent = labelOf(o);
    b.setAttribute('aria-pressed', set.has(o));
    b.onclick = () => {
      set.has(o) ? set.delete(o) : set.add(o);
      b.setAttribute('aria-pressed', set.has(o));
      applyFilters();
    };
    g.append(b);
  }
  return d;
}
function selectGroup(title, opts, cur, onChange, kind) {
  const d = document.createElement('div');
  d.className = 'fgroup';
  d.innerHTML = `<h3>${title}</h3><md-${kind === 'filled' ? 'filled' : 'outlined'}-select>${opts.map(([v, l]) => `<md-select-option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}><div slot="headline">${esc(l)}</div></md-select-option>`).join('')}</md-${kind === 'filled' ? 'filled' : 'outlined'}-select>`;
  d.querySelector('md-filled-select, md-outlined-select').addEventListener('change', (e) => onChange(e.target.value));
  return d;
}
function switchRow(label, key) {
  const d = document.createElement('div');
  d.className = 'fgroup switch-row';
  d.innerHTML = `<span>${label}</span><md-switch ${S[key] ? 'selected' : ''}></md-switch>`;
  d.querySelector('md-switch').addEventListener('change', (e) => { S[key] = e.target.selected; applyFilters(); });
  return d;
}
function resetAll() {
  Object.assign(S, { q: '', script: '', lang: '', minStyles: 0, installed: '', noto: false, onlySel: false });
  ['cat', 'cls', 'stroke', 'tech', 'prop'].forEach((k) => S[k].clear());
  Object.values(S.tagSel).forEach((s) => s.clear());
  $('q').value = '';
  buildFilters();
  applyFilters();
}
initFilters({ S, applyFilters, unique, SCRIPT_VN, VN, PROPS, esc, chips, selectGroup, switchRow, resetAll });

// ---- thanh hành động, cài đặt, snackbar ----
const failed = () => [...S.prog].filter(([, p]) => p.state === 'error').map(([n]) => n);
function refreshBar() {
  const n = S.sel.size, running = S.busy.size > 0, fails = failed();
  // while installing, each card shows its own progress, so the floating bar steps aside
  $('actionbar').classList.toggle('show', !running && (n > 0 || fails.length > 0));
  $('installLabel').textContent = `Cài ${n} font`;
  $('installBtn').hidden = running;
  $('installBtn').disabled = n === 0;
  $('clearSel').hidden = running || n === 0;
  $('retryBtn').hidden = running || fails.length === 0;
  $('retryBtn').textContent = `Thử lại ${fails.length} lỗi`;
  const rm = [...S.sel].filter((x) => isUserInstalled(byName(x))).length;
  $('rmBtn').hidden = running || rm === 0;
  $('rmBtn').textContent = `Gỡ ${rm} font`;
  updateBag(); refreshCarets();
  $('selInfo').textContent = n ? `Đã chọn ${n}` : fails.length ? 'Một số font chưa cài được' : '';
}
function toast(msg) {
  $('snackText').textContent = msg;
  $('snack').classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => $('snack').classList.remove('show'), 6000);
}
$('snackClose').onclick = () => $('snack').classList.remove('show');
async function refreshInstalled() {
  S.inst = new Set((await api.installed()).map((n) => n.toLowerCase()));
  try { S.userInst = new Set((await api.userInstalled()).map((n) => n.toLowerCase())); } catch { S.userInst = new Set(); } // main chưa có IPC → coi như không gỡ được
}
const isUserInstalled = (f) => !!(S.userInst && f && S.userInst.has(f.family.toLowerCase()));

// ---- gỡ font: luôn hỏi bằng md-dialog ----
function confirmUninstall(names) {
  const d = $('rmDialog');
  if (!d.parentElement.classList.contains('dialog-layer')) { // lớp z-index riêng: scrim của md-dialog (host display:contents) phải phủ cả thanh sticky
    const layer = document.createElement('div');
    layer.className = 'dialog-layer';
    layer.append(d);
    document.body.append(layer);
    d.querySelector('.rm-cancel').onclick = () => d.close('cancel');
    d.querySelector('.rm-confirm').onclick = () => d.close('remove');
  }
  d.querySelector('[slot=headline]').textContent = `Gỡ ${names.length} font?`;
  d.querySelector('.rm-list').textContent = names.join(', ');
  d.returnValue = '';
  d.show();
  return new Promise((res) => d.addEventListener('close', () => res(d.returnValue === 'remove'), { once: true }));
}
async function uninstallNames(list) {
  const names = list.filter((n) => isUserInstalled(byName(n)));
  if (!names.length || !(await confirmUninstall(names))) return;
  let res = {};
  try { res = await api.uninstall(names); } catch (e) { toast('Lỗi gỡ font: ' + (e.message || e)); return; }
  try { await refreshInstalled(); } catch { /* giữ danh sách cũ */ }
  const ok = names.filter((n) => res[n] === 'removed');
  const sys = names.filter((n) => res[n] === 'system');
  const bad = names.filter((n) => res[n] !== 'removed' && res[n] !== 'system');
  ok.forEach((n) => S.sel.delete(n));
  repaint(); refreshBar(); refreshDetail();
  toast([`Đã gỡ ${ok.length} font`, sys.length ? `${sys.join(', ')}: font hệ thống, cần gỡ trong Cài đặt Windows` : '', bad.length ? `lỗi: ${bad.map((n) => `${n} (${res[n] || 'không rõ'})`).join(', ')}` : ''].filter(Boolean).join(' · '));
  if (S.installed || S.onlySel) applyFilters();
}
const repaint = () => document.querySelectorAll('#grid .card').forEach((c) => {
  const on = S.sel.has(c.dataset.family);
  c.querySelector('md-checkbox').checked = on;
  c.classList.toggle('sel', on);
  paintCard(c);
});
function finishOne(n) { // mỗi font tính một lần vào tổng tiến độ
  if (S.counted.has(n)) return;
  S.counted.add(n);
  S.batch.finished++;
}
async function installNames(list, variant = S.variant) {
  const names = list.filter((n) => !S.busy.has(n));
  if (!names.length) return;
  names.forEach((n) => { S.busy.add(n); S.counted.delete(n); S.batch.total++; S.prog.set(n, { state: 'downloading' }); });
  repaint(); refreshBar(); refreshDetail();
  let res = {};
  try { res = await api.install(names, { variant }); } catch (e) { toast('Lỗi cài đặt: ' + (e.message || e)); }
  names.forEach((n) => { S.busy.delete(n); finishOne(n); });
  try { await refreshInstalled(); } catch (e) { /* giữ danh sách cũ */ }
  const ok = names.filter((n) => res[n] === 'done');
  const bad = names.filter((n) => res[n] !== 'done');
  ok.forEach((n) => { S.prog.delete(n); S.sel.delete(n); });
  bad.forEach((n) => { if (!S.prog.get(n) || S.prog.get(n).state !== 'error') S.prog.set(n, { state: 'error' }); });
  if (!S.busy.size) { S.batch = { total: 0, finished: 0 }; S.counted.clear(); }
  repaint(); refreshBar(); refreshDetail();
  toast(bad.length ? `Đã cài ${ok.length}, lỗi ${bad.length}: ${bad.join(', ')}` : `Đã cài ${ok.length} font`);
  if (S.installed || S.onlySel) applyFilters();
}
$('installBtn').onclick = () => installNames([...S.sel]);
$('retryBtn').onclick = () => installNames(failed());
$('rmBtn').onclick = () => uninstallNames([...S.sel]);
const detailCtx = { S, byName, isInstalled, installNames: (n, v) => installNames(n, v), esc, DEFAULT_TEXT, caretButton, hasVariable, openVariantMenu, isUserInstalled, uninstallNames };
$('grid').addEventListener('click', (e) => {
  const open = e.target.closest('.name, .preview, .meta');
  if (open) { openDetail(open.closest('.card').dataset.family, detailCtx, open.closest('.card').querySelector('.name')); return; }
  const b = e.target.closest('.qi');
  if (!b) return;
  const fam = b.closest('.card').dataset.family;
  if (b.classList.contains('rm')) uninstallNames([fam]);
  else if (b.classList.contains('done')) return; // font hệ thống: chỉ có tooltip
  else if (hasVariable([fam])) openVariantMenu(b, () => [fam]); // font variable bắt buộc chọn kiểu tải
  else installNames([fam]);
});
$('clearSel').onclick = () => {
  S.sel.clear();
  repaint(); refreshBar();
  if (S.onlySel) applyFilters();
};
api.onProgress((m) => {
  S.prog.set(m.family, m);
  if (m.state === 'done' || m.state === 'error') finishOne(m.family);
  const c = cardOf.get(m.family);
  if (c) paintCard(c);
  refreshBar();
  refreshDetail();
});

// ---- điều khiển ----
$('q').addEventListener('input', (e) => { S.q = e.target.value; applyFilters(); });
$('sample').addEventListener('input', (e) => { S.text = e.target.value; previewChanged(); });
$('size').addEventListener('input', (e) => { S.size = +e.target.value; $('sizeV').textContent = S.size; applyPreviewStyle(); });
$('weight').addEventListener('input', (e) => { S.weight = +e.target.value; $('wV').textContent = S.weight; applyPreviewStyle(); });
initTopbar({ S, SORTS, applyFilters, byName, installNames: (n, v) => installNames(n, v), esc, toast, repaint, refreshBar, isUserInstalled, uninstallNames });
initSettings({ S, DEFAULT_TEXT, previewChanged, toast });


// ---- khởi động ----
(async () => {
  try {
    [S.fams] = await Promise.all([api.catalog(), refreshInstalled()]);
  } catch (e) { $('loaderText').textContent = 'Không tải được danh sách font: ' + (e.message || e); return; }
  $('loader').hidden = true;
  buildFilters();
  applyFilters();
  try {
    const t = await api.tags();
    S.tags = (t && t.groups) || [];
    for (const g of S.tags) for (const tg of g.tags) { const k = g.id + '/' + tg.id; S.tagObj.set(k, tg); S.tagIdx.set(k, new Set(Object.keys(tg.families || {}))); }
    buildFilters();
  } catch (e) { /* offline: giữ bộ lọc cơ bản */ }
})();

// ---- điều hướng: navigation rail, chuyển màn kiểu fade-through (90ms ra, 210ms vào) ----
const appEl = document.querySelector('.app');
const screens = { font: [...document.querySelectorAll('.app > .appbar, .app > .filters, .app > .content')], icons: [$('screen-icons')] };
let curScreen = 'font', switching = false;
document.querySelectorAll('.rail-dest').forEach((b) => {
  b.onclick = () => {
    const to = b.dataset.screen;
    if (to === curScreen || switching) return;
    switching = true;
    const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
    screens[curScreen].forEach((e) => e.classList.add('fade-out'));
    setTimeout(() => {
      screens[curScreen].forEach((e) => { e.classList.remove('fade-out'); if (e.id === 'screen-icons') e.hidden = true; });
      curScreen = to;
      appEl.dataset.screen = to;
      document.querySelectorAll('.rail-dest').forEach((x) => (x.dataset.screen === to ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current')));
      screens[to].forEach((e) => { if (e.id === 'screen-icons') e.hidden = false; e.classList.add('fade-in'); setTimeout(() => e.classList.remove('fade-in'), 260); });
      if (to === 'icons') showIcons({ toast, esc });
      switching = false;
    }, reduced ? 0 : 90);
  };
});
