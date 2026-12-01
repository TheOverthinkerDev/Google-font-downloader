// M3 Expressive loading indicator: <m3-loading [contained]>.
// Container 48dp, indicator 38dp; morph lần lượt qua các Material Shape
// (Soft burst → Cookie 9 → Pentagon → Pill → Sunny → Cookie 4 → Oval), mỗi bước 650ms với easing kiểu spring,
// đồng thời xoay. Mỗi shape là một hàm bán kính theo góc lấy mẫu ở N điểm cách đều → nội suy từng điểm nên
// hình luôn cân và đối xứng. prefers-reduced-motion: hiện một shape tĩnh.
const N = 144, STEP = 650, SIZE = 48, R = 19; // R = 38dp / 2
const TAU = Math.PI * 2;
const ang = (i) => (i / N) * TAU;

function smooth(r, w) { // bo góc: trung bình trượt vòng tròn trên mảng bán kính
  if (!w) return r;
  return r.map((_, i) => { let s = 0; for (let k = -w; k <= w; k++) s += r[(i + k + N) % N]; return s / (2 * w + 1); });
}
const norm = (r) => { const m = Math.max(...r); return r.map((v) => v / m); };
const wave = (n, depth, pow, rot = 0) => Array.from({ length: N }, (_, i) => 1 - depth * ((1 - Math.cos(n * (ang(i) + rot))) / 2) ** pow);
function polygon(n, rot) { // đa giác đều ngoại tiếp đường tròn đơn vị, tính theo tia
  const seg = TAU / n;
  return Array.from({ length: N }, (_, i) => { const a = ((ang(i) + rot) % seg + seg) % seg - seg / 2; return Math.cos(Math.PI / n) / Math.cos(a); });
}
function capsule(halfLen, rad) { // khoảng cách từ tâm tới biên viên thuốc nằm ngang theo từng tia
  return Array.from({ length: N }, (_, i) => {
    const c = Math.cos(ang(i)), s = Math.sin(ang(i));
    let lo = 0, hi = halfLen + rad;
    for (let k = 0; k < 30; k++) {
      const t = (lo + hi) / 2, x = Math.abs(c * t), y = s * t;
      const d = Math.hypot(Math.max(x - halfLen, 0), y);
      d < rad ? (lo = t) : (hi = t);
    }
    return lo;
  });
}
const oval = (ratio, rot) => Array.from({ length: N }, (_, i) => { const a = ang(i) + rot; return ratio / Math.hypot(ratio * Math.cos(a), Math.sin(a)); });

const SHAPES = [
  norm(smooth(wave(10, 0.26, 1), 1)),            // Soft burst
  norm(wave(9, 0.16, 1.8)),                      // Cookie 9
  norm(smooth(polygon(5, -Math.PI / 2), 9)),     // Pentagon (đỉnh hướng lên, bo góc)
  norm(capsule(0.45, 0.55)),                     // Pill
  norm(smooth(wave(8, 0.2, 0.7), 2)),            // Sunny
  norm(wave(4, 0.22, 2)),                        // Cookie 4
  norm(oval(0.72, Math.PI / 4)),                 // Oval (nghiêng -45°)
];
// easing kiểu spring (giảm chấn, hơi vượt) cho mỗi bước morph
const spring = (t) => (t >= 1 ? 1 : 1 - Math.exp(-6 * t) * (Math.cos(8 * t) + 0.75 * Math.sin(8 * t)));

function pathOf(r, rot) {
  let d = '';
  for (let i = 0; i < N; i++) {
    const a = ang(i) + rot, x = SIZE / 2 + R * r[i] * Math.cos(a), y = SIZE / 2 + R * r[i] * Math.sin(a);
    d += (i ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2);
  }
  return d + 'Z';
}

class M3Loading extends HTMLElement {
  connectedCallback() {
    if (this.svg) return;
    this.setAttribute('role', this.getAttribute('aria-hidden') === 'true' ? 'presentation' : 'progressbar');
    this.innerHTML = `<svg viewBox="0 0 ${SIZE} ${SIZE}" width="100%" height="100%" aria-hidden="true">${this.hasAttribute('contained') ? `<circle class="ld-bg" cx="24" cy="24" r="24"/>` : ''}<path class="ld-shape"/></svg>`;
    this.svg = this.firstChild;
    this.shape = this.svg.querySelector('.ld-shape');
    this.t0 = performance.now();
    this.shape.setAttribute('d', pathOf(SHAPES[1], 0));
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.visible ? this.start() : this.stop(); });
    this.io.observe(this);
    // bật/tắt "giảm chuyển động" trong lúc đang hiện: dừng ngay hoặc chạy lại
    this.mq = matchMedia('(prefers-reduced-motion:reduce)');
    this.onMq = () => { if (this.mq.matches) this.stop(); else if (this.visible) this.start(); };
    this.mq.addEventListener('change', this.onMq);
  }
  disconnectedCallback() { this.stop(); if (this.io) this.io.disconnect(); if (this.mq) this.mq.removeEventListener('change', this.onMq); }
  start() {
    if (this.raf || this.mq.matches) return;
    const tick = (now) => { this.draw(now - this.t0); this.raf = requestAnimationFrame(tick); };
    this.raf = requestAnimationFrame(tick);
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
  draw(t) {
    const k = Math.floor(t / STEP), u = (t % STEP) / STEP, p = spring(u);
    const a = SHAPES[k % SHAPES.length], b = SHAPES[(k + 1) % SHAPES.length];
    const r = a.map((v, i) => v + (b[i] - v) * p);
    // xoay liên tục 1 vòng / 4.55s + mỗi bước morph thêm 90° theo cùng spring
    const rot = (t / 4550) * TAU + (k + p) * (Math.PI / 2);
    this.shape.setAttribute('d', pathOf(r, rot));
  }
}
customElements.define('m3-loading', M3Loading);
