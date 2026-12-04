# Space Snap Scroll

[English](README.md) | **Tiếng Việt**

Extension gọn nhẹ cho Firefox & Zen Browser giúp biến phím `Space` và `Shift + Space` thành thao tác cuộn căn chỉnh theo từng bài viết, để mỗi bài viết hoặc tin tức hiển thị trọn vẹn trong khung nhìn.

## Tính năng

- **Cuộn theo từng bài viết** trên Facebook, X (Twitter), Reddit, Threads và LinkedIn, cùng khả năng nhận diện bài viết/thẻ nội dung chung cho trang tin tức, blog và diễn đàn.
- **Dự phòng cuộn nửa màn hình** trên các trang không có bài viết tách biệt.
- **Bài viết dài** được cuộn qua từng bước khoảng 75% chiều cao khung nhìn trước khi chuyển sang bài tiếp theo.
- **Tránh thanh điều hướng cố định**, giúp tiêu đề bài viết không bị che khuất.
- **An toàn mặc định**: không bao giờ chặn `Space` khi bạn đang nhập văn bản, dùng các ô điều khiển biểu mẫu hoặc xem video toàn màn hình.

## Cài đặt

Yêu cầu Firefox hoặc Zen Browser 140+.

- [Space Snap Scroll trên Mozilla Add-ons](https://addons.mozilla.org/firefox/addon/space-snap-scroll/) *(đang chờ xét duyệt)*

## Sử dụng

- `Space` — cuộn căn chỉnh tới bài viết tiếp theo (hoặc cuộn xuống một đoạn với bài viết dài).
- `Shift + Space` — cuộn căn chỉnh về bài viết trước đó (hoặc cuộn lên một đoạn).
- Nhấp vào biểu tượng trên thanh công cụ để bật/tắt extension trên toàn bộ trình duyệt hoặc riêng trang hiện tại, và chọn kiểu cuộn `Smooth`/`Instant` cùng vị trí căn lề `Center`/`Top`.

Mặc định tắt trên `youtube.com`, `youtu.be`, `netflix.com`, `docs.google.com`, `figma.com`, `twitch.tv` và `open.spotify.com`. Bạn có thể bật lại bất kỳ trang nào từ popup của extension.

**Không cuộn được?** Mở `about:addons` → Space Snap Scroll → Permissions, rồi bật *Access your data for all websites* (Cho phép truy cập dữ liệu của bạn cho mọi trang web).

## Quyền riêng tư

Space Snap Scroll không thu thập hay gửi bất kỳ dữ liệu nào ra ngoài. Mọi cài đặt được lưu cục bộ trên trình duyệt của bạn. Extension chỉ cần quyền truy cập tất cả trang web để lắng nghe phím `Space` trên các trang bạn đang đọc.

## Phát triển

Yêu cầu Node.js 24+.

```bash
npm ci
npm run dev        # watch build -> dist/
npm test           # unit tests
npm run lint
npm run typecheck
npm run build      # production build -> dist/
```

Để thử bản build, mở `about:debugging#/runtime/this-firefox`, nhấp **Load Temporary Add-on...** và chọn `dist/manifest.json`.

Dành cho maintainer: xem [docs/RELEASING.md](docs/RELEASING.md).

## Giấy phép

MIT — xem [LICENSE](LICENSE).
