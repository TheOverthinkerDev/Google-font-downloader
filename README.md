<p align="center"><img src="docs/banner.png" alt="FontDock — Google Font Quick Downloader"></p>

**FontDock** là ứng dụng Windows giúp tìm, xem trước và cài [Google Fonts](https://fonts.google.com) thẳng vào máy — không cần tải zip, giải nén rồi cài từng file.

- Duyệt toàn bộ ~1.900 font với bộ lọc như trang Google Fonts (ngôn ngữ, cảm giác, diện mạo, serif/sans, variable…)
- Gõ chữ của bạn để xem trước nhiều font cùng lúc
- Chọn nhiều font, cài một lần — bản tĩnh (static), biến thiên (variable) hoặc cả hai; biết font nào đã cài, gỡ được font đã cài
- Trang chi tiết font: kiểu chữ, type tester với các trục biến thiên, glyph, giấy phép
- Thư viện icon Material Symbols: tuỳ chỉnh, sao chép SVG/PNG
- Giao diện Material 3, sáng/tối

Cài cho tài khoản hiện tại, không cần quyền admin.

## Tải về

Tải `FontDock-x.y.z.exe` ở mục [Releases](../../releases) và chạy (bản portable, không cần cài).

## Chạy từ mã nguồn

```bash
npm install
npm start        # chạy app
npm run dist     # đóng gói .exe vào dist/
```

## Ảnh chụp

![Duyệt font](docs/screenshots/browse.png)
![Trang chi tiết font](docs/screenshots/specimen.png)
![Đang cài font](docs/screenshots/install.png)
![Thư viện icon](docs/screenshots/icons.png)
![Giao diện tối](docs/screenshots/dark.png)
![Cài đặt](docs/screenshots/settings.png)

---

Dữ liệu font và icon lấy từ Google Fonts; mỗi font tuân theo giấy phép riêng của nó (phần lớn là SIL Open Font License). FontDock không liên kết với Google.
