// Màn "Icon" (Material Symbols): cột Customize · lưới ảo hoá · panel chi tiết.
// app.js truyền ctx = { toast, esc }.
const STYLES = { outlined: 'Outlined', rounded: 'Rounded', sharp: 'Sharp' };
const GRADES = [-25, 0, 200], OPSZ = [20, 24, 40, 48], SIZES = [18, 24, 36, 48];
const CELL = 128, ROWH = 128;
const DEFAULTS = { style: 'outlined', fill: 0, wght: 400, grad: 0, opsz: 24 };

let ctx, root, ui = {}, ready = false, loading = false, data = [], list = [], cats = [];
const st = { ...DEFAULTS, q: '', cats: new Set(), sel: null, size: 24, color: '', fi: 0 }; // color '' = tự động theo giao diện; fi = ô giữ Tab
let cols = 4, rows = 0, lastKey = '', returnFocus = null;
const $ = (s) => root.querySelector(s);
const pretty = (n) => n.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
const family = () => `Material Symbols ${STYLES[st.style]}`;
const fvs = () => `'FILL' ${st.fill},'wght' ${st.wght},'GRAD' ${st.grad},'opsz' ${st.opsz}`;
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

// ---- font Material Symbols qua CSS2 (dải trục đầy đủ), mỗi kiểu một link ----
function loadStyleFont() {
  const id = `ms-${st.style}`;
  if (st.style !== 'outlined' && !document.getElementById(id)) { // Outlined đã đóng gói trong fonts/fonts.css
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.id = id;
    l.href = `https://fonts.googleapis.com/css2?family=Material+Symbols+${STYLES[st.style]}:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-25..200&display=block`;
    document.head.append(l);
  }
  ui.scroll.classList.remove('ready');
  const mark = () => ui.scroll.classList.add('ready');
  Promise.race([document.fonts.load(`24px "${family()}"`, 'home'), new Promise((r) => setTimeout(r, 6000))]).then(mark, mark);
  ui.scroll.style.setProperty('--ms-family', `'${family()}'`);
}
function applyVars() {
  ui.scroll.style.setProperty('--fvs', fvs());
  ui.prev.style.fontVariationSettings = fvs();
}

// ---- lọc + ảo hoá lưới ----
function applyFilter() {
  const q = st.q.trim().toLowerCase().replace(/\s+/g, '_');
  const fam = family();
  list = data.filter((i) => {
    if ((i.unsupported_families || []).includes(fam)) return false;
    if (st.cats.size && !(i.categories || []).some((c) => st.cats.has(c))) return false;
    if (q && !i.name.includes(q) && !(i.tags || []).some((t) => t.toLowerCase().replace(/\s+/g, '_').includes(q))) return false;
    return true;
  });
  ui.count.textContent = `${list.length.toLocaleString('vi')} icon`;
  ui.empty.hidden = list.length > 0;
  ui.scroll.scrollTop = 0;
  st.fi = 0;
  lastKey = '';
  layout();
}
function layout() {
  const w = ui.scroll.clientWidth;
  if (!w) return;
  cols = Math.max(2, Math.floor(w / CELL));
  rows = Math.ceil(list.length / cols);
  ui.sizer.style.height = rows * ROWH + 'px';
  lastKey = '';
  render();
}
function render() {
  const top = ui.scroll.scrollTop, h = ui.scroll.clientHeight || 600;
  const r0 = Math.max(0, Math.floor(top / ROWH) - 2), r1 = Math.min(rows, Math.ceil((top + h) / ROWH) + 2);
  const key = `${r0}:${r1}:${cols}:${st.sel}:${st.fi}`;
  ui.fab.classList.toggle('show', top > 600);
  if (key === lastKey) return;
  lastKey = key;
  ui.cells.style.transform = `translateY(${r0 * ROWH}px)`;
  ui.cells.style.gridTemplateColumns = `repeat(${cols},1fr)`;
  ui.cells.innerHTML = list.slice(r0 * cols, r1 * cols).map((i, k) =>
    `<button type="button" class="ic-cell" data-name="${i.name}" data-i="${r0 * cols + k}" tabindex="${r0 * cols + k === st.fi ? 0 : -1}" aria-label="${ctx.esc(pretty(i.name))}" aria-pressed="${i.name === st.sel}"><span class="ms" aria-hidden="true">${i.name}</span><span class="ic-name">${ctx.esc(pretty(i.name))}</span></button>`).join('');
  if (returnFocus) { const b = ui.cells.querySelector(`[data-name="${returnFocus}"]`); if (b) { b.focus({ preventScroll: true }); returnFocus = null; } }
}

// di chuyển focus trong lưới ảo hoá: cuộn tới hàng cần thiết, vẽ lại, rồi focus đúng ô
function focusCell(i) {
  if (!list.length) return;
  st.fi = Math.max(0, Math.min(list.length - 1, i));
  const row = Math.floor(st.fi / cols), top = row * ROWH, h = ui.scroll.clientHeight;
  if (top < ui.scroll.scrollTop) ui.scroll.scrollTop = top;
  else if (top + ROWH > ui.scroll.scrollTop + h) ui.scroll.scrollTop = top + ROWH - h;
  lastKey = ''; render();
  const b = ui.cells.querySelector(`[data-i="${st.fi}"]`);
  if (b) b.focus({ preventScroll: true });
}
function gridKeys(e) {
  if (!e.target.closest('.ic-cell')) return;
  const page = Math.max(1, Math.floor(ui.scroll.clientHeight / ROWH)) * cols;
  const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols, PageDown: page, PageUp: -page }[e.key];
  if (step) focusCell(st.fi + step);
  else if (e.key === 'Home') focusCell(e.ctrlKey ? 0 : st.fi - (st.fi % cols));
  else if (e.key === 'End') focusCell(e.ctrlKey ? list.length - 1 : st.fi - (st.fi % cols) + cols - 1);
  else return;
  e.preventDefault();
}

// ---- customize ----
function buildCustom() {
  const c = $('.ic-custom-body');
  c.innerHTML = `
    <div class="cu"><h3>Kiểu</h3><div class="seg" role="group" aria-label="Kiểu icon">${Object.entries(STYLES).map(([k, v]) => `<button type="button" class="seg-b" data-k="${k}" aria-pressed="${k === st.style}">${v}</button>`).join('')}</div></div>
    <div class="cu cu-row"><h3>Tô đầy (Fill)</h3><md-switch class="cu-fill" aria-label="Tô đầy (Fill)"></md-switch></div>
    <div class="cu"><div class="cu-top"><h3>Độ đậm (Weight)</h3><span class="cu-val cu-wv">${st.wght}</span></div><md-slider class="cu-w" min="100" max="700" step="100" value="${st.wght}" labeled aria-label="Độ đậm (Weight)"></md-slider></div>
    <div class="cu"><div class="cu-top"><h3>Độ nhấn (Grade)</h3><span class="cu-val cu-gv">${st.grad}</span></div><md-slider class="cu-g" min="0" max="2" step="1" value="${GRADES.indexOf(st.grad)}" aria-label="Độ nhấn (Grade)"></md-slider><div class="cu-hint"><span>Thấp</span><span>0</span><span>Nhấn mạnh</span></div></div>
    <div class="cu"><div class="cu-top"><h3>Cỡ quang học (Optical size)</h3><span class="cu-val cu-ov">${st.opsz}px</span></div><md-slider class="cu-o" min="0" max="3" step="1" value="${OPSZ.indexOf(st.opsz)}" aria-label="Cỡ quang học (Optical size)"></md-slider><div class="cu-hint"><span>20</span><span>24</span><span>40</span><span>48</span></div></div>
    <div class="cu"><h3>Danh mục</h3><div class="btn-group cu-cats"></div></div>`;
  c.querySelectorAll('.seg-b').forEach((b) => { b.onclick = () => { st.style = b.dataset.k; c.querySelectorAll('.seg-b').forEach((x) => x.setAttribute('aria-pressed', x === b)); loadStyleFont(); applyFilter(); paintDetail(); }; });
  c.querySelector('.cu-fill').addEventListener('change', (e) => { st.fill = e.target.selected ? 1 : 0; applyVars(); });
  c.querySelector('.cu-w').addEventListener('input', (e) => { st.wght = +e.target.value; c.querySelector('.cu-wv').textContent = st.wght; applyVars(); });
  c.querySelector('.cu-g').addEventListener('input', (e) => { st.grad = GRADES[+e.target.value]; c.querySelector('.cu-gv').textContent = st.grad; applyVars(); });
  c.querySelector('.cu-o').addEventListener('input', (e) => { st.opsz = OPSZ[+e.target.value]; c.querySelector('.cu-ov').textContent = st.opsz + 'px'; applyVars(); });
  const box = c.querySelector('.cu-cats');
  for (const k of cats) {
    const b = el('button', 'tgl'); b.type = 'button'; b.textContent = k; b.setAttribute('aria-pressed', st.cats.has(k));
    b.onclick = () => { st.cats.has(k) ? st.cats.delete(k) : st.cats.add(k); b.setAttribute('aria-pressed', st.cats.has(k)); applyFilter(); };
    box.append(b);
  }
}
function resetAll() {
  Object.assign(st, DEFAULTS, { q: '' });
  st.cats.clear();
  ui.q.value = '';
  buildCustom();
  loadStyleFont(); applyVars(); applyFilter(); paintDetail();
}

// ---- panel chi tiết ----
// màu chữ thật của body (on-surface) đổi sang #rrggbb khi token không đọc được dạng hex
const rgbHex = (c) => '#' + (c.match(/\d+/g) || [0, 0, 0]).slice(0, 3).map((n) => (+n).toString(16).padStart(2, '0')).join('');
function hexOf(v) { return /^#[0-9a-f]{6}$/i.test(v) ? v : ''; }
// màu xuất/hiển thị: màu người dùng chọn, hoặc màu on-surface hiện tại của giao diện (tự động)
const curColor = () => st.color || rgbHex(getComputedStyle(ui.prev).color);
const lum = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, k) => s + v * [0.2126, 0.7152, 0.0722][k], 0);
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
function paintColor() {
  ui.prev.style.color = st.color || 'var(--md-sys-color-on-surface)';
  ui.small.style.color = ui.prev.style.color;
  const c = curColor();
  ui.colorIn.value = c;
  if (document.activeElement !== ui.hex) ui.hex.value = st.color;
  ui.hex.placeholder = '#RRGGBB';
  ui.auto.hidden = !st.color;
  const r = ratio(c, rgbHex(getComputedStyle(ui.prevBox).backgroundColor));
  ui.hex.error = false;
  ui.hex.supportingText = r < 3 ? `Tương phản thấp với nền xem trước (${r.toFixed(1)}:1)` : st.color ? '' : `Tự động theo giao diện (${c.toUpperCase()})`;
}
function paintDetail() {
  const open = !!st.sel;
  ui.detail.classList.toggle('closed', !open);
  ui.detail.inert = !open;
  if (!open) return;
  const i = data.find((x) => x.name === st.sel);
  ui.dname.textContent = pretty(st.sel);
  for (const n of [ui.prev, ui.small]) { n.textContent = st.sel; n.style.fontFamily = `'${family()}'`; n.style.fontVariationSettings = fvs(); }
  ui.small.style.fontSize = st.size + 'px';
  ui.sizeNote.textContent = `Cỡ xuất ${st.size}px`;
  ui.sizes.querySelectorAll('.seg-b').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.s === st.size));
  paintColor();
  const tags = (i && i.tags) || [];
  ui.tags.innerHTML = tags.slice(0, 12).map((t) => `<button type="button" class="tagchip" data-t="${ctx.esc(t)}" title="Tìm icon có từ khoá này">${ctx.esc(t)}</button>`).join('')
    + (tags.length > 12 ? `<span class="tagmore">và ${tags.length - 12} từ khoá khác</span>` : '');
  ui.code.textContent = `<span class="material-symbols-${st.style}">${st.sel}</span>`;
}
function select(name, from) {
  st.sel = name;
  const k = list.findIndex((x) => x.name === name);
  if (k >= 0) st.fi = k;
  lastKey = ''; render();
  paintDetail();
  if (from) returnFocus = name;
}
function closeDetail() {
  if (!st.sel) return;
  const name = st.sel;
  st.sel = null;
  returnFocus = name;
  lastKey = ''; render();
  paintDetail();
  if (returnFocus) { ui.scroll.focus({ preventScroll: true }); } // ô đã bị ảo hoá thì focus vùng cuộn
}

// ---- sao chép SVG / PNG ----
async function buildSvg() {
  const raw = await window.fontdock.iconSvg(st.sel, { style: st.style, fill: st.fill, wght: st.wght, grad: st.grad, opsz: st.opsz });
  const doc = new DOMParser().parseFromString(raw, 'image/svg+xml');
  const svg = doc.documentElement;
  if (svg.nodeName.toLowerCase() !== 'svg') throw new Error('SVG không hợp lệ');
  svg.setAttribute('width', st.size); svg.setAttribute('height', st.size);
  svg.setAttribute('fill', curColor());
  return new XMLSerializer().serializeToString(svg);
}
async function copy(kind) {
  const btns = root.querySelectorAll('.icd-foot > *');
  btns.forEach((b) => { b.disabled = true; });
  try {
    const svg = await buildSvg();
    if (kind === 'svg') await window.fontdock.copySvg(svg);
    else {
      const dpr = Math.max(1, window.devicePixelRatio || 1), px = Math.round(st.size * dpr);
      const sized = svg.replace(/width="[^"]*"/, `width="${px}"`).replace(/height="[^"]*"/, `height="${px}"`);
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Không vẽ được SVG')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sized); });
      const cv = document.createElement('canvas');
      cv.width = cv.height = px;
      cv.getContext('2d').drawImage(img, 0, 0, px, px); // nền trong suốt
      await window.fontdock.copyPng(cv.toDataURL('image/png'));
    }
    ctx.toast(`Đã sao chép ${kind.toUpperCase()}`);
  } catch (e) { ctx.toast(`Không sao chép được ${kind.toUpperCase()}: ${e.message || e}`); }
  btns.forEach((b) => { b.disabled = false; });
}

// ---- tải catalog ----
async function loadCatalog() {
  if (loading) return;
  loading = true;
  ui.err.hidden = true; ui.loading.hidden = false; ui.scroll.hidden = true;
  try {
    const cat = await window.fontdock.icons();
    data = (cat.icons || []).slice().sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    // Danh mục "mới" bắt đầu bằng chữ hoa; nhãn cũ viết thường (av, image…) bỏ khỏi bộ lọc
    cats = [...new Set(data.flatMap((i) => i.categories || []))].filter((c) => /^[A-Z]/.test(c)).sort();
    ready = true;
    ui.loading.hidden = true; ui.scroll.hidden = false;
    buildCustom(); loadStyleFont(); applyVars(); applyFilter();
  } catch (e) {
    ui.loading.hidden = true; ui.err.hidden = false;
    ui.errMsg.textContent = 'Không tải được danh sách icon: ' + (e.message || e);
  }
  loading = false;
}

export function showIcons(c) {
  ctx = c;
  if (!root) init();
  if (!ready) loadCatalog(); else layout();
}

function init() {
  root = document.getElementById('screen-icons');
  root.innerHTML = `
    <header class="ic-bar">
      <md-icon-button class="ic-toggle" aria-label="Ẩn/hiện Tuỳ chỉnh" aria-expanded="true"><md-icon>tune</md-icon></md-icon-button>
      <h1>Icon</h1>
      <div class="sbar"><md-icon>search</md-icon><input class="ic-q" type="search" placeholder="Tìm icon" aria-label="Tìm icon theo tên hoặc từ khoá" autocomplete="off"></div>
      <span class="ic-count count"></span>
    </header>
    <aside class="ic-custom" aria-label="Tuỳ chỉnh"><div class="ic-custom-in"><div class="fhead"><span>Tuỳ chỉnh</span><md-text-button class="ic-reset">Đặt lại tất cả</md-text-button></div><div class="ic-custom-body"></div></div></aside>
    <main class="ic-main">
      <div class="ic-loading" role="status"><m3-loading class="cookie" aria-hidden="true"></m3-loading><span>Đang tải danh sách icon…</span></div>
      <div class="ic-err" hidden><md-icon>cloud_off</md-icon><span class="ic-errmsg"></span><md-filled-tonal-button class="ic-retry">Thử lại</md-filled-tonal-button></div>
      <div class="ic-scroll" tabindex="-1" hidden><div class="ic-sizer"><div class="ic-cells"></div></div><p class="ic-empty empty" hidden>Không có icon nào khớp.</p></div>
      <button type="button" class="ic-fab" aria-label="Lên đầu danh sách"><md-icon>arrow_upward</md-icon></button>
    </main>
    <aside class="ic-detail closed" aria-label="Chi tiết icon" inert>
      <div class="icd-in">
        <div class="icd-head"><h2 class="icd-name"></h2><md-icon-button class="icd-close" aria-label="Đóng"><md-icon>close</md-icon></md-icon-button></div>
        <div class="icd-body">
          <div class="icd-prev"><span class="ms big" aria-hidden="true"></span><span class="icd-actual"><span class="ms small" aria-hidden="true"></span><span class="icd-sizenote"></span></span></div>
          <div class="icd-field"><span class="icd-lab" id="icd-size-lab">Cỡ</span><div class="seg icd-sizes" role="group" aria-labelledby="icd-size-lab">${SIZES.map((n) => `<button type="button" class="seg-b" data-s="${n}">${n}px</button>`).join('')}</div></div>
          <div class="icd-field"><span class="icd-lab">Màu</span><div class="icd-colorrow"><input type="color" class="icd-color" aria-label="Chọn màu"><md-outlined-text-field class="icd-hex" label="Mã màu"></md-outlined-text-field><md-text-button class="icd-auto" hidden>Tự động</md-text-button></div></div>
          <div class="icd-field"><span class="icd-lab">Từ khoá</span><div class="icd-tags"></div></div>
          <div class="icd-field"><span class="icd-lab">Mã HTML</span><div class="icd-coderow"><code class="icd-code"></code><md-icon-button class="icd-copycode" aria-label="Sao chép mã HTML" title="Sao chép mã HTML"><md-icon>content_copy</md-icon></md-icon-button></div></div>
        </div>
        <div class="icd-foot"><md-filled-button class="icd-svg"><md-icon slot="icon">code</md-icon>Sao chép SVG</md-filled-button><md-filled-tonal-button class="icd-png"><md-icon slot="icon">image</md-icon>Sao chép PNG</md-filled-tonal-button></div>
      </div>
    </aside>`;
  ui = { scroll: $('.ic-scroll'), sizer: $('.ic-sizer'), cells: $('.ic-cells'), fab: $('.ic-fab'), empty: $('.ic-empty'), count: $('.ic-count'), q: $('.ic-q'),
    loading: $('.ic-loading'), err: $('.ic-err'), errMsg: $('.ic-errmsg'), detail: $('.ic-detail'), dname: $('.icd-name'), prev: $('.icd-prev .ms'),
    small: $('.icd-actual .ms'), sizeNote: $('.icd-sizenote'), sizes: $('.icd-sizes'), prevBox: $('.icd-prev'), auto: $('.icd-auto'),
    hex: $('.icd-hex'), colorIn: $('.icd-color'), tags: $('.icd-tags'), code: $('.icd-code') };
  $('.ic-retry').onclick = loadCatalog;
  $('.ic-reset').onclick = resetAll;
  $('.ic-toggle').onclick = (e) => {
    const closed = root.classList.toggle('custom-closed');
    e.currentTarget.setAttribute('aria-expanded', !closed);
    $('.ic-custom').inert = closed;
    setTimeout(layout, 450);
  };
  ui.q.addEventListener('input', (e) => { st.q = e.target.value; applyFilter(); });
  ui.scroll.addEventListener('scroll', render, { passive: true });
  new ResizeObserver(() => { if (ready && !root.hidden) layout(); }).observe(ui.scroll);
  ui.fab.onclick = () => ui.scroll.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
  ui.cells.addEventListener('click', (e) => { const b = e.target.closest('.ic-cell'); if (b) select(b.dataset.name, true); });
  $('.icd-close').onclick = closeDetail;
  ui.cells.addEventListener('keydown', gridKeys);
  ui.sizes.addEventListener('click', (e) => { const b = e.target.closest('.seg-b'); if (b) { st.size = +b.dataset.s; paintDetail(); } });
  ui.colorIn.addEventListener('input', () => { st.color = ui.colorIn.value.toLowerCase(); paintColor(); });
  ui.hex.addEventListener('input', () => {
    let v = ui.hex.value.trim();
    if (!v) { st.color = ''; paintColor(); return; }
    if (v[0] !== '#') v = '#' + v;
    if (hexOf(v)) { st.color = v.toLowerCase(); paintColor(); } else { ui.hex.error = true; ui.hex.errorText = 'Nhập mã dạng #RRGGBB'; }
  });
  ui.auto.onclick = () => { st.color = ''; ui.hex.value = ''; paintColor(); };
  ui.tags.addEventListener('click', (e) => { const b = e.target.closest('.tagchip'); if (b) { ui.q.value = st.q = b.dataset.t; applyFilter(); } });
  $('.icd-copycode').onclick = async () => {
    try { await navigator.clipboard.writeText(ui.code.textContent); ctx.toast('Đã sao chép mã HTML'); } catch (e) { ctx.toast('Không sao chép được mã HTML'); }
  };
  // đổi sáng/tối: màu "tự động" phải theo giao diện mới
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (st.sel) paintColor(); });
  $('.icd-svg').onclick = () => copy('svg');
  $('.icd-png').onclick = () => copy('png');
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !root.hidden && st.sel) closeDetail(); });
}
