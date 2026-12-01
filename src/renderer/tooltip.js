// M3 plain tooltip thay cho tooltip hệ thống: mọi phần tử có `title` (hoặc data-tip) khi hover/focus.
// Nền inverse-surface, body-small, bo extra-small; hiện sau 500ms khi hover, ngay khi focus bàn phím.
const tip = document.createElement('div');
tip.className = 'm3-tooltip';
tip.id = 'm3-tooltip';
tip.setAttribute('role', 'tooltip');
tip.hidden = true;
document.body.append(tip);
let target = null, timer = 0;

const host = (e) => {
  for (const n of e.composedPath ? e.composedPath() : [e.target]) {
    if (!(n instanceof Element)) continue;
    if (n.hasAttribute('title')) { n.dataset.tip = n.getAttribute('title'); n.removeAttribute('title'); } // chặn tooltip hệ thống
    if (n.dataset && n.dataset.tip) return n;
  }
  return null;
};
function place() {
  const r = target.getBoundingClientRect(), t = tip.getBoundingClientRect();
  let top = r.bottom + 4;
  if (top + t.height > innerHeight - 8) top = r.top - t.height - 4;
  const left = Math.min(Math.max(8, r.left + r.width / 2 - t.width / 2), innerWidth - t.width - 8);
  tip.style.transform = `translate(${Math.round(left)}px,${Math.round(top)}px)`;
}
function show(el, delay) {
  clearTimeout(timer);
  target = el;
  timer = setTimeout(() => {
    if (target !== el || !el.isConnected) return;
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    place();
    tip.classList.add('show');
    el.setAttribute('aria-describedby', 'm3-tooltip');
  }, delay);
}
function hide() {
  clearTimeout(timer);
  if (target) target.removeAttribute('aria-describedby');
  target = null;
  tip.classList.remove('show');
  tip.hidden = true;
}
addEventListener('pointerover', (e) => { const el = host(e); if (el && el !== target) show(el, 500); else if (!el && target) hide(); }, true);
addEventListener('focusin', (e) => { const el = host(e); if (el && e.target.matches && e.target.matches(':focus-visible')) show(el, 0); }, true);
addEventListener('focusout', hide, true);
addEventListener('pointerdown', hide, true);
addEventListener('scroll', hide, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && target) hide(); }, true);
