# FontDock — hợp đồng giữa các phần

Electron app, JS thuần (CommonJS ở main, renderer tự chọn). Chạy: `npm start` trong `fontdock/`.

| File | Chủ sở hữu | Ghi chú |
|---|---|---|
| `src/main/main.js`, `src/main/preload.js`, `CONTRACT.md`, `package.json` | phiên điều phối | đổi hợp đồng → nhắn phiên điều phối |
| `src/main/gfonts.js` | phiên API | |
| `src/main/installer.js` | phiên Installer | |
| `src/renderer/**` | phiên UI | |

## `src/main/gfonts.js`
- `getCatalog(): Promise<Family[]>` — danh sách đầy đủ, **giữ nguyên field** từ metadata của fonts.google.com (không đổi tên), tối thiểu có:
  `family, category, subsets[], axes[{tag,min,max,defaultValue}], fonts{"400":{},"400i":{}...}, popularity, trending?, dateAdded, designers[], stroke?, classifications[], isNoto?, colorCapabilities[]?, primaryScript?`.
  Field nào có trên web filter (Language/script, Category, Font properties: số style/width/weight/slant, Classification, Stroke, Technology/color, Sort) đều phải có trong object.
  Cache đĩa trong `app.getPath('userData')/catalog.json`, làm mới sau 24h; offline thì dùng cache.
- `downloadFamily(family: string, destDir: string, onFile?: (done, total) => void): Promise<string[]>` (gọi `onFile` sau mỗi file tải xong, và `onFile(0,total)` lúc bắt đầu) — tải các file .ttf/.otf của family (giống bộ trong zip trên web: file variable + static) vào `destDir`, trả về đường dẫn tuyệt đối. Không cần API key.

## `src/main/installer.js`
- `installFonts(filePaths: string[]): Promise<void>` — cài **per-user, không cần admin**: copy vào `%LOCALAPPDATA%\Microsoft\Windows\Fonts`, ghi `HKCU\Software\Microsoft\Windows NT\CurrentVersion\Fonts`, `AddFontResource` + broadcast `WM_FONTCHANGE`. Ghi đè an toàn nếu đã có.
- `listInstalledFamilies(): Promise<string[]>` — tên family đã cài (cả HKLM lẫn HKCU), so khớp được với `Family.family` của Google (bỏ hậu tố như " Bold", " (TrueType)", " Variable"...). Trả mảng tên gốc; renderer so sánh không phân biệt hoa thường.

## `window.fontdock` (preload → renderer)
- `catalog()` → `Family[]`
- `installed()` → `string[]`
- `detail(family)` → JSON chi tiết từ `https://fonts.google.com/metadata/fonts/<family>` (giữ nguyên field: `description` (HTML), `designers[{name,bio}]`, `languages`, `coverage`, `fonts`, `axes`, `license`, `stats`…). Không cache.
- `install(families: string[], { variant?: 'all'|'static'|'variable' })` → (variant mặc định 'all'; family không có thư mục static/ thì mọi variant đều cài bộ duy nhất của nó) `Promise<{[family]: 'done'|'error'}>`; main bỏ trùng tên, kiểm kiểu tham số và chạy 4 family song song.
- `onProgress(cb)` → cb(`{family, state: 'downloading'|'installing'|'done'|'error', error?, done?, total?}`) — khi `downloading` có `done/total` = số file đã tải / tổng số file của family (dùng cho progress determinate); trả hàm huỷ đăng ký.

Preview trong renderer: dùng Google Fonts CSS2 API (`https://fonts.googleapis.com/css2?family=...&text=...&display=swap`) để xem trước mà không cần cài.

## Đóng gói .exe
`npm run dist` → `dist/FontDock-<version>.exe` (electron-builder, portable, chạy không cần cài). Chỉ gói `src/**` + `dependencies` trong `package.json`: thư viện renderer cần lúc chạy (vd. `@material/web`) phải nằm ở `dependencies`, không phải `devDependencies`, và không tải gì từ đường dẫn ngoài `src/`/`node_modules`.

## Icons (Material Symbols)
`src/main/gfonts.js` (phiên API) thêm:
- `getIconCatalog(): Promise<object>` — danh sách icon Material Symbols như trang fonts.google.com/icons dùng (giữ nguyên field: name, popularity, categories, tags, version, unsupported_families…), cache `userData/icons.json` 24h, offline dùng cache.
- `getIconSvg(name, { style='outlined'|'rounded'|'sharp', fill=0|1, wght=100..700, grad=-25|0|200, opsz=20..48 }): Promise<string>` — chuỗi SVG gốc của Google cho đúng biến thể (snap về giá trị Google có), chỉ tải từ `fonts.gstatic.com`, kiểm tra tên icon `^[a-z0-9_]+$`. Cache trong bộ nhớ.

`window.fontdock`:
- `icons()`, `iconSvg(name, opts)` — như trên.
- `copySvg(svgText)` — main ghi mã SVG (text) vào clipboard.
- `copyPng(dataUrl)` — renderer tự vẽ SVG (đã áp size + màu) lên canvas → `data:image/png;base64,…`; main ghi ảnh vào clipboard.
Preview lưới trong renderer dùng font biến thiên `Material Symbols Outlined/Rounded/Sharp` qua CSS2 API (FILL,GRAD,opsz,wght) + `font-variation-settings`; chỉ gọi `iconSvg` cho icon đang chọn.

## Tags (bộ lọc trực quan như fonts.google.com)
`gfonts.getTags(): Promise<{ groups: [{ id, label, tags: [{ id, label, sampleFamily, families: {[family]: weight} }] }] }>` — các nhóm tag mà trang chủ fonts.google.com dùng cho panel lọc (Feeling, Appearance, Calligraphy, Serif, Sans Serif, Technology, Seasonal…), lấy từ API riêng của Google (giữ dữ liệu gốc, nếu tiện thì kèm `raw`). `sampleFamily` = font Google dùng để vẽ nút tag (nếu dữ liệu có), nếu không thì family có weight cao nhất trong tag. Cache `userData/tags.json` 24h.
`window.fontdock.tags()` → như trên.

## Gỡ font
`installer.js` (phiên Installer) thêm:
- `listUserFamilies(): Promise<string[]>` — family đã cài **per-user** (HKCU + `%LOCALAPPDATA%\Microsoft\Windows\Fonts`), tức là gỡ được không cần admin. Font chỉ có ở HKLM (hệ thống) không nằm trong danh sách này.
- `uninstallFamilies(families: string[]): Promise<{[family]: 'removed'|'system'|'not-found'|'error: <msg>'}>` — với mỗi family: tìm mọi value HKCU Fonts có file mà bảng name (ID 16 rồi 1) khớp family (không phân biệt hoa thường), `RemoveFontResourceW` (lặp tới khi false), xoá value registry, xoá file trong thư mục Fonts của user (chỉ file nằm trong đúng thư mục đó), broadcast `WM_FONTCHANGE` một lần. File bị khoá → xoá registry + đánh dấu xoá khi khởi động lại (MoveFileEx DELAY_UNTIL_REBOOT) và báo rõ. Family chỉ có ở HKLM → 'system' (không đụng tới).
`window.fontdock.userInstalled()`, `window.fontdock.uninstall(families)` → như trên.

## Giao diện sáng/tối
`window.fontdock.getTheme()` → `'system'|'light'|'dark'`; `setTheme(theme)` đặt `nativeTheme.themeSource` (CSS `prefers-color-scheme` + thanh tiêu đề đổi theo ngay) và lưu `userData/settings.json`, áp trước khi mở cửa sổ ở lần sau. Mặc định `'system'` (theo Windows).
