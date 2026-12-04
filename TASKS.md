# TASKS — Space Snap Scroll

> **Trạng thái**: `[ ]` Chưa làm · `[~]` Đang làm · `[x]` Hoàn thành
> **Tài liệu liên quan**: [SPEC.md](./SPEC.md) · [AGENTS.md](./AGENTS.md)

### [x] T01 — Walking Skeleton: Khung MV3 (Zen/Firefox) & Bắt phím Space an toàn
- **Mô tả lát cắt**: Khởi tạo khung dự án tối thiểu (`package.json`, `tsconfig.json`, `eslint.config.js`, `vitest.config.ts`, `scripts/build.mjs` build `dist/content.js` dạng IIFE độc lập, `public/manifest.json` chuẩn Firefox/Zen MV3 bỏ qua icon/popup ở bước skeleton để tránh broken ref) và nối luồng sống đầu-cuối: `src/content/guard.ts` (lọc an toàn input/textarea/select/button/a/summary/video/audio/contenteditable/Shadow DOM/ARIA roles/IME/fullscreen/modifiers + throttle `event.repeat`) + `src/content/index.ts` (lắng nghe `Space` / `Shift + Space` thực hiện cuộn mượt 50% viewport) kèm unit/smoke tests trong `tests/guard.test.ts`.
- **Depends on**: None
- **Files (~9 files)**: `package.json`, `tsconfig.json`, `eslint.config.js`, `vitest.config.ts`, `scripts/build.mjs`, `public/manifest.json`, `src/content/guard.ts`, `src/content/index.ts`, `tests/guard.test.ts`
- **Done when / Verify**:
  - **Kiểm thử luồng đầu-cuối (User Demo / E2E Check)**:
    - Chạy `npm run build` sinh ra `dist/manifest.json` và `dist/content.js`.
    - Mở Zen Browser -> vào `about:debugging` → **This Firefox** → **Load Temporary Add-on** → chọn `dist/manifest.json` (không có lỗi manifest/console).
    - Mở một trang web dài bất kỳ -> bấm `Space` thấy trang cuộn mượt xuống ~50% chiều cao khung nhìn, bấm `Shift + Space` cuộn mượt ngược lên ~50%.
    - Click vào ô tìm kiếm (`<input>`), `<textarea>`, nút bấm (`<button>`), vùng `contenteditable` hoặc bật video fullscreen -> bấm `Space` giữ nguyên hành vi mặc định của trình duyệt.
  - **Kiểm thử tự động (Automated Checks)**:
    - Unit/smoke tests trong `tests/guard.test.ts` (input, Shadow DOM, ARIA roles, IME, modifiers, fullscreen, repeat throttle) pass.
    - Chạy `npm run typecheck && npm run lint && npm test && npm run build` pass không lỗi.

### [x] T02 — Thuật toán nhận diện bài viết chung & Căn khung thông minh (Bài ngắn, Bài dài, Sticky Header)
- **Mô tả lát cắt**: Xây dựng lõi phát hiện bài viết chung trong `src/content/detector.ts` (tìm `<article>`, `[role="article"]`, heuristic danh sách card lặp lại, lọc ẩn/kích thước nhỏ, loại node con lồng nhau, tự đo `stickyHeaderHeight`) và lõi tính toán cuộn trong `src/content/scroller.ts` (căn giữa/căn trên cho bài vừa khung dưới sticky header; xử lý bài dài hơn khung bằng cách căn đỉnh rồi cuộn từng nấc ~75% tới đáy bài trước khi sang bài kế và lùi tương ứng với `Shift + Space`; theo dõi `pendingTargetY` chống kẹt khi bấm nhanh liên tiếp; tự fallback cuộn 50% nếu trang không có bài viết), nối vào `src/content/index.ts` kèm unit/DOM tests.
- **Depends on**: T01
- **Files (~5 files)**: `src/content/detector.ts`, `src/content/scroller.ts`, `src/content/index.ts`, `tests/detector.test.ts`, `tests/scroller.test.ts`
- **Done when / Verify**:
  - **Kiểm thử luồng đầu-cuối (User Demo / E2E Check)**:
    - Chạy `npm run build` và bấm **Reload** add-on trong `about:debugging` trên Zen Browser (refresh tab thử nghiệm).
    - Mở một trang báo/blog có thanh header cố định và nhiều bài viết ngắn + dài -> bấm `Space` thấy bài ngắn dừng gọn ở chính giữa phần màn hình dưới header.
    - Khi gặp bài dài hơn màn hình: lần bấm đầu căn đỉnh bài ngay dưới header, bấm `Space` tiếp cuộn từng nấc ~75% trong bài tới khi thấy trọn đáy bài rồi lần kế mới nhảy bài sau; bấm `Shift + Space` lùi ngược hợp lý.
    - Bấm `Space` nhanh liên tiếp nhiều lần không bị kẹt ở cùng một bài; mở trang văn bản dài không có cấu trúc bài viết thấy tự fallback cuộn 50%.
  - **Kiểm thử tự động (Automated Checks)**:
    - Unit/DOM tests trong `tests/detector.test.ts` và `tests/scroller.test.ts` (bài ngắn/dài, sticky header, `Shift + Space`, rapid press, đầu/cuối trang, fallback 50%) pass.
    - Chạy `npm run typecheck && npm run lint && npm test && npm run build` pass không lỗi.

### [x] T03 — Adapter cho mạng xã hội (Facebook, X, Reddit, Threads, LinkedIn) & Scroll Container động
- **Mô tả lát cắt**: Tạo `src/content/adapters.ts` chứa bộ selector và bộ lọc bài cấp cao nhất cho Facebook, X/Twitter, Reddit, Threads và LinkedIn (loại trừ comment lồng nhau và khối rỗng/ẩn), nâng cấp `src/content/detector.ts` và `src/content/scroller.ts` để ưu tiên adapter theo hostname trước khi dùng detector chung, hỗ trợ phát hiện và cuộn đúng scroll container nội bộ (khi SPA khóa cuộn `window`) và luôn truy vấn DOM động cho infinite scroll; nối vào `src/content/index.ts` kèm unit/DOM tests trong `tests/adapters.test.ts`.
- **Depends on**: T02
- **Files (~5 files)**: `src/content/adapters.ts`, `src/content/detector.ts`, `src/content/scroller.ts`, `src/content/index.ts`, `tests/adapters.test.ts`
- **Done when / Verify**:
  - **Kiểm thử luồng đầu-cuối (User Demo / E2E Check)**:
    - Chạy `npm run build`, bấm **Reload** add-on trên Zen Browser và refresh tab.
    - Mở ít nhất 1–2 feed thực tế (ví dụ Reddit, Facebook hoặc X) -> bấm `Space` và `Shift + Space` lướt qua nhiều bài liên tiếp (kể cả khi trang tải thêm bài bằng infinite scroll) thấy dừng đúng từng bài đăng cấp cao nhất, không dừng lạc vào bình luận lồng bên trong.
    - Click vào ô bình luận (kể cả ô dùng Shadow DOM trên Reddit) -> gõ phím `Space` vẫn ra dấu cách bình thường.
  - **Kiểm thử tự động (Automated Checks)**:
    - Unit/DOM tests trong `tests/adapters.test.ts` (khớp selector Facebook/X/Reddit/Threads/LinkedIn, lọc comment lồng, fallback từ adapter sang generic, cuộn nested scrollable container) pass.
    - Chạy `npm run typecheck && npm run lint && npm test && npm run build` pass không lỗi.

### [x] T04 — Lưu cấu hình (`storage.local`), Danh sách tắt mặc định & Popup UI Live
- **Mô tả lát cắt**: Xây dựng tầng cài đặt `src/shared/types.ts`, `src/shared/defaults.ts` (mặc định tắt sẵn cho `youtube.com`, `youtu.be`, `netflix.com`, `docs.google.com`, `figma.com`, `twitch.tv`, `open.spotify.com`), `src/shared/webext.ts` và `src/shared/storage.ts` (đọc/ghi `storage.local`, chuẩn hóa domain + khớp subdomain, lắng nghe `storage.onChanged`); tạo Popup UI thuần gọn nhẹ `src/popup/{popup.html,popup.css,popup.ts}` (Bật/Tắt toàn cục, Bật/Tắt domain hiện tại, chọn cuộn `Mượt`/`Tức thì`, chọn căn `Giữa`/`Trên`, xử lý gọn trang hệ thống `about:*`); thêm icon PNG thật (`16`, `48`, `128`) vào `public/icons/`, cập nhật `public/manifest.json` (`permissions: ["storage", "activeTab"]`, `action.default_popup`, `icons`) và `scripts/build.mjs` (build popup + copy icons), đồng bộ live vào `src/content/index.ts` kèm `tests/storage.test.ts`.
- **Depends on**: T03
- **Files (~11 code/test files — trong đó `types.ts`, `defaults.ts`, `webext.ts` là file nhỏ < 20 dòng — + 3 icon PNGs)**: `src/shared/types.ts`, `src/shared/defaults.ts`, `src/shared/webext.ts`, `src/shared/storage.ts`, `src/popup/popup.html`, `src/popup/popup.css`, `src/popup/popup.ts`, `public/manifest.json`, `scripts/build.mjs`, `src/content/index.ts`, `tests/storage.test.ts`, `public/icons/icon-{16,48,128}.png`
- **Done when / Verify**:
  - **Kiểm thử luồng đầu-cuối (User Demo / E2E Check)**:
    - Chạy `npm run build` và bấm **Reload** add-on trên Zen Browser -> icon extension hiển thị rõ trên thanh công cụ, click mở Popup gọn đẹp (hỗ trợ sáng/tối, không lỗi console).
    - Mở một trang tin tức/feed -> mở Popup tắt riêng domain hiện tại -> quay lại trang bấm `Space` thấy trở về mặc định ngay lập tức mà **không cần reload**; bật lại thì snap-scroll hoạt động lại ngay; đổi giữa `Mượt`/`Tức thì` và `Căn giữa`/`Căn trên` thấy phản hồi tức thì.
    - Mở `youtube.com` hoặc `docs.google.com` -> thấy Popup báo đang tắt theo mặc định và phím `Space` giữ nguyên chức năng Play/Pause/gõ chữ.
    - Mở tab `about:debugging` hoặc `about:newtab` rồi mở Popup -> giao diện hiển thị rõ không áp dụng tắt theo domain cho trang hệ thống, không báo lỗi console.
  - **Kiểm thử tự động (Automated Checks)**:
    - Unit tests trong `tests/storage.test.ts` (default settings, normalize domain & subdomain matching, toggle domain, read/write/onChanged mock) pass.
    - Chạy `npm run typecheck && npm run lint && npm test && npm run build` pass không lỗi.

---

## Ghi chú sai lệch so với SPEC (Deviations Log)
*(Session thực thi ghi lại tại đây nếu có thay đổi đã được user duyệt khác với `SPEC.md` ban đầu — định dạng: `- [Txx] Mô tả ngắn thay đổi & lý do`)*
- [public-release / T01] Mở rộng phạm vi từ MVP local sang phát hành công khai listed trên AMO theo kế hoạch `.plans/public-release`: đổi gecko add-on ID sang `space-snap-scroll@khoatadev`, nâng `strict_min_version` lên `140.0` kèm `data_collection_permissions: { required: ["none"] }`, thêm devDependency `web-ext` và các script `lint:ext`, `package` (`scripts/package.mjs`).
