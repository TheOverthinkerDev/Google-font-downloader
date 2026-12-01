// Thanh trên cùng màn Font: sort trong search bar, nút "đã chọn" + side sheet, nút Bộ lọc, chọn kiểu hiển thị,
// và menu chọn kiểu tải (static / variable / cả hai). app.js truyền ctx = { S, SORTS, applyFilters, byName, installNames, esc, toast }.
import '@material/web/menu/menu.js';
import '@material/web/menu/menu-item.js';
import '@material/web/iconbutton/filled-icon-button.js';

const LS = {
  get(k, d) { try { return localStorage.getItem('fontdock.' + k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('fontdock.' + k, v); } catch { /* bỏ qua: private mode */ } },
};
const VARIANTS = [
  ['static', 'Cài bản tĩnh (static)', 'Tương thích mọi phần mềm (Word, Photoshop…)'],
  ['variable', 'Cài bản biến thiên (variable)', 'Gọn hơn, chỉnh được trục ở app có hỗ trợ'],
  ['all', 'Cài cả hai', 'Cài đủ cả hai bộ file'],
];
const VIEWS = { list: 'Dòng', grid: 'Lưới', spec: 'Mẫu' };

let ctx, sheet, variantMenu, vmNames = null;
const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
export const variantOf = () => ctx.S.variant;
export const hasVariable = (names) => names.some((n) => { const f = ctx.byName(n); return f && (f.axes || []).length > 0; });

// ---- menu chọn kiểu tải (dùng chung: thanh dưới, sheet "Đã chọn", trang chi tiết) ----
function buildVariantMenu() {
  variantMenu = document.createElement('md-menu');
  variantMenu.setAttribute('positioning', 'popover');
  variantMenu.setAttribute('aria-label', 'Chọn kiểu tải');
  variantMenu.innerHTML = VARIANTS.map(([v, h, s]) => `<md-menu-item data-v="${v}"><md-icon slot="start" class="vm-check">check</md-icon><div slot="headline">${h}</div><div slot="supporting-text">${s}</div></md-menu-item>`).join('');
  variantMenu.querySelectorAll('md-menu-item').forEach((it) => {
    it.addEventListener('click', () => {
      ctx.S.variant = it.dataset.v;
      LS.set('variant', ctx.S.variant);
      const names = vmNames && vmNames();
      if (names && names.length) ctx.installNames(names, ctx.S.variant);
    });
  });
  document.body.append(variantMenu);
}
export function openVariantMenu(anchor, namesFn) {
  vmNames = namesFn;
  variantMenu.anchorElement = anchor;
  variantMenu.querySelectorAll('md-menu-item').forEach((it) => { it.querySelector('.vm-check').style.visibility = it.dataset.v === ctx.S.variant ? 'visible' : 'hidden'; });
  variantMenu.open = true;
  anchor.classList.add('open');
  variantMenu.addEventListener('closed', () => anchor.classList.remove('open'), { once: true });
}
// nút caret của split button; chỉ hiện khi có font variable trong danh sách
export function caretButton(namesFn) {
  const b = document.createElement('md-filled-icon-button');
  b.className = 'split-caret';
  b.setAttribute('aria-label', 'Chọn kiểu tải');
  b.setAttribute('aria-haspopup', 'menu');
  b.title = 'Chọn kiểu tải: static / variable / cả hai';
  b.innerHTML = '<md-icon>arrow_drop_down</md-icon>';
  b.onclick = () => openVariantMenu(b, namesFn);
  return b;
}

// ---- side sheet "Đã chọn" ----
const others = () => [...sheet.parentElement.children].filter((e) => e !== sheet);
function renderSheet() {
  const names = [...ctx.S.sel];
  sheet.querySelector('.sh-title').textContent = `Đã chọn (${names.length})`;
  const list = sheet.querySelector('.sh-list');
  list.innerHTML = names.length ? names.map((n) => `<li><span class="sh-name" style="font-family:'${ctx.esc(n)}',sans-serif">${ctx.esc(n)}</span><md-icon-button data-n="${ctx.esc(n)}" aria-label="Bỏ chọn ${ctx.esc(n)}"><md-icon>close</md-icon></md-icon-button></li>`).join('') : '<li class="sh-empty">Chưa chọn font nào. Tick vào ô vuông trên thẻ font để thêm.</li>';
  sheet.querySelector('.sh-install').disabled = !names.length || ctx.S.busy.size > 0;
  sheet.querySelector('.sh-clear').disabled = !names.length;
  const rm = names.filter((n) => ctx.isUserInstalled(ctx.byName(n))).length;
  sheet.querySelector('.sh-rm').hidden = rm === 0;
  sheet.querySelector('.sh-rm').textContent = `Gỡ ${rm} font`;
  sheet.querySelector('.split-caret').hidden = !hasVariable(names);
  sheet.querySelector('.sh-note').hidden = !hasVariable(names);
}
let scrim;
function openSheet() {
  if (!sheet.hidden) return;
  if (!scrim) { scrim = document.createElement('div'); scrim.className = 'm3-scrim'; scrim.onclick = () => closeSheet(); document.body.append(scrim); }
  scrim.classList.add('show');
  sheet.hidden = false;
  others().forEach((e) => { e.inert = true; });
  renderSheet();
  void sheet.offsetWidth;
  sheet.classList.add('open');
  Promise.resolve($('bagBtn').updateComplete).then(() => sheet.querySelector('.sh-close').focus({ preventScroll: true }));
}
function closeSheet() {
  if (sheet.hidden || !sheet.classList.contains('open')) return;
  sheet.classList.remove('open');
  if (scrim) scrim.classList.remove('show');
  others().forEach((e) => { e.inert = false; });
  $('bagBtn').focus({ preventScroll: true });
  setTimeout(() => { if (!sheet.classList.contains('open')) sheet.hidden = true; }, 400);
}
export function updateBag() {
  const n = ctx.S.sel.size, b = $('bagBadge');
  b.hidden = n === 0;
  b.textContent = n > 99 ? '99+' : n;
  $('bagBtn').setAttribute('aria-label', n ? `Xem các font đã chọn (${n})` : 'Xem các font đã chọn');
  if (sheet && !sheet.hidden) renderSheet();
}

// ---- kiểu hiển thị + panel lọc ----
function applyView(mode) {
  ctx.S.viewMode = mode;
  LS.set('view', mode);
  const g = $('grid');
  g.className = 'grid v-' + mode;
  const ICON = { list: 'view_list', grid: 'grid_view', spec: 'image' };
  document.querySelectorAll('.view-b').forEach((b) => { // segmented M3: segment đang chọn đổi icon thành dấu check
    const on = b.dataset.v === mode;
    b.setAttribute('aria-pressed', on);
    b.querySelector('md-icon').textContent = on ? 'check' : ICON[b.dataset.v];
  });
}

export function initTopbar(c) {
  ctx = c;
  const S = ctx.S;
  S.variant = ['static', 'variable', 'all'].includes(LS.get('variant', 'static')) ? LS.get('variant', 'static') : 'static';
  buildVariantMenu();

  // sort nằm trong search bar
  const menu = $('sortMenu');
  menu.innerHTML = Object.entries(ctx.SORTS).map(([k, [l]]) => `<md-menu-item data-k="${k}"><div slot="headline">${l}</div></md-menu-item>`).join('');
  const paintSort = () => { $('sortVal').textContent = ctx.SORTS[S.sort][0]; menu.querySelectorAll('md-menu-item').forEach((it) => { it.selected = it.dataset.k === S.sort; }); };
  menu.querySelectorAll('md-menu-item').forEach((it) => it.addEventListener('click', () => { S.sort = it.dataset.k; paintSort(); ctx.applyFilters(); }));
  $('sortBtn').onclick = () => { menu.open = !menu.open; };
  paintSort();

  // nút đã chọn + sheet
  sheet = el('aside', 'sheet');
  sheet.id = 'bagSheet';
  sheet.hidden = true;
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-label', 'Font đã chọn');
  sheet.innerHTML = `
    <header class="sh-head"><h2 class="sh-title">Đã chọn</h2><md-icon-button class="sh-close" aria-label="Đóng"><md-icon>close</md-icon></md-icon-button></header>
    <ul class="sh-list"></ul>
    <footer class="sh-foot"><p class="sh-note" hidden>Static tương thích mọi phần mềm (Word, Photoshop…); variable gọn hơn và chỉnh được trục ở app có hỗ trợ.</p>
      <div class="sh-actions"><md-text-button class="sh-clear">Bỏ chọn tất cả</md-text-button><md-text-button class="sh-rm rm-text" hidden>Gỡ font</md-text-button><span class="split"><md-filled-button class="sh-install"><md-icon slot="icon">download</md-icon>Cài các font đã chọn</md-filled-button></span></div></footer>`;
  document.querySelector('.app').append(sheet);
  const caret = caretButton(() => [...S.sel]);
  sheet.querySelector('.split').append(caret);
  sheet.querySelector('.sh-close').onclick = closeSheet;
  sheet.querySelector('.sh-clear').onclick = () => { $('clearSel').click(); renderSheet(); };
  sheet.querySelector('.sh-rm').onclick = () => ctx.uninstallNames([...S.sel]);
  sheet.querySelector('.sh-install').onclick = () => ctx.installNames([...S.sel], S.variant);
  sheet.querySelector('.sh-list').addEventListener('click', (e) => {
    const b = e.target.closest('md-icon-button[data-n]');
    if (!b) return;
    S.sel.delete(b.dataset.n);
    ctx.repaint(); ctx.refreshBar();
  });
  $('bagBtn').onclick = openSheet;
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheet.hidden && sheet.classList.contains('open')) closeSheet(); });

  // nút Bộ lọc: ẩn/hiện panel
  const fb = $('filterBtn');
  const setFilters = (open) => {
    document.querySelector('.app').dataset.filters = open ? 'open' : 'closed';
    fb.setAttribute('aria-pressed', open);
    fb.querySelector('md-icon').textContent = open ? 'close' : 'tune';
    $('filters').inert = !open;
    LS.set('filters', open ? '1' : '0');
  };
  fb.onclick = () => setFilters(fb.getAttribute('aria-pressed') !== 'true');
  setFilters(LS.get('filters', '1') !== '0');

  // kiểu hiển thị
  document.querySelectorAll('.view-b').forEach((b) => { b.onclick = () => applyView(b.dataset.v); });
  const saved = LS.get('view', 'grid');
  applyView(VIEWS[saved] ? saved : 'grid');

  // caret trên thanh hành động dưới
  const barCaret = caretButton(() => [...S.sel]);
  barCaret.id = 'barCaret';
  $('installBtn').after(barCaret);
  updateBag();
}
export function refreshCarets() {
  const c = $('barCaret');
  if (c) c.hidden = !hasVariable([...ctx.S.sel]) || ctx.S.busy.size > 0;
}
