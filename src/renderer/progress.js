// M3 Expressive wavy progress indicator (<wavy-progress>), vẽ bằng SVG path.
// Số đo: m3.material.io/components/progress-indicators/specs (hình "Measurements"):
//  linear  : thickness 4, amplitude 3, wavelength 40, gap 4, stop dot 4, cao 10
//  circular: size 48, thickness 4, amplitude 1.6, wavelength 15, gap 4
// Chuyển động theo Compose LinearWavyProgressIndicator / CircularWavyProgressIndicator:
//  - sóng trôi 1 bước sóng/giây (waveSpeed = wavelength)
//  - biên độ tăng dần 0→đầy khi progress 0→10% và giảm về 0 trong 95→100%
//  - đổi value được làm mượt (không nhảy bậc)
//  - indeterminate linear: 2 đoạn, chu kỳ 1750ms, easing head/tail riêng từng đoạn
//  - indeterminate circular: xoay liên tục + cung co giãn (mở rộng rồi thu lại)
// API giống md-*-progress: .value (0..1), .indeterminate, .valueText (aria-valuetext); thuộc tính `circular` chọn dạng vòng.
// .finish(): chạy tới 100%, giữ 300ms rồi mờ dần và tự gỡ khỏi DOM (thay vì biến mất đột ngột).
const NS = 'http://www.w3.org/2000/svg';
const REDUCED = matchMedia('(prefers-reduced-motion:reduce)');
const T = 4, GAP = 4, STOP = 4, CAP = T / 2;
const LIN = { amp: 3, wl: 40, h: 10 };
const CIR = { size: 48, amp: 1.6, wl: 15 };
const all = new Set();
let raf = 0;
const f = (n) => n.toFixed(2);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

// cubic-bezier easing (giải x(t) bằng Newton)
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  return (x) => {
    x = clamp01(x);
    let t = x;
    for (let i = 0; i < 6; i++) {
      const e = ((ax * t + bx) * t + cx) * t - x, d = (3 * ax * t + 2 * bx) * t + cx;
      if (Math.abs(e) < 1e-5 || !d) break;
      t -= e / d;
    }
    t = clamp01(t);
    return ((ay * t + by) * t + cy) * t;
  };
}
// tham số indeterminate linear của Material (ms, easing)
const CYCLE = 1750;
const L1H = { d: 750, o: 0, e: bezier(.2, 0, .8, .15) }, L1T = { d: 333, o: 250, e: bezier(.4, 0, 1, 1) };
const L2H = { d: 850, o: 500, e: bezier(0, 0, .65, 1) }, L2T = { d: 567, o: 750, e: bezier(.1, 0, .45, 1) };
const prog = (p, t) => p.e(clamp01((t - p.o) / p.d));
const easeIO = bezier(.4, 0, .2, 1);

const mk = (tag, cls) => { const n = document.createElementNS(NS, tag); n.setAttribute('class', cls); return n; };

function wave(x0, x1, y, amp, wl, phase) { // sóng sin theo x, bước 1.5px (không răng cưa ở cỡ thật)
  if (x1 < x0) return '';
  if (amp < 0.01) return `M${f(x0)} ${y}L${f(x1)} ${y}`;
  let d = '';
  for (let x = x0; ; x = Math.min(x + 1.5, x1)) {
    d += `${d ? 'L' : 'M'}${f(x)} ${f(y + amp * Math.sin(((x - phase) / wl) * 2 * Math.PI))}`;
    if (x >= x1) break;
  }
  return d;
}

class WavyProgress extends HTMLElement {
  constructor() { super(); this.value = 0; this.indeterminate = false; this.valueText = ''; this._disp = null; this._t0 = 0; this._last = 0; this._vis = true; this._aria = ''; }
  connectedCallback() {
    if (this.svg) return;
    this.circular = this.hasAttribute('circular');
    this.setAttribute('role', 'progressbar');
    this.setAttribute('aria-valuemin', 0);
    this.setAttribute('aria-valuemax', 100);
    this.svg = document.createElementNS(NS, 'svg');
    this.track = mk('path', 'wp-track');
    this.active = mk('path', 'wp-active');
    this.stop = mk('circle', 'wp-stop');
    this.svg.append(this.track, this.active, this.stop);
    this.append(this.svg);
    if (this.circular) this.svg.setAttribute('viewBox', `0 0 ${CIR.size} ${CIR.size}`);
    this._t0 = performance.now();
    // chỉ vẽ khi đang hiển thị (thẻ cuộn khuất / content-visibility thì bỏ qua)
    this._io = new IntersectionObserver(([e]) => { this._vis = e.isIntersecting; });
    this._io.observe(this);
    all.add(this);
    if (!raf) raf = requestAnimationFrame(tick);
  }
  disconnectedCallback() { all.delete(this); if (this._io) this._io.disconnect(); }
  finish() {
    if (this._finishing) return;
    this._finishing = true;
    this.indeterminate = false;
    this.value = 1;
    this.valueText = 'Xong';
    setTimeout(() => {
      this.classList.add('wp-out');
      const gone = () => this.remove();
      if (REDUCED.matches) gone(); else { this.addEventListener('transitionend', gone, { once: true }); setTimeout(gone, 600); }
    }, 300);
  }
  draw(now) {
    const dt = this._last ? Math.min(now - this._last, 64) : 16;
    this._last = now;
    const t = now - this._t0; // thời gian từ lúc xuất hiện → mỗi thẻ bắt đầu chu kỳ từ đầu
    // làm mượt value (≈ spring giảm chấn, hằng số thời gian 120ms)
    const v = clamp01(this.value || 0);
    this._disp = this._disp == null ? v : this._disp + (v - this._disp) * (1 - Math.exp(-dt / 120));
    const flat = REDUCED.matches;
    this.circular ? this.drawCircular(t, flat) : this.drawLinear(t, flat);
    // ARIA chỉ cập nhật khi đổi, tránh trình đọc màn hình bị kích hoạt 60 lần/giây
    const aria = (this.indeterminate ? '' : Math.round(v * 100)) + '|' + (this.valueText || '');
    if (aria !== this._aria) {
      this._aria = aria;
      if (this.indeterminate) this.removeAttribute('aria-valuenow'); else this.setAttribute('aria-valuenow', Math.round(v * 100));
      if (this.valueText) this.setAttribute('aria-valuetext', this.valueText); else this.removeAttribute('aria-valuetext');
    }
  }
  ampFactor(flat) { // 0 khi < 0% , đầy từ 10%, về 0 trong 95→100%
    if (flat) return 0;
    if (this.indeterminate) return 1;
    const p = this._disp;
    return smooth(p / 0.1) * (1 - smooth((p - 0.95) / 0.05));
  }
  drawLinear(t, flat) {
    const W = this.clientWidth;
    if (!W) return;
    this.svg.setAttribute('viewBox', `0 0 ${W} ${LIN.h}`);
    this.svg.setAttribute('height', LIN.h);
    const y = LIN.h / 2, amp = LIN.amp * this.ampFactor(flat);
    const phase = flat ? 0 : (t / 1000) * LIN.wl; // waveSpeed = wavelength
    let segs;
    if (this.indeterminate) {
      const c = t % CYCLE;
      segs = [[prog(L1T, c), prog(L1H, c)], [prog(L2T, c), prog(L2H, c)]].map(([a, b]) => [a * W, b * W]);
    } else segs = [[0, this._disp * W]];
    segs = segs.map(([a, b]) => [Math.max(a, 0), Math.min(b, W)]).filter(([a, b]) => b - a >= 0.5).sort((p, q) => p[0] - q[0]);
    // active: sóng, nắp tròn nằm trong [a,b]
    this.active.setAttribute('d', segs.map(([a, b]) => b - a < T ? `M${f((a + b) / 2)} ${y}l0.01 0` : wave(a + CAP, b - CAP, y, amp, LIN.wl, phase)).join(''));
    // track: đoạn thẳng giữa các active, cách GAP
    const pieces = [];
    let pos = 0;
    for (const [a, b] of segs) {
      if (a - GAP - pos >= T) pieces.push([pos, a - GAP]);
      pos = Math.max(pos, b + GAP);
    }
    if (W - pos >= T) pieces.push([pos, W]);
    this.track.setAttribute('d', pieces.map(([a, b]) => `M${f(a + CAP)} ${y}L${f(b - CAP)} ${y}`).join(''));
    const last = pieces[pieces.length - 1];
    const showStop = !this.indeterminate && last && last[1] === W && last[1] - last[0] >= T * 2; // chấm dừng chỉ cho dạng xác định
    this.stop.setAttribute('cx', f(W - CAP - 1)); this.stop.setAttribute('cy', y); this.stop.setAttribute('r', STOP / 2);
    this.stop.style.display = showStop ? '' : 'none';
  }
  drawCircular(t, flat) {
    const c = CIR.size / 2, amp = CIR.amp * this.ampFactor(flat);
    const r = c - CAP - CIR.amp;
    const n = Math.round((2 * Math.PI * r) / CIR.wl); // số múi nguyên để vòng khép kín
    const wphase = flat ? 0 : (t / 1000) * 2 * Math.PI; // 1 chu kỳ sóng / giây
    const capA = CAP / r, gapA = (GAP + T) / r;
    const TAU = 2 * Math.PI, MIN = 0.1 * TAU, MAX = 0.75 * TAU;
    let a0, len;
    if (this.indeterminate) {
      const k = Math.floor(t / 1332), u = (t % 1332) / 1332;
      const base = -Math.PI / 2 + (t / 6665) * TAU + k * (MAX - MIN); // vị trí đuôi đầu chu kỳ
      if (u < 0.5) { len = MIN + (MAX - MIN) * easeIO(u * 2); a0 = base; }
      else { len = MIN + (MAX - MIN) * (1 - easeIO(u * 2 - 1)); a0 = base + (MAX - len); }
    } else { a0 = -Math.PI / 2; len = this._disp * TAU; }
    const pt = (a, k) => { const rr = r + amp * k * Math.sin(n * a - wphase); return `${f(c + rr * Math.cos(a))} ${f(c + rr * Math.sin(a))}`; };
    let d = '';
    const A = a0 + capA, B = a0 + len - capA;
    if (len - 2 * capA < 0.02) d = `M${pt(a0 + len / 2, 0)}l0.01 0`;
    else for (let a = A; ; a = Math.min(a + 0.03, B)) { d += (d ? 'L' : 'M') + pt(a, 1); if (a >= B) break; }
    this.active.setAttribute('d', d);
    const ts = a0 + len + gapA, te = a0 + TAU - gapA;
    this.track.setAttribute('d', te - ts > 2 * capA && len < TAU - 0.01
      ? `M${pt(ts + capA, 0)}A${f(r)} ${f(r)} 0 ${te - ts - 2 * capA > Math.PI ? 1 : 0} 1 ${pt(te - capA, 0)}` : '');
    this.stop.style.display = 'none';
  }
}
function tick(now) {
  for (const w of all) if (w._vis) w.draw(now);
  raf = all.size ? requestAnimationFrame(tick) : 0;
}
customElements.define('wavy-progress', WavyProgress);

// Cập nhật thanh tiến độ theo sự kiện onProgress của main: tải có done/total → xác định, còn lại → vô định.
export function applyInstallProgress(bar, p) {
  if (!bar || !p || bar._finishing) return;
  const det = p.state === 'downloading' && p.total > 0;
  bar.indeterminate = !det;
  if (det) bar.value = p.done / p.total;
  bar.valueText = p.state === 'installing' ? 'Đang cài vào Windows' : det ? `Đang tải ${p.done}/${p.total} file` : 'Đang chuẩn bị tải';
}
// Rời trạng thái đang cài: xong thì chạy tới 100% rồi mờ dần, lỗi thì gỡ ngay.
export function settleProgress(container, failed) {
  const old = container.querySelector('wavy-progress');
  if (!old) return null;
  if (failed) { old.remove(); return null; }
  old.finish();
  return old;
}
