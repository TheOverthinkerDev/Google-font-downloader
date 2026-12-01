import { applyInstallProgress } from './progress.js';
// Trang specimen của font (full-screen sheet), bố cục tham khảo trang specimen của Google Fonts:
// tab sticky (Mẫu chữ · Giới thiệu · Giấy phép · Glyph & ngôn ngữ) + nút cài, header, hero,
// type tester (trục variable), danh sách kiểu chữ, thang chữ mẫu, giới thiệu, giấy phép, glyph.
// app.js truyền ctx = { S, byName, isInstalled, installNames, esc, DEFAULT_TEXT, … }. <m3-loading> tự chạy khi hiển thị.
const WNAME = { 100: 'Thin', 200: 'ExtraLight', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold', 900: 'Black' };
const AXIS_VN = { wght: 'Độ đậm (Weight)', wdth: 'Độ rộng (Width)', slnt: 'Độ nghiêng (Slant)', opsz: 'Kích thước quang học (opsz)', GRAD: 'Grade' };
const AXIS_SHORT = { wght: 'Weight', wdth: 'Width', slnt: 'Slant', opsz: 'opsz' };
const BASIC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.,;:!?&@#%()[]{}+-=/*\'"';
const VI = 'ÀÁẢÃẠĂẰẮẲẴẶÂẦẤẨẪẬĐÈÉẺẼẸÊỀẾỂỄỆÌÍỈĨỊÒÓỎÕỌÔỒỐỔỖỘƠỜỚỞỠỢÙÚỦŨỤƯỪỨỬỮỰỲÝỶỸỴàáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ';
const HERO = 'Tất cả mọi người đều sinh ra có quyền bình đẳng.';
const SAMPLE = {
  h1: 'Mọi người sinh ra đều tự do', h2: 'Chữ viết là nơi con người gặp nhau',
  h3: 'Một dòng chữ đẹp bắt đầu từ những chi tiết nhỏ nhất', p: 'Hãy gõ vào đây để thử font. Kiểu chữ tốt làm cho nội dung dễ đọc, dễ nhớ và dễ chia sẻ; mỗi nét cong, mỗi khoảng trắng đều góp phần tạo nên giọng điệu của văn bản. Bạn có thể sửa trực tiếp đoạn này.',
};
const SIZES = [8, 10, 12, 14, 16, 18, 20, 24, 32, 40, 48, 64, 72, 96, 120];
const LICENSES = {
  ofl: ['SIL Open Font License 1.1', 'Bạn được dùng font miễn phí cho cả dự án cá nhân lẫn thương mại, chỉnh sửa và phân phối lại, miễn là giữ nguyên giấy phép và không bán riêng font.', 'https://openfontlicense.org'],
  apache: ['Apache License 2.0', 'Cho phép dùng, sửa đổi và phân phối miễn phí, kể cả thương mại; cần giữ thông báo bản quyền và giấy phép.', 'https://www.apache.org/licenses/LICENSE-2.0'],
  ufl: ['Ubuntu Font License 1.0', 'Cho phép dùng, nghiên cứu, sửa đổi và phân phối lại miễn phí, với điều kiện giữ nguyên giấy phép.', 'https://ubuntu.com/legal/font-licence'],
};
const SCRIPT_VN = { Latn: 'Latin', Cyrl: 'Kirin', Grek: 'Hy Lạp', Arab: 'Ả Rập', Hebr: 'Do Thái', Deva: 'Devanagari', Thai: 'Thái', Hans: 'Hán giản thể', Hant: 'Hán phồn thể', Jpan: 'Nhật', Kore: 'Hàn', Beng: 'Bengali', Taml: 'Tamil', Telu: 'Telugu', Knda: 'Kannada', Mlym: 'Malayalam', Gujr: 'Gujarati', Guru: 'Gurmukhi', Armn: 'Armenia', Geor: 'Gruzia', Ethi: 'Ethiopia', Khmr: 'Khmer', Laoo: 'Lào', Mymr: 'Myanmar', Sinh: 'Sinhala', Tibt: 'Tây Tạng' };
const ALLOWED = new Set(['P', 'A', 'EM', 'STRONG', 'BR']);
const VARIABLE_URL = 'https://fonts.google.com/knowledge/introducing_type/introducing_variable_fonts';

let ctx, root, cur, token = 0, links = [], ui = {}, closing = 0, opener = null, D = null, T = null;
const others = () => [...root.parentElement.children].filter((e) => e !== root);
const $ = (s) => root.querySelector(s);
const fam = (f) => encodeURIComponent(f).replace(/%20/g, '+');
const reduced = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const text = (v) => (v == null ? '' : typeof v === 'string' ? v : Array.isArray(v) ? v.map(text).join(', ') : v.name || v.label || v.title || v.id || '');
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

// HTML an toàn: chỉ p/a/em/strong/br, link http(s) mở ngoài
function sanitize(html, into) {
  const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
  const walk = (src, dst) => {
    for (const n of src.childNodes) {
      if (n.nodeType === 3) dst.append(document.createTextNode(n.textContent));
      else if (n.nodeType === 1) {
        if (ALLOWED.has(n.tagName)) {
          const e = document.createElement(n.tagName.toLowerCase());
          if (n.tagName === 'A') {
            const h = n.getAttribute('href') || '';
            if (/^https?:\/\//i.test(h)) { e.href = h; e.target = '_blank'; e.rel = 'noopener noreferrer'; }
          }
          walk(n, e); dst.append(e);
        } else walk(n, dst);
      }
    }
  };
  walk(doc.body, into);
  return into;
}

// ---- dữ liệu font ----
const styleList = (d) => Object.keys(d.fonts || {}).map((k) => ({ k, w: parseInt(k, 10), i: k.endsWith('i') })).sort((a, b) => a.w - b.w || a.i - b.i);
const styleName = (s) => `${WNAME[s.w] || s.w} ${s.w}${s.i ? ' Italic' : ''}`;
const hasItalic = (d) => styleList(d).some((s) => s.i);
function axesSorted(d) { // CSS2: tag thường (A–Z) trước, rồi tag HOA
  const ax = (d.axes || []).filter((a) => a.tag !== 'ital');
  const lo = (a) => a.tag === a.tag.toLowerCase();
  return [...ax.filter(lo).sort((a, b) => (a.tag < b.tag ? -1 : 1)), ...ax.filter((a) => !lo(a)).sort((a, b) => (a.tag < b.tag ? -1 : 1))];
}
const textParam = (chars) => `&text=${encodeURIComponent([...new Set(chars)].join(''))}&display=swap`;
function stylesUrl(d, chars) {
  const st = styleList(d), ital = st.some((s) => s.i);
  const ws = [...new Set(st.map((s) => s.w))];
  // CSS2 bắt buộc các tuple sắp tăng dần theo (ital, wght) — sai thứ tự thì API trả lỗi/không nạp đủ italic
  const tuples = st.map((s) => [+s.i, s.w]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const spec = ital ? `:ital,wght@${tuples.map((t) => t.join(',')).join(';')}` : ws.length ? `:wght@${ws.join(';')}` : '';
  return `https://fonts.googleapis.com/css2?family=${fam(d.family)}${spec}${textParam(chars)}`;
}
function axesUrl(d, chars) { // nạp full dải trục (và cả italic nếu font có)
  const ax = axesSorted(d);
  if (!ax.length) return '';
  const tags = ax.map((a) => a.tag), ranges = ax.map((a) => `${a.min}..${a.max}`).join(',');
  const spec = hasItalic(d) ? `:ital,${tags.join(',')}@0,${ranges};1,${ranges}` : `:${tags.join(',')}@${ranges}`;
  return `https://fonts.googleapis.com/css2?family=${fam(d.family)}${spec}${textParam(chars)}`;
}
const dropLinks = () => { links.forEach((l) => l.remove()); links = []; Object.keys(aliasUrl).forEach((k) => delete aliasUrl[k]); };
const allChars = () => BASIC + VI + HERO + Object.values(SAMPLE).join('') + (ui.inp ? ui.inp.value : '') + (cur || '') + ' 0123456789px at Regular';
// Font biến thiên cho type tester nạp dưới TÊN RIÊNG: nếu cùng tên family, các face tĩnh của dt-styles
// (weight cố định, stretch 100%) được trình duyệt chọn trước face variable → trục wdth/opsz/… không có tác dụng.
// Cũng vì vậy mọi font của trang chi tiết dùng tên riêng, để link &text= của lưới (cùng family) không đè glyph.
const AX = () => `FontDock Axes ${D.family}`;
const SP = () => `FontDock Specimen ${D.family}`;
const aliasUrl = {};
async function setAliasCss(id, url, alias) {
  if (!url || url === aliasUrl[id]) return;
  aliasUrl[id] = url;
  let css;
  try { css = await (await fetch(url)).text(); } catch { return; }
  if (url !== aliasUrl[id]) return; // đã có yêu cầu mới hơn
  css = css.replace(/font-family:\s*['"][^'"]+['"]/g, `font-family: '${alias}'`);
  let el = links.find((x) => x.id === id);
  if (!el) { el = document.createElement('style'); el.id = id; document.head.append(el); links.push(el); }
  el.textContent = css;
}
function loadFonts() { if (!D) return; setAliasCss('dt-styles', stylesUrl(D, allChars()), SP()); setAliasCss('dt-axes', axesUrl(D, allChars()), AX()); }
const FF = () => `'${SP()}','${D.family}',sans-serif`;

// ---- trạng thái cài (cùng logic với thẻ) ----
export function refreshDetail() {
  if (!root || root.hidden || !cur) return;
  const { S, isInstalled } = ctx;
  const p = S.prog.get(cur), f = ctx.byName(cur);
  const st = p && p.state !== 'done' ? p.state : isInstalled(f) ? 'ok' : '';
  const box = ui.status;
  if (box._st !== st) {
    const wasBusy = box._st === 'downloading' || box._st === 'installing';
    box._st = st;
    const busy = st === 'downloading' || st === 'installing';
    const old = wasBusy ? box.querySelector('wavy-progress') : null; // giữ thanh cũ: không reset animation, và để nó chạy tới 100% khi xong
    box.innerHTML = '';
    if (st === 'ok') {
      box.innerHTML = '<span class="badge ok"><md-icon style="font-size:16px">check</md-icon>Đã cài</span>';
      if (ctx.isUserInstalled(f)) {
        const rm = document.createElement('md-outlined-button');
        rm.className = 'dt-rm';
        rm.innerHTML = '<md-icon slot="icon">delete</md-icon>Gỡ font';
        rm.onclick = () => ctx.uninstallNames([cur]);
        box.append(rm);
      } else box.querySelector('.badge').title = 'Font hệ thống – cần gỡ trong Cài đặt Windows';
    }
    else if (busy) {
      box.innerHTML = `<span class="badge busy">${st === 'downloading' ? 'Đang tải' : 'Đang cài'}</span>`;
      box.append(old || Object.assign(document.createElement('wavy-progress'), { className: 'dt-prog' }));
      box.lastChild.setAttribute('aria-label', `Tiến độ cài ${cur}`);
    }
    else {
      if (st === 'error') box.insertAdjacentHTML('afterbegin', `<span class="badge err" title="${ctx.esc(p.error || '')}">Lỗi</span>`);
      const b = document.createElement('md-filled-button');
      b.className = 'dt-install';
      b.innerHTML = `<md-icon slot="icon">${st === 'error' ? 'refresh' : 'download'}</md-icon>${st === 'error' ? 'Thử lại' : 'Cài font'}`;
      b.onclick = () => ctx.installNames([cur]);
      box.append(b);
      if ((f.axes || []).length) box.append(ctx.caretButton(() => [cur])); // chọn static / variable / cả hai
    }
    if (old && !busy && st !== 'error') { box.prepend(old); old.finish(); }
  }
  applyInstallProgress(box.querySelector('wavy-progress'), p);
}

// ---- header + hero ----
function buildHeader() {
  const d = D;
  ui.name.textContent = d.family;
  ui.name.style.fontFamily = FF();
  const des = (d.designers || []).map(text).filter(Boolean);
  ui.by.textContent = des.length ? `Thiết kế bởi ${des.join(', ')}` : '';
  const tags = [];
  if (d.category) tags.push(['Danh mục', d.category]);
  (d.classifications || []).forEach((c) => tags.push(['Phân loại', c]));
  if (d.stroke) tags.push(['Nét chữ', d.stroke]);
  if ((d.axes || []).length) tags.push(['Công nghệ', 'Variable']);
  if ((d.colorCapabilities || []).length) tags.push(['Công nghệ', 'Màu']);
  ui.tags.innerHTML = tags.map(([k, v]) => `<span class="tag"><b>${ctx.esc(k)}</b> — ${ctx.esc(v)}</span>`).join('');
  ui.varLink.hidden = !(d.axes || []).length;
  ui.hero.textContent = HERO;
  ui.hero.style.fontFamily = FF();
}

// ---- type tester ----
function initTester() {
  const d = D, ax = axesSorted(d), ital = hasItalic(d);
  const ws = [...new Set(styleList(d).map((s) => s.w))];
  const def = { size: { h1: 57, h2: 36, h3: 24, p: 16 }, vals: {}, lh: 1.3, weight: ws.includes(400) ? 400 : ws[0] };
  ax.forEach((a) => { def.vals[a.tag] = a.defaultValue; });
  T = { def, ax, ws, size: { ...def.size }, vals: { ...def.vals }, italic: false, align: 'left', lh: def.lh, para: 'p', weight: def.weight };
  const box = ui.axbox;
  box.replaceChildren();
  ui.italicRow.hidden = !ital;
  if (ax.length) {
    for (const a of ax) {
      const row = el('label', 'ax');
      const step = a.max - a.min <= 2 ? 0.01 : 1;
      const nm = ctx.esc(AXIS_VN[a.tag] || a.tag);
      row.innerHTML = `<span class="ax-top"><span class="ax-name">${nm}</span><span class="ax-val">${a.defaultValue}</span></span><md-slider min="${a.min}" max="${a.max}" step="${step}" value="${a.defaultValue}" labeled aria-label="${nm}"></md-slider>`;
      row.querySelector('md-slider').addEventListener('input', (e) => { T.vals[a.tag] = +e.target.value; row.querySelector('.ax-val').textContent = e.target.value; paintTester(); });
      row._set = (v) => { row.querySelector('md-slider').value = v; row.querySelector('.ax-val').textContent = v; };
      row._tag = a.tag;
      box.append(row);
    }
  } else {
    const row = el('label', 'ax');
    row.innerHTML = `<span class="ax-top"><span class="ax-name">Độ đậm (Weight)</span></span><md-outlined-select aria-label="Độ đậm">${ws.map((w) => `<md-select-option value="${w}" ${w === T.weight ? 'selected' : ''}><div slot="headline">${WNAME[w] || ''} ${w}</div></md-select-option>`).join('')}</md-outlined-select>`;
    row.querySelector('md-outlined-select').addEventListener('change', (e) => { T.weight = +e.target.value; paintTester(); });
    row._tag = 'weight';
    row._set = (v) => { row.querySelector('md-outlined-select').value = String(v); };
    box.append(row);
  }
  ui.paraSel.value = 'p';
  ui.italicSw.selected = false;
  ui.lhSel.value = '1.3';
  for (const k of ['h1', 'h2', 'h3', 'p']) ui.editor.querySelector(k).textContent = SAMPLE[k];
  paintTester();
}
function paintTester() {
  const st = ui.editor.style;
  st.fontFamily = T.ax.length ? `'${AX()}',${FF()}` : FF(); // trục chỉ có trên face variable (tên riêng)
  for (const k of ['h1', 'h2', 'h3', 'p']) st.setProperty('--s-' + k, T.size[k] + 'px');
  st.textAlign = T.align; st.lineHeight = T.lh;
  st.fontStyle = T.italic ? 'italic' : 'normal';
  st.fontVariationSettings = T.ax.map((a) => `"${a.tag}" ${T.vals[a.tag]}`).join(',') || 'normal';
  st.fontWeight = T.ax.some((a) => a.tag === 'wght') ? '' : T.weight; // font variable: trục wght chạy qua variation settings
  ui.sizeVal.textContent = T.size[T.para] + 'px';
  ui.alignBtns.forEach((b) => { b.selected = b.dataset.a === T.align; });
  const parts = [`Cỡ: ${T.size[T.para]}`, `Italic: ${T.italic ? 1 : 0}`];
  T.ax.forEach((a) => parts.push(`${AXIS_SHORT[a.tag] || a.tag}: ${T.vals[a.tag]}`));
  if (!T.ax.length) parts.push(`Weight: ${T.weight}`);
  ui.statusStrip.textContent = parts.join(' · ');
}
function resetTester() {
  Object.assign(T, { size: { ...T.def.size }, vals: { ...T.def.vals }, italic: false, align: 'left', lh: T.def.lh, para: 'p', weight: T.def.weight });
  ui.axbox.querySelectorAll('.ax').forEach((r) => r._set(r._tag === 'weight' ? T.weight : T.vals[r._tag]));
  ui.paraSel.value = 'p'; ui.italicSw.selected = false; ui.lhSel.value = '1.3';
  paintTester();
}

// ---- kiểu chữ + thang chữ mẫu ----
function buildStyles() {
  const box = ui.styles;
  box.replaceChildren();
  for (const s of styleList(D)) {
    const r = el('div', 'st-row', `<span class="st-name">${styleName(s)}</span><span class="st-prev"></span>`);
    r.querySelector('.st-prev').style.cssText = `font-family:${FF()};font-weight:${s.w};font-style:${s.i ? 'italic' : 'normal'}`;
    box.append(r);
  }
  paintStyles();
}
function paintStyles() {
  const t = ui.inp.value || HERO, size = ui.sizeSel.value;
  ui.styles.querySelectorAll('.st-prev').forEach((e) => { e.textContent = t; e.style.fontSize = size + 'px'; });
}
function buildScale() {
  const all = styleList(D), st = all.filter((s) => !s.i), base = st.length ? st : all;
  const ws = [...new Set(base.map((s) => s.w))];
  const pick = ws.includes(400) ? 400 : ws[0];
  ui.scaleSel.innerHTML = ws.map((w) => `<md-select-option value="${w}"${w === pick ? ' selected' : ''}><div slot="headline">${WNAME[w] || ''} ${w}</div></md-select-option>`).join('');
  Promise.resolve(ui.scaleSel.updateComplete).then(() => { ui.scaleSel.value = String(pick); });
  ui.scaleItalic.hidden = !hasItalic(D);
  ui.scaleItalicCb.checked = false;
  paintScale();
}
function paintScale() {
  const w = +ui.scaleSel.value || (ui.scaleSel.querySelector('[selected]') ? +ui.scaleSel.querySelector('[selected]').value : 400), it = ui.scaleItalicCb.checked, name = `${WNAME[w] || ''} ${w}${it ? ' Italic' : ''}`;
  const css = `font-family:${FF()};font-weight:${w};font-style:${it ? 'italic' : 'normal'}`;
  ui.scaleL.innerHTML = [64, 48, 36, 32, 24].map((s) => `<div class="sc"><span class="st-name">${name} at ${s}px</span><div style="${css};font-size:${s}px;line-height:1.2">${ctx.esc(SAMPLE.h2)}</div></div>`).join('');
  ui.scaleR.innerHTML = [21, 16, 14, 12].map((s) => `<div class="sc"><span class="st-name">${name} at ${s}px</span><p style="${css};font-size:${s}px;line-height:1.5">${ctx.esc(SAMPLE.p)}</p></div>`).join('');
}

// ---- giới thiệu, giấy phép, glyph ----
function buildAbout() {
  const d = D, box = ui.about;
  box.replaceChildren();
  if (d.description) box.append(sanitize(d.description, el('div', 'ab')));
  const des = (d.designers || []).filter((x) => x && (x.name || typeof x === 'string'));
  if (des.length) {
    const w = el('div', 'ab');
    w.append(el('h4', null, 'Nhà thiết kế'));
    for (const x of des) {
      const p = el('div', 'des');
      const n = document.createElement('strong'); n.textContent = x.name || x; p.append(n);
      if (x.bio) sanitize(x.bio, p.appendChild(document.createElement('div')));
      w.append(p);
    }
    box.append(w);
  }
  const f = ctx.byName(d.family) || {};
  const facts = [
    ['Chữ viết chính', text(d.primaryScript) || text(d.primaryLanguage)],
    ['Bảng chữ (subset)', (d.subsets || f.subsets || []).filter((s) => s !== 'menu').join(', ')],
    ['Cập nhật', d.lastModified || f.lastModified],
    ['Dung lượng', d.size ? (d.size / 1024).toFixed(0) + ' KB' : ''],
  ].filter(([, v]) => v);
  const dl = el('dl', 'facts');
  for (const [k, v] of facts) dl.append(el('dt', null, ctx.esc(k)), el('dd', null, ctx.esc(v)));
  box.append(dl);
}
function buildLicense() {
  const key = text(D.license), L = LICENSES[key], box = ui.license;
  box.replaceChildren();
  if (L) {
    box.append(el('h4', null, ctx.esc(L[0])), el('p', null, ctx.esc(L[1])));
    const a = el('a', null, 'Xem toàn văn giấy phép');
    a.href = L[2]; a.target = '_blank'; a.rel = 'noopener noreferrer';
    box.append(a);
  } else box.append(el('p', null, key ? ctx.esc(key) : 'Chưa có thông tin giấy phép.'));
}
function buildGlyphs() {
  const d = D;
  const vi = Object.keys(d.coverage || {}).includes('vietnamese') || (d.subsets || []).includes('vietnamese');
  const list = [...BASIC, ...(vi ? VI : '')];
  ui.glyphs.innerHTML = list.map((c) => `<button type="button" class="gl" aria-label="Ký tự ${ctx.esc(c)}">${ctx.esc(c)}</button>`).join('');
  ui.glyphs.style.fontFamily = FF();
  ui.viNote.hidden = vi;
  showGlyph(list[0]);
  buildLangs();
}
function showGlyph(c) {
  ui.big.textContent = c; ui.big.style.fontFamily = FF();
  ui.cp.textContent = 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
  ui.glyphs.querySelectorAll('.gl').forEach((b) => b.setAttribute('aria-pressed', b.textContent === c));
}
function buildLangs() {
  const langs = (Array.isArray(D.languages) ? D.languages : Object.values(D.languages || {})).map(text).filter(Boolean);
  const names = new Intl.DisplayNames(['vi'], { type: 'language', fallback: 'code' });
  const groups = {};
  for (const code of langs) {
    const [lang, script = '?'] = code.split('_');
    let n = lang;
    try { n = names.of(lang) || lang; } catch { /* mã lạ */ }
    (groups[script] = groups[script] || []).push(n);
  }
  const keys = Object.keys(groups).sort((a, b) => groups[b].length - groups[a].length);
  ui.langs.innerHTML = keys.length
    ? keys.map((k) => `<details class="lg"><summary><b>${ctx.esc(SCRIPT_VN[k] || k)}</b> · ${groups[k].length} ngôn ngữ</summary><p>${[...new Set(groups[k])].sort((a, b) => a.localeCompare(b, 'vi')).map(ctx.esc).join(', ')}</p></details>`).join('')
    : '<p class="dt-vinote">Chưa có danh sách ngôn ngữ.</p>';
  ui.viBadge.hidden = !langs.includes('vi_Latn');
}

// ---- tab sticky ----
const SECS = ['specimen', 'about', 'license', 'glyphs'];
function activeTab() {
  if (!ui.body || ui.body.hidden) return;
  const top = ui.body.scrollTop + 8;
  let a = 0;
  SECS.forEach((s, i) => { if ($(`#sec-${s}`).offsetTop - ui.tabs.offsetHeight - 24 <= top) a = i; });
  if (ui.body.scrollTop + ui.body.clientHeight >= ui.body.scrollHeight - 4) a = SECS.length - 1;
  ui.tabBtns.forEach((b, i) => { b.setAttribute('aria-selected', i === a); b.tabIndex = i === a ? 0 : -1; });
}
function gotoTab(i) {
  ui.body.scrollTo({ top: $(`#sec-${SECS[i]}`).offsetTop - 8, behavior: reduced() ? 'auto' : 'smooth' });
}

async function load(family) {
  const my = ++token;
  ui.body.hidden = true; ui.err.hidden = true; ui.loading.hidden = false;
  let d;
  try { d = await window.fontdock.detail(family); } catch (e) {
    if (my !== token) return;
    ui.loading.hidden = true; ui.err.hidden = false; ui.errMsg.textContent = 'Không tải được chi tiết font: ' + (e.message || e);
    return;
  }
  if (my !== token) return;
  D = { ...ctx.byName(family), ...d, family };
  ui.loading.hidden = true; ui.body.hidden = false;
  ui.body.scrollTop = 0;
  ui.inp.value = ctx.S.text;
  ui.sizeSel.value = String(SIZES.includes(ctx.S.size) ? ctx.S.size : 40);
  ui.sizeSl.value = +ui.sizeSel.value;
  buildHeader(); initTester(); buildStyles(); buildScale(); buildAbout(); buildLicense(); buildGlyphs();
  loadFonts();
  activeTab();
}

export function openDetail(family, c, from) {
  ctx = c;
  if (!root) init();
  cur = family; D = null;
  opener = from || null;
  others().forEach((e) => { e.inert = true; }); // Tab không thoát ra lưới phía dưới
  clearTimeout(closing);
  dropLinks();
  ui.status._st = null;
  root.hidden = false;
  void root.offsetWidth; // ép reflow để transition chạy, không phụ thuộc rAF
  root.classList.add('open');
  const back = $('.dt-back');
  Promise.resolve(back.updateComplete).then(() => cur && back.focus({ preventScroll: true }));
  refreshDetail();
  load(family);
}
export function closeDetail() {
  if (!root || root.hidden) return;
  root.classList.remove('open');
  others().forEach((e) => { e.inert = false; });
  const back = opener && opener.isConnected ? opener : cur && document.querySelector(`.card[data-family="${CSS.escape(cur)}"] .name`);
  if (back) back.focus({ preventScroll: true }); // trả focus về nút đã mở
  token++;
  cur = null;
  closing = setTimeout(() => { root.hidden = true; dropLinks(); }, 400);
}
export const isDetailOpen = () => root && !root.hidden && root.classList.contains('open');

function init() {
  root = el('section', 'detail');
  root.id = 'detail';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Chi tiết font');
  const lhOpts = [1, 1.15, 1.3, 1.5, 1.8].map((v) => `<md-select-option value="${v}"${v === 1.3 ? ' selected' : ''}><div slot="headline">Dòng ${v}</div></md-select-option>`).join('');
  const paraOpts = [['h1', 'Tiêu đề 1'], ['h2', 'Tiêu đề 2'], ['h3', 'Tiêu đề 3'], ['p', 'Nội dung']].map(([v, l]) => `<md-select-option value="${v}"${v === 'p' ? ' selected' : ''}><div slot="headline">${l}</div></md-select-option>`).join('');
  const alignBtn = (a, ic, l) => `<md-icon-button class="tt-al" data-a="${a}" aria-label="${l}" toggle><md-icon>${ic}</md-icon></md-icon-button>`;
  root.innerHTML = `
    <header class="dt-bar"><md-icon-button class="dt-back" aria-label="Quay lại"><md-icon>arrow_back</md-icon></md-icon-button><span class="dt-title">Chi tiết font</span></header>
    <nav class="dt-tabs" role="tablist" aria-label="Mục của trang font">
      <button role="tab" type="button" class="dt-tab" aria-selected="true">Mẫu chữ</button>
      <button role="tab" type="button" class="dt-tab" aria-selected="false" tabindex="-1">Giới thiệu</button>
      <button role="tab" type="button" class="dt-tab" aria-selected="false" tabindex="-1">Giấy phép</button>
      <button role="tab" type="button" class="dt-tab" aria-selected="false" tabindex="-1">Glyph &amp; ngôn ngữ</button>
      <span class="dt-status"></span>
    </nav>
    <div class="dt-loading" hidden><m3-loading class="cookie" aria-hidden="true"></m3-loading><span>Đang tải chi tiết font…</span></div>
    <div class="dt-err" hidden><md-icon>cloud_off</md-icon><span class="dt-errmsg"></span><md-filled-tonal-button class="dt-retry">Thử lại</md-filled-tonal-button></div>
    <div class="dt-body" hidden><div class="dt-wrap">
      <section id="sec-specimen" aria-label="Mẫu chữ">
        <h2 class="dt-name"></h2>
        <div class="dt-by"></div>
        <div class="dt-tags"></div>
        <a class="dt-varlink" href="${VARIABLE_URL}" target="_blank" rel="noopener noreferrer" hidden>Tìm hiểu về font variable <md-icon>open_in_new</md-icon></a>
        <div class="dt-hero" aria-hidden="true"></div>

        <h3>Type tester</h3>
        <div class="tt">
          <aside class="tt-side">
            <div class="tt-sidehead"><span class="dt-axtitle">Trục biến thiên</span><md-text-button class="tt-reset">Đặt lại</md-text-button></div>
            <div class="tt-italic"><span>Italic</span><md-switch class="tt-italic-sw" aria-label="Italic"></md-switch></div>
            <div class="tt-axes"></div>
          </aside>
          <div class="tt-main">
            <div class="tt-bar" role="toolbar" aria-label="Công cụ type tester">
              <md-outlined-select class="tt-para" aria-label="Kiểu đoạn">${paraOpts}</md-outlined-select>
              <span class="tt-grp"><md-icon-button class="tt-minus" aria-label="Giảm cỡ chữ"><md-icon>remove</md-icon></md-icon-button><span class="tt-sizeval">16px</span><md-icon-button class="tt-plus" aria-label="Tăng cỡ chữ"><md-icon>add</md-icon></md-icon-button></span>
              <span class="tt-grp" role="group" aria-label="Căn lề">${alignBtn('left', 'format_align_left', 'Căn trái')}${alignBtn('center', 'format_align_center', 'Căn giữa')}${alignBtn('right', 'format_align_right', 'Căn phải')}${alignBtn('justify', 'format_align_justify', 'Căn đều')}</span>
              <md-outlined-select class="tt-lh" aria-label="Giãn dòng">${lhOpts}</md-outlined-select>
            </div>
            <div class="tt-strip"></div>
            <div class="tt-edit" contenteditable="true" spellcheck="false" role="textbox" aria-multiline="true" aria-label="Văn bản thử font (có thể chỉnh sửa)"><h1></h1><h2></h2><h3></h3><p></p></div>
          </div>
        </div>

        <h3>Kiểu chữ</h3>
        <div class="st-controls">
          <md-outlined-text-field class="st-inp" label="Chữ xem thử" aria-label="Chữ xem thử các kiểu"></md-outlined-text-field>
          <md-outlined-select class="st-size" label="Cỡ" aria-label="Cỡ chữ">${SIZES.map((s) => `<md-select-option value="${s}"><div slot="headline">${s}px</div></md-select-option>`).join('')}</md-outlined-select>
          <md-slider class="st-sl" min="8" max="120" value="40" labeled aria-label="Cỡ chữ"></md-slider>
        </div>
        <div class="dt-styles"></div>

        <h3>Thang chữ mẫu</h3>
        <div class="sc-controls"><md-outlined-select class="sc-sel" label="Kiểu" aria-label="Kiểu chữ cho thang mẫu"></md-outlined-select><label class="sc-it"><md-checkbox class="sc-itcb"></md-checkbox> Italic</label></div>
        <div class="sc-grid"><div class="sc-l"></div><div class="sc-r"></div></div>
      </section>

      <section id="sec-about" aria-label="Giới thiệu"><h3>Giới thiệu</h3><div class="dt-about"></div></section>
      <section id="sec-license" aria-label="Giấy phép"><h3>Giấy phép</h3><div class="dt-license ab"></div></section>
      <section id="sec-glyphs" aria-label="Glyph và ngôn ngữ">
        <h3>Glyph</h3>
        <div class="gl-wrap"><div class="gl-big"><div class="gl-char"></div><div class="gl-cp"></div></div><div class="dt-glyphs"></div></div>
        <p class="dt-vinote" hidden>Font này không hỗ trợ tiếng Việt.</p>
        <h3>Ngôn ngữ hỗ trợ <span class="badge ok dt-vibadge" hidden>Có tiếng Việt</span></h3>
        <div class="dt-langs"></div>
      </section>
    </div></div>`;
  document.querySelector('.app').append(root);
  ui = { body: $('.dt-body'), loading: $('.dt-loading'), err: $('.dt-err'), errMsg: $('.dt-errmsg'), tabs: $('.dt-tabs'), tabBtns: [...root.querySelectorAll('.dt-tab')], status: $('.dt-status'),
    name: $('.dt-name'), by: $('.dt-by'), tags: $('.dt-tags'), varLink: $('.dt-varlink'), hero: $('.dt-hero'),
    axbox: $('.tt-axes'), italicRow: $('.tt-italic'), italicSw: $('.tt-italic-sw'), paraSel: $('.tt-para'), lhSel: $('.tt-lh'), sizeVal: $('.tt-sizeval'),
    alignBtns: [...root.querySelectorAll('.tt-al')], statusStrip: $('.tt-strip'), editor: $('.tt-edit'),
    inp: $('.st-inp'), sizeSel: $('.st-size'), sizeSl: $('.st-sl'), styles: $('.dt-styles'),
    scaleSel: $('.sc-sel'), scaleItalic: $('.sc-it'), scaleItalicCb: $('.sc-itcb'), scaleL: $('.sc-l'), scaleR: $('.sc-r'),
    about: $('.dt-about'), license: $('.dt-license'), glyphs: $('.dt-glyphs'), big: $('.gl-char'), cp: $('.gl-cp'), viNote: $('.dt-vinote'), langs: $('.dt-langs'), viBadge: $('.dt-vibadge') };
  $('.dt-back').onclick = closeDetail;
  $('.dt-retry').onclick = () => cur && load(cur);
  ui.tabBtns.forEach((b, i) => {
    b.onclick = () => gotoTab(i);
    b.onkeydown = (e) => {
      const n = e.key === 'ArrowRight' ? (i + 1) % 4 : e.key === 'ArrowLeft' ? (i + 3) % 4 : e.key === 'Home' ? 0 : e.key === 'End' ? 3 : -1;
      if (n < 0) return;
      e.preventDefault(); ui.tabBtns[n].focus(); gotoTab(n);
    };
  });
  ui.body.addEventListener('scroll', activeTab, { passive: true });
  const sizeBtn = (d) => { T.size[T.para] = Math.min(160, Math.max(8, T.size[T.para] + d)); paintTester(); };
  $('.tt-minus').onclick = () => sizeBtn(-2);
  $('.tt-plus').onclick = () => sizeBtn(2);
  ui.paraSel.addEventListener('change', (e) => { T.para = e.target.value; paintTester(); });
  ui.lhSel.addEventListener('change', (e) => { T.lh = +e.target.value; paintTester(); });
  ui.italicSw.addEventListener('change', (e) => { T.italic = e.target.selected; paintTester(); });
  ui.alignBtns.forEach((b) => { b.onclick = () => { T.align = b.dataset.a; paintTester(); }; });
  $('.tt-reset').onclick = resetTester;
  let t;
  ui.inp.addEventListener('input', () => { paintStyles(); clearTimeout(t); t = setTimeout(loadFonts, 300); });
  ui.sizeSel.addEventListener('change', () => { ui.sizeSl.value = +ui.sizeSel.value; paintStyles(); });
  ui.sizeSl.addEventListener('input', () => { ui.sizeSel.value = String(ui.sizeSl.value); paintStyles(); });
  ui.scaleSel.addEventListener('change', paintScale);
  ui.scaleItalicCb.addEventListener('change', paintScale);
  ui.glyphs.addEventListener('click', (e) => { const b = e.target.closest('.gl'); if (b) showGlyph(b.textContent); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && isDetailOpen()) closeDetail(); });
}
