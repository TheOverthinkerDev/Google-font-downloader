"""Nguồn duy nhất của logo FontDock. Chạy: python build/icon.py

Sinh ra:
  src/renderer/icon.svg   logo đầy đủ (≥ 36px), màu lấy từ token M3 --md-sys-color-* nên trong app
                          tự theo sáng / tối / tương phản cao; ngoài app dùng màu dự phòng (bảng sáng)
  build/icon-small.svg    bản cho 16–32px: nét chữ dày hơn
  build/icon.png          512px (Electron + electron-builder)
  build/icon.ico          16/20/24/32 từ bản rút gọn, 48/64/128/256 từ bản đầy đủ
Cần Microsoft Edge (để vẽ SVG) và Pillow.
"""
import math, os, subprocess, tempfile
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'

# màu dự phòng = bảng sáng trong styles.css
C = {'primary': '#415F91', 'on-primary': '#FFFFFF'}
fill = lambda t: f'fill:var(--md-sys-color-{t},{C[t]})'
stroke = lambda t: f'stroke:var(--md-sys-color-{t},{C[t]})'


def cookie(n=12, r=232, a=16, k=8):
    """Nền lượn sóng 12 cánh (họ hình M3 Expressive), đường cong Catmull-Rom khép kín."""
    pts = []
    for i in range(n * k):
        t = 2 * math.pi * i / (n * k) - math.pi / 2
        rr = r + a * math.cos(n * (t + math.pi / 2))
        pts.append((256 + rr * math.cos(t), 256 + rr * math.sin(t)))
    f = lambda p: f'{p[0]:.1f},{p[1]:.1f}'
    d = [f'M{f(pts[0])}']
    m = len(pts)
    for i in range(m):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % m], pts[(i + 2) % m]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d.append(f'C{f(c1)} {f(c2)} {f(p2)}')
    return ''.join(d) + 'Z'


def leg_x(x0, y0, x1, y1, y):
    return x0 + (x1 - x0) * (y - y0) / (y1 - y0)


def svg(small):
    # chữ A ở chính giữa; bản nhỏ nét dày hơn để lòng chữ không bít ở 16px
    if small:
        L, A, R, cy, sw = (150, 384), (256, 124), (362, 384), 300, 64
    else:
        L, A, R, cy, sw = (156, 380), (256, 128), (356, 380), 296, 48
    # khung chữ (kể cả nét) phải cân giữa khung 512 (lệch ≤ 8 theo cả hai trục)
    x0, x1, y0, y1 = L[0] - sw / 2, R[0] + sw / 2, A[1] - sw / 2, L[1] + sw / 2
    assert abs((x0 + x1) / 2 - 256) <= 8 and abs((y0 + y1) / 2 - 256) <= 8, (x0, x1, y0, y1)
    xl, xr = leg_x(*A, *L, cy), leg_x(*A, *R, cy)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">',
           '<!-- sinh bởi build/icon.py, đừng sửa tay -->',
           f'<g id="logo">',
           f'<path d="{cookie()}" style="{fill("primary")}"/>',
           f'<g style="fill:none;{stroke("on-primary")}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round">'
           f'<polyline points="{L[0]},{L[1]} {A[0]},{A[1]} {R[0]},{R[1]}"/><line x1="{xl:.1f}" y1="{cy}" x2="{xr:.1f}" y2="{cy}"/></g>',
           '</g>', '</svg>', '']
    return '\n'.join(out)


def render(svg_path, png_path):
    with tempfile.TemporaryDirectory() as tmp:
        html = os.path.join(tmp, 'r.html')
        url = 'file:///' + svg_path.replace('\\', '/')
        open(html, 'w', encoding='utf8').write(
            f'<!doctype html><style>html,body{{margin:0;background:transparent;overflow:hidden}}</style><img src="{url}" width="512" height="512" style="display:block">')
        subprocess.run([EDGE, '--headless=new', '--disable-gpu', '--hide-scrollbars', f'--user-data-dir={tmp}',
                        '--allow-file-access-from-files', '--force-device-scale-factor=1', '--default-background-color=00000000',
                        '--window-size=512,512', f'--screenshot={png_path}', 'file:///' + html.replace('\\', '/')],
                       check=True, capture_output=True, timeout=60)
    im = Image.open(png_path).convert('RGBA')
    assert im.size == (512, 512), im.size
    assert im.getpixel((0, 0))[3] == 0, 'nền phải trong suốt'
    return im


def main():
    big_svg = os.path.join(ROOT, 'src', 'renderer', 'icon.svg')
    small_svg = os.path.join(ROOT, 'build', 'icon-small.svg')
    open(big_svg, 'w', encoding='utf8').write(svg(False))
    open(small_svg, 'w', encoding='utf8').write(svg(True))
    big = render(big_svg, os.path.join(ROOT, 'build', 'icon.png'))
    with tempfile.TemporaryDirectory() as tmp:
        small = render(small_svg, os.path.join(tmp, 's.png'))
    sizes = [(16, small), (20, small), (24, small), (32, small), (48, big), (64, big), (128, big), (256, big)]
    imgs = [src.resize((n, n), Image.LANCZOS) for n, src in sizes]
    imgs[-1].save(os.path.join(ROOT, 'build', 'icon.ico'), sizes=[(n, n) for n, _ in sizes], append_images=imgs[:-1])
    ico = Image.open(os.path.join(ROOT, 'build', 'icon.ico'))
    assert {(n, n) for n, _ in sizes} <= set(ico.info['sizes']), ico.info['sizes']
    print('ok', [n for n, _ in sizes])


if __name__ == '__main__':
    main()
