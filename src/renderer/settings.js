// Nút đổi giao diện (đáy navigation rail) + dialog Cài đặt.
// Giao diện: main giữ và lưu (fontdock.getTheme/setTheme → nativeTheme), CSS prefers-color-scheme tự đổi theo.
// app.js truyền ctx = { S, DEFAULT_TEXT, previewChanged, toast }.
const api = window.fontdock;
const $ = (id) => document.getElementById(id);
const LS = {
  get(k, d) { try { return localStorage.getItem('fontdock.' + k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('fontdock.' + k, v); } catch { /* bỏ qua */ } },
};
const THEMES = ['system', 'light', 'dark'];
const T = { system: ['Hệ thống', 'brightness_auto'], light: ['Sáng', 'light_mode'], dark: ['Tối', 'dark_mode'] };

let ctx, theme = 'system';

// đổi màu cả app trong ~200ms; bỏ qua khi người dùng giảm chuyển động
function animateTheme() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const root = document.documentElement;
  root.classList.add('theme-anim');
  clearTimeout(animateTheme.t);
  animateTheme.t = setTimeout(() => root.classList.remove('theme-anim'), 320);
}

function paintTheme() {
  const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
  const b = $('themeBtn'), label = `Giao diện: ${T[theme][0]}. Bấm để chuyển sang ${T[next][0]}`;
  b.querySelector('md-icon').textContent = T[theme][1];
  b.setAttribute('aria-label', label);
  b.dataset.tip = label; // tooltip.js đọc data-tip
  document.querySelectorAll('.st-theme .seg-b').forEach((x) => x.setAttribute('aria-pressed', x.dataset.t === theme));
}

async function setTheme(t) {
  if (!THEMES.includes(t) || t === theme) return;
  const prev = theme;
  theme = t;
  animateTheme();
  paintTheme();
  try { await api.setTheme(t); } catch (e) { theme = prev; paintTheme(); ctx.toast('Không đổi được giao diện: ' + (e.message || e)); }
}

function paintSettings() {
  const S = ctx.S;
  document.querySelectorAll('.st-var .seg-b').forEach((x) => x.setAttribute('aria-pressed', x.dataset.v === S.variant));
  const f = document.querySelector('.st-text');
  f.placeholder = ctx.DEFAULT_TEXT;
  if (document.activeElement !== f) f.value = S.defText || '';
  paintTheme();
}

function openSettings() {
  const d = $('settingsDialog');
  if (!d.parentElement.classList.contains('dialog-layer')) { // như rmDialog: scrim phải phủ cả thanh sticky
    const layer = document.createElement('div');
    layer.className = 'dialog-layer';
    layer.append(d);
    document.body.append(layer);
  }
  paintSettings();
  d.show();
}

export async function initSettings(c) {
  ctx = c;
  const S = ctx.S;
  S.defText = LS.get('previewText', '');
  try { const t = await api.getTheme(); if (THEMES.includes(t)) theme = t; } catch { /* main cũ chưa có IPC: coi như theo hệ thống */ }
  paintTheme();

  $('themeBtn').addEventListener('click', () => setTheme(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]));
  $('settingsBtn').addEventListener('click', openSettings);

  const d = $('settingsDialog');
  d.querySelector('.st-close').addEventListener('click', () => d.close());
  d.addEventListener('closed', () => $('settingsBtn').focus()); // Esc hoặc nút Đóng: trả focus về nút mở
  d.querySelector('.st-theme').addEventListener('click', (e) => { const b = e.target.closest('.seg-b'); if (b) setTheme(b.dataset.t); });
  d.querySelector('.st-var').addEventListener('click', (e) => {
    const b = e.target.closest('.seg-b');
    if (!b) return;
    S.variant = b.dataset.v; // cùng state với menu "kiểu tải" ở topbar
    LS.set('variant', S.variant);
    paintSettings();
  });
  d.querySelector('.st-text').addEventListener('input', (e) => {
    S.defText = e.target.value.trim();
    LS.set('previewText', S.defText);
    ctx.previewChanged();
  });
}
