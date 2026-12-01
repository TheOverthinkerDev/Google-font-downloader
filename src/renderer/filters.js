// Panel Bộ lọc kiểu fonts.google.com: các mục thu gọn được, tag vẽ bằng font đại diện, thanh bộ lọc đang bật.
// app.js truyền ctx = { S, applyFilters, unique, SCRIPT_VN, VN, PROPS, esc, chips, selectGroup, switchRow, resetAll }.
const GROUP_VN = { Feeling: 'Cảm giác', Appearance: 'Diện mạo', Calligraphy: 'Thư pháp', Serif: 'Serif', 'Sans Serif': 'Sans Serif', Technology: 'Công nghệ', Seasonal: 'Theo mùa' };
const TAG_VN = { All: 'Tất cả', Variable: 'Variable', Color: 'Color' };
// Ngôn ngữ → bảng chữ (subset) Google cần có; xấp xỉ vì catalog không có danh sách ngôn ngữ theo font
const LANGS = [['vi', 'Tiếng Việt', 'vietnamese'], ['en', 'Tiếng Anh', 'latin'], ['fr', 'Tiếng Pháp', 'latin'], ['de', 'Tiếng Đức', 'latin'], ['es', 'Tiếng Tây Ban Nha', 'latin'], ['it', 'Tiếng Ý', 'latin'], ['pt', 'Tiếng Bồ Đào Nha', 'latin'],
  ['pl', 'Tiếng Ba Lan', 'latin-ext'], ['cs', 'Tiếng Séc', 'latin-ext'], ['tr', 'Tiếng Thổ Nhĩ Kỳ', 'latin-ext'], ['hu', 'Tiếng Hungary', 'latin-ext'], ['ro', 'Tiếng Romania', 'latin-ext'],
  ['ru', 'Tiếng Nga', 'cyrillic'], ['uk', 'Tiếng Ukraina', 'cyrillic'], ['bg', 'Tiếng Bulgaria', 'cyrillic'], ['el', 'Tiếng Hy Lạp', 'greek'], ['ar', 'Tiếng Ả Rập', 'arabic'], ['he', 'Tiếng Do Thái', 'hebrew'],
  ['th', 'Tiếng Thái', 'thai'], ['hi', 'Tiếng Hindi', 'devanagari'], ['ja', 'Tiếng Nhật', 'japanese'], ['ko', 'Tiếng Hàn', 'korean'], ['zh-s', 'Tiếng Trung giản thể', 'chinese-simplified'], ['zh-t', 'Tiếng Trung phồn thể', 'chinese-traditional']];

let ctx, root, openSet = new Set(['lang', 'Feeling']), loadedFont = new Set();
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const groups = () => (ctx.S.tags || []);

// font đại diện của tag, nạp lười khi mục mở (CSS2 &text= chỉ gồm các nhãn của nhóm)
function loadGroupFonts(g) {
  if (loadedFont.has(g.id)) return;
  loadedFont.add(g.id);
  const fams = [...new Set(g.tags.map((t) => t.sampleFamily).filter((f) => f && f !== 'Google Sans Text'))];
  if (!fams.length) return;
  const text = [...new Set(g.tags.map((t) => TAG_VN[t.label] || t.label).join(''))].join('');
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = `https://fonts.googleapis.com/css2?${fams.map((f) => 'family=' + encodeURIComponent(f).replace(/%20/g, '+')).join('&')}&text=${encodeURIComponent(text)}&display=swap`;
  document.head.append(l);
}

function section(id, icon, title, build) {
  const s = el('section', 'fsec' + (openSet.has(id) ? ' open' : ''));
  s.dataset.id = id;
  const bid = `fsec-${id.replace(/\W+/g, '_')}`;
  const h = el('button', 'fsec-h', `<md-icon>${icon}</md-icon><span class="fsec-t">${ctx.esc(title)}</span><span class="fsec-n" hidden></span><md-icon class="chev">expand_more</md-icon>`);
  h.type = 'button';
  h.setAttribute('aria-expanded', openSet.has(id));
  h.setAttribute('aria-controls', bid);
  const b = el('div', 'fsec-b');
  b.id = bid;
  b.setAttribute('role', 'region');
  b.setAttribute('aria-label', title);
  b.inert = !openSet.has(id);
  const inner = el('div', 'fsec-in');
  build(inner);
  b.append(inner);
  h.onclick = () => {
    const o = !s.classList.contains('open');
    s.classList.toggle('open', o);
    h.setAttribute('aria-expanded', o);
    b.inert = !o;
    o ? openSet.add(id) : openSet.delete(id);
    const g = groups().find((x) => x.id === id);
    if (o && g) loadGroupFonts(g);
  };
  s.append(h, b);
  const g = groups().find((x) => x.id === id);
  if (g && openSet.has(id)) loadGroupFonts(g);
  return s;
}

function tagGroup(g, box) {
  const set = ctx.S.tagSel[g.id] || (ctx.S.tagSel[g.id] = new Set());
  const grid = el('div', 'tag-grid');
  for (const t of g.tags) {
    const b = el('button', 'tgl tag-b');
    b.type = 'button';
    b.textContent = TAG_VN[t.label] || t.label;
    b.title = `${t.label} — ${Object.keys(t.families || {}).length} font`;
    if (t.sampleFamily && t.sampleFamily !== 'Google Sans Text') b.style.fontFamily = `'${t.sampleFamily}',sans-serif`;
    if (t.fontSize) b.style.fontSize = t.fontSize;
    b.setAttribute('aria-pressed', set.has(t.id));
    b.onclick = () => { set.has(t.id) ? set.delete(t.id) : set.add(t.id); b.setAttribute('aria-pressed', set.has(t.id)); ctx.applyFilters(); };
    grid.append(b);
  }
  box.append(grid);
}

export function buildFilters() {
  const S = ctx.S;
  root.replaceChildren();
  const head = el('div', 'fhead', '<span>Bộ lọc</span><md-text-button>Đặt lại</md-text-button>');
  head.querySelector('md-text-button').onclick = ctx.resetAll;
  root.append(head);
  // Ngôn ngữ: 2 dropdown filled-tonal
  root.append(section('lang', 'translate', 'Ngôn ngữ', (box) => {
    const scripts = ctx.unique((f) => f.subsets).filter((s) => s !== 'menu').sort((a, b) => (ctx.SCRIPT_VN[a] ? 0 : 1) - (ctx.SCRIPT_VN[b] ? 0 : 1) || a.localeCompare(b));
    box.append(ctx.selectGroup('Hệ chữ', [['', 'Tất cả'], ...scripts.map((s) => [s, ctx.SCRIPT_VN[s] || s])], S.script, (v) => { S.script = v; S.lang = ''; ctx.applyFilters(); buildLangSelect(); }, 'filled'));
    const g = el('div');
    g.className = 'lang-slot';
    box.append(g);
    root._langSlot = g;
    buildLangSelect();
  }));
  root.append(section('cat', 'category', 'Danh mục', (box) => box.append(ctx.chips('', ctx.unique((f) => f.category), S.cat, (o) => ctx.VN[o] || o))));
  for (const g of groups()) root.append(section(g.id, (g.icon || 'label').toLowerCase(), GROUP_VN[g.label] || g.label, (box) => tagGroup(g, box)));
  root.append(section('props', 'tune', 'Thuộc tính & trạng thái', (box) => {
    box.append(ctx.chips('Thuộc tính font', Object.keys(ctx.PROPS), S.prop, (o) => ctx.PROPS[o][0]));
    box.append(ctx.selectGroup('Số kiểu tối thiểu', [[0, 'Bất kỳ'], [2, '2+'], [4, '4+'], [8, '8+'], [12, '12+'], [18, '18+']], S.minStyles, (v) => { S.minStyles = +v; ctx.applyFilters(); }, 'filled'));
    box.append(ctx.selectGroup('Trạng thái cài đặt', [['', 'Tất cả'], ['yes', 'Đã cài'], ['no', 'Chưa cài']], S.installed, (v) => { S.installed = v; ctx.applyFilters(); }, 'filled'));
    box.append(ctx.switchRow('Hiện font Noto', 'noto'), ctx.switchRow('Chỉ font đã chọn', 'onlySel'));
  }));
  renderActive();
}
function buildLangSelect() {
  const slot = root._langSlot;
  if (!slot) return;
  slot.replaceChildren(ctx.selectGroup('Ngôn ngữ', [['', 'Tất cả'], ...LANGS.map(([k, l]) => [k, l])], ctx.S.lang, (v) => {
    const L = LANGS.find((x) => x[0] === v);
    ctx.S.lang = v;
    ctx.S.script = L ? L[2] : '';
    ctx.applyFilters();
  }, 'filled'));
}

// ---- thanh hiển thị bộ lọc đang bật + badge số lượng trên header mục ----
export function activeList() {
  const S = ctx.S, out = [];
  if (S.script) out.push([`Hệ chữ: ${ctx.SCRIPT_VN[S.script] || S.script}`, () => { S.script = ''; S.lang = ''; }]);
  S.cat.forEach((c) => out.push([`Danh mục: ${ctx.VN[c] || c}`, () => S.cat.delete(c)]));
  for (const g of groups()) (S.tagSel[g.id] || []).forEach((tid) => { const t = g.tags.find((x) => x.id === tid); if (t) out.push([`${GROUP_VN[g.label] || g.label}: ${TAG_VN[t.label] || t.label}`, () => S.tagSel[g.id].delete(tid)]); });
  S.prop.forEach((p) => out.push([ctx.PROPS[p][0], () => S.prop.delete(p)]));
  if (S.minStyles) out.push([`≥ ${S.minStyles} kiểu`, () => { S.minStyles = 0; }]);
  if (S.installed) out.push([S.installed === 'yes' ? 'Đã cài' : 'Chưa cài', () => { S.installed = ''; }]);
  if (S.noto) out.push(['Hiện Noto', () => { S.noto = false; }]);
  if (S.onlySel) out.push(['Chỉ font đã chọn', () => { S.onlySel = false; }]);
  return out;
}
export function renderActive() {
  const bar = document.getElementById('activebar');
  if (!bar) return;
  const list = activeList();
  bar.hidden = list.length === 0;
  bar.replaceChildren();
  list.forEach(([label, rm]) => {
    const c = el('button', 'achip', `<span>${ctx.esc(label)}</span><md-icon>close</md-icon>`);
    c.type = 'button';
    c.setAttribute('aria-label', `Bỏ lọc ${label}`);
    c.onclick = () => { rm(); buildFilters(); ctx.applyFilters(); };
    bar.append(c);
  });
  if (list.length) {
    const all = document.createElement('md-text-button');
    all.textContent = 'Xoá tất cả';
    all.onclick = ctx.resetAll;
    bar.append(all);
  }
  // badge số lượng đang chọn trong mỗi mục
  const S = ctx.S, n = { cat: S.cat.size, props: S.prop.size + (S.minStyles ? 1 : 0) + (S.installed ? 1 : 0) + (S.noto ? 1 : 0) + (S.onlySel ? 1 : 0), lang: S.script ? 1 : 0 };
  for (const g of groups()) n[g.id] = (S.tagSel[g.id] || new Set()).size;
  root && root.querySelectorAll('.fsec').forEach((s) => {
    const b = s.querySelector('.fsec-n'), v = n[s.dataset.id] || 0;
    b.hidden = !v; b.textContent = v;
  });
}

export function initFilters(c) {
  ctx = c;
  root = document.getElementById('filters');
}
