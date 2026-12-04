# SPEC — Space Snap Scroll

## 1. Tổng quan & Mục tiêu (Problem & Goals)
- **Bối cảnh / Vấn đề**: Khi lướt web/mạng xã hội trên laptop, vuốt trackpad liên tục gây mỏi tay, còn bấm phím `Space` mặc định của trình duyệt chỉ nhảy xuống gần trọn 1 trang (`Page Down`) khiến bài viết thường bị cắt đôi dở dang giữa màn hình.
- **Mục tiêu cốt lõi**:
  - Biến phím `Space` (và `Shift + Space`) thành thao tác lướt từng bài viết mượt mà, dừng lại sao cho bài viết **nằm gọn và dễ đọc nhất** trong khung nhìn (mặc định căn giữa dưới thanh header cố định).
  - Chạy ổn định, nhẹ, ưu tiên **Firefox / Zen Browser (Manifest V3)** để kiểm thử và sử dụng hàng ngày ngay lập tức, đồng thời giữ kiến trúc chuẩn WebExtensions dễ mở rộng sang Chromium về sau.
  - Tuyệt đối không phá hỏng trải nghiệm gõ chữ, bấm nút, xem video hoặc dùng các web app phụ thuộc phím `Space`.

## 2. Phạm vi & Giới hạn (Scope & Non-goals)
### In-scope (MVP)
- Chặn và thay thế hành vi `Space` (tiến) và `Shift + Space` (lùi) trên các trang `http://*/*` và `https://*/*`.
- Nhận diện bài viết theo 3 tầng:
  1. Adapter tối ưu riêng cho các feed phổ biến: **Facebook, X (Twitter), Reddit, Threads, LinkedIn**.
  2. Thuật toán nhận diện tự động chung (`<article>`, `[role="article"]`, danh sách card lặp lại) cho báo chí, blog, diễn đàn.
  3. **Fallback cuộn 50% chiều cao khung nhìn khả dụng** khi trang không có cấu trúc bài viết rời rạc.
- Xử lý thông minh bài viết dài hơn màn hình (căn đỉnh dưới sticky header -> cuộn từng nấc ~75% trong bài tới đáy -> mới sang bài tiếp theo; hỗ trợ lùi tương ứng với `Shift + Space`).
- Tự phát hiện thanh header cố định (sticky/fixed navbar) để không che mất phần đầu bài viết.
- Bảo vệ ngữ cảnh nhập liệu/tương tác: bỏ qua `Space` khi đang gõ input/textarea/contenteditable (kể cả trong Shadow DOM), đang gõ bộ gõ IME, đang focus nút/control tương tác, hoặc đang fullscreen video.
- Popup UI gọn nhẹ (không chèn nút nổi lên trang web): Bật/Tắt toàn cục, Bật/Tắt cho domain hiện tại, chọn kiểu cuộn (`Mượt` / `Tức thì`), chọn kiểu căn (`Căn giữa` / `Căn trên`).
- Danh sách domain mặc định tắt sẵn: `youtube.com`, `youtu.be`, `netflix.com`, `docs.google.com`, `figma.com`, `twitch.tv`, `open.spotify.com`.

### Non-goals (Ngoài phạm vi MVP)
- Không tạo nút nổi (floating overlay) hay thanh công cụ chèn vào DOM của trang web.
- Không có tính năng người dùng tự nhập CSS selector tùy chỉnh hoặc đồng bộ cloud/account.
- Không phát hành lên Chrome Web Store hay Edge và không làm bản Firefox Android (hiện chỉ phát hành công khai cho Firefox / Zen Browser qua AMO listed).
- Không can thiệp các phím điều hướng khác (`PageDown`, `PageUp`, mũi tên, `j`/`k`).

## 3. Luồng người dùng & Tính năng cốt lõi (User Flows & Core Features)
### Luồng dọc theo thứ tự ưu tiên (Prioritized Vertical Flows)
1. **Flow 1 (Walking Skeleton — Khung Extension & Lõi bắt phím an toàn)**: Load extension vào Zen Browser (`about:debugging`) -> Mở bất kỳ trang web nào -> Bấm `Space` / `Shift + Space` cuộn mượt 50% khung nhìn; khi focus vào ô tìm kiếm/input/textarea/button/contenteditable hoặc fullscreen thì phím `Space` giữ nguyên hành vi mặc định của trình duyệt.
2. **Flow 2 (Thuật toán nhận diện bài viết chung & Căn khung thông minh)**: Mở trang blog/tin tức có nhiều `<article>` hoặc danh sách card (kể cả có sticky header và bài dài lẫn bài ngắn) -> Bấm `Space` để nhảy và căn gọn bài ngắn vào giữa màn hình; với bài dài hơn màn hình thì căn đỉnh dưới header rồi cuộn từng nấc ~75% tới đáy bài trước khi sang bài tiếp theo; bấm `Shift + Space` lùi ngược hợp lý; bấm nhanh liên tiếp không bị kẹt ở bài cũ; trang không có bài viết tự fallback cuộn 50%.
3. **Flow 3 (Adapter cho mạng xã hội & Scroll Container động)**: Mở các feed thực tế (Facebook, X/Twitter, Reddit, Threads, LinkedIn) có infinite scroll, bài viết chứa bình luận lồng bên trong, hoặc layout cuộn trong container riêng -> Bấm `Space` / `Shift + Space` bắt đúng từng bài đăng cấp cao nhất (không dừng lạc vào từng bình luận con hay khung quảng cáo rỗng).
4. **Flow 4 (Popup điều khiển & Lưu cấu hình live)**: Click icon extension trên thanh công cụ Zen Browser -> Xem trạng thái và domain hiện tại -> Bật/Tắt toàn cục, Bật/Tắt riêng cho domain hiện tại, đổi kiểu cuộn (`Mượt` / `Tức thì`) và chế độ căn (`Giữa` / `Trên`) -> Cài đặt được lưu vào `storage.local` và áp dụng ngay lập tức cho tab đang mở mà không cần reload trang; các domain video/editor mặc định được tự động tắt sẵn.

### Chi tiết tính năng
- **Bộ lọc an toàn phím bấm (Flow 1)**:
  - Chỉ kích hoạt với phím `e.code === 'Space'` (hoặc `e.key === ' '`) khi không giữ `Ctrl`, `Alt`, `Meta` (chỉ cho phép không có modifier hoặc chỉ giữ `Shift`).
  - Bỏ qua khi `e.isComposing === true`, `e.defaultPrevented === true`, `document.fullscreenElement !== null`.
  - Kiểm tra `activeElement` xuyên qua Shadow DOM (`shadowRoot?.activeElement`) và `composedPath()`: bỏ qua nếu là `input`, `textarea`, `select`, `button`, `a[href]`, `summary`, `video`, `audio`, phần tử `isContentEditable`, hoặc có ARIA role tương tác (`textbox`, `searchbox`, `combobox`, `listbox`, `button`, `checkbox`, `radio`, `switch`, `slider`, `menuitem`, `tab`, `option`, `spinbutton`).
- **Tính toán căn khung & bài dài (Flow 2)**:
  - Tự đo `stickyHeaderHeight` bằng cách quét phần tử hiển thị có `position: fixed | sticky` bám đỉnh (`top <= 10px`), rộng `>= 50%` viewport và cao `<= 160px`.
  - Vùng nhìn khả dụng: `usableTop = stickyHeaderHeight`, `usableHeight = viewportHeight - stickyHeaderHeight`, `margin = 16px`.
  - Bài vừa khung (`height <= usableHeight - 2 * margin`):
    - Chế độ `center`: `targetY = postTop - usableTop - (usableHeight - height) / 2`.
    - Chế độ `top`: `targetY = postTop - usableTop - margin`.
  - Bài dài hơn khung (`height > usableHeight - 2 * margin`):
    - Lần vào bài: căn đỉnh tại `postTop - usableTop - margin`.
    - Đang trong bài và đáy bài còn khuất (`postBottom > viewportBottom + 24px`): `Space` cuộn thêm `Math.round(usableHeight * 0.75)` và kẹp tối đa tại vị trí để đáy bài nằm gọn trong màn hình (`postBottom - viewportHeight + margin`).
    - Khi đã thấy đáy bài: `Space` tiếp theo nhảy sang bài kế tiếp.
    - Chiều ngược `Shift + Space`: nếu đang ở sâu trong bài dài, lùi lên `~75% usableHeight` (kẹp tại đỉnh bài) trước khi nhảy về bài trước.
  - Chống kẹt khi bấm nhanh liên tiếp (rapid press): theo dõi `pendingTargetY` trong khoảng ngắn (~450ms) để dùng làm mốc tham chiếu thay vì tọa độ đang trượt dở của `window.scrollY`.
- **Site Adapters & Dynamic DOM (Flow 3)**:
  - Truy vấn DOM mới tại thời điểm bấm phím (không cache danh sách node cũ) để luôn tương thích infinite scroll / virtualized feed.
  - Lọc bỏ phần tử ẩn (`display: none`, `visibility: hidden`, kích thước `height < 60px` hoặc `width < 180px`) và loại bỏ node con bị chứa trong một bài viết cha đã khớp.
  - Hỗ trợ phát hiện scrollable container chính nếu trang khóa cuộn `window` và cuộn bên trong một container lớn (ví dụ `<main>` có `overflow-y: auto|scroll`).
- **Popup & Storage (Flow 4)**:
  - Giao diện popup nhỏ gọn (~280–320px), HTML/CSS/TS thuần (hỗ trợ cả dark/light theo `prefers-color-scheme`).
  - Khi mở trên tab đặc biệt (`about:*`, `moz-extension://*`, `chrome://*`), vẫn cho phép đổi cấu hình chung và hiển thị thông báo rõ ràng rằng nút tắt theo domain không áp dụng cho trang hệ thống.

## 4. Tech Stack & Kiến trúc (Tech Stack & Architecture)
### Stack & Dependencies
- **Runtime / Language**: TypeScript (strict mode), WebExtensions Manifest V3 (ưu tiên Firefox / Zen Browser Gecko >= 140).
- **Framework / Libraries**: Không dùng framework UI (HTML/CSS/TypeScript thuần cho popup và content script để dung lượng siêu nhẹ và khởi chạy tức thì).
- **Storage**: `browser.storage.local` (qua lớp wrapper tương thích `globalThis.browser ?? globalThis.chrome`) — không cần background service worker.
- **Tooling (Test / Lint / Build)**:
  - Build: **Vite** (đóng gói `content.js` thành 1 file IIFE độc lập không import chunk ngoài + build `popup/` + copy `manifest.json` và icon vào `dist/`).
  - Test: **Vitest** + `jsdom` cho unit/DOM tests (thuật toán guard, detector, alignment, site adapters, settings).
  - Lint & Typecheck: **ESLint** (`typescript-eslint`) + `tsc --noEmit`.

### Cấu trúc thư mục dự kiến (Folder Structure)
```text
space-half-scroll/
├── SPEC.md
├── AGENTS.md
├── TASKS.md
├── package.json
├── tsconfig.json
├── eslint.config.js
├── vitest.config.ts
├── scripts/
│   ├── build.mjs                 # Build content (IIFE) + popup + copy manifest/icons -> dist/
│   └── package.mjs               # Version check, build, web-ext lint/build & source archive -> web-ext-artifacts/
├── public/
│   ├── manifest.json             # MV3 manifest (Firefox/Zen browser_specific_settings)
│   └── icons/                    # Real PNG icons (16, 48, 128)
├── src/
│   ├── shared/
│   │   ├── types.ts              # ExtensionSettings, ScrollBehaviorMode, AlignMode
│   │   ├── defaults.ts           # Default settings + default disabledDomains
│   │   ├── storage.ts            # Cross-browser storage.local wrapper + hostname matcher
│   │   └── webext.ts             # Safe browser/chrome API accessor
│   ├── content/
│   │   ├── index.ts              # Content script entry (keydown listener + settings sync)
│   │   ├── guard.ts              # Input/Shadow DOM/IME/fullscreen safety checks
│   │   ├── detector.ts           # Generic post detector + sticky header + scroll container
│   │   ├── adapters.ts           # Site-specific feed adapters (FB, X, Reddit, Threads, LinkedIn)
│   │   └── scroller.ts           # Alignment math, tall-post stepping, rapid-press tracker
│   └── popup/
│       ├── popup.html
│       ├── popup.css
│       └── popup.ts              # Popup UI state + activeTab domain toggle
└── tests/
    ├── guard.test.ts
    ├── scroller.test.ts
    ├── detector.test.ts
    ├── adapters.test.ts
    └── storage.test.ts
```

### Data Model / Schema (`storage.local`)
- Key: `"settings"` (`ExtensionSettings`):
  - `enabled: boolean` (mặc định `true`) — Bật/tắt toàn cục.
  - `scrollBehavior: "smooth" | "instant"` (mặc định `"smooth"`).
  - `alignMode: "center" | "top"` (mặc định `"center"`).
  - `disabledDomains: string[]` (mặc định `["youtube.com", "youtu.be", "netflix.com", "docs.google.com", "figma.com", "twitch.tv", "open.spotify.com"]`). Lưu theo hostname chuẩn hóa (lowercase, bỏ `www.`, khớp cả subdomain như `m.youtube.com`).

### Manifest & Permissions Contract
- `manifest_version`: `3`
- `permissions`: `["storage", "activeTab"]`
- `host_permissions`: `["http://*/*", "https://*/*"]`
- `content_scripts`: `matches: ["http://*/*", "https://*/*"]`, `js: ["content.js"]`, `run_at: "document_idle"`
- `action`: `{ "default_popup": "popup/popup.html", "default_icon": ... }`
- `homepage_url`: `"https://github.com/khoatadev/space-snap-scroll"`
- `browser_specific_settings.gecko`: `{ "id": "space-snap-scroll@khoatadev", "strict_min_version": "140.0", "data_collection_permissions": { "required": ["none"] } }`
- Không khai báo `background` script (giảm tiêu thụ RAM và tránh khác biệt `service_worker` vs `scripts` giữa Chrome và Firefox).

## 5. Edge Cases & Ràng buộc (Edge Cases & Constraints)
- **Edge cases cần xử lý**:
  - **Đang gõ trong Shadow DOM** (ví dụ ô bình luận Reddit `shreddit-composer`, GitHub, trang web components): đi sâu vào `activeElement.shadowRoot?.activeElement` để không cướp phím `Space`.
  - **Nhấn giữ phím `Space` (`event.repeat`)**: throttle (~220ms) tránh bắn liên tiếp hàng chục lệnh scroll gây giật.
  - **Bấm `Space` liên tiếp khi đang cuộn mượt**: tính bài kế tiếp dựa trên vị trí đích dự kiến (`pendingTargetY`) thay vì `scrollY` đang trượt dở.
  - **Cuối trang / đầu trang**: khi đã ở cuối cùng (không còn bài nào phía dưới hoặc đã chạm đáy trang), vẫn cuộn tới đáy nếu còn dư hoặc không gây nhảy ngược bất thường.
  - **Virtual scrolling / Infinite scroll** (Facebook, X, Reddit): một số bài cũ bị gỡ khỏi DOM hoặc bài mới vừa nạp vào → luôn truy vấn DOM hiện tại theo `getBoundingClientRect()` mỗi lần bấm phím.
  - **Bình luận lồng nhau**: trên Facebook/Reddit, comment đôi khi cũng có `role="article"` → adapter/detector lọc bỏ mọi phần tử nằm bên trong một bài viết ứng viên khác (chỉ lấy top-level posts).
  - **Tab hệ thống (`about:*`, `moz-extension://*`)**: popup xử lý mượt mà không báo lỗi console khi không đọc được HTTP hostname.
- **Ràng buộc kỹ thuật / vận hành**:
  - Toàn bộ tính toán trên mỗi lần nhấn `Space` phải nhanh (`< 16ms`) để không gây trễ khung hình; không dùng `MutationObserver` nặng chạy liên tục khi người dùng không bấm phím.
  - Tuân thủ CSP của MV3: không dùng `eval()`, không dùng inline `<script>` hay inline event handler trong `popup.html`.
  - Mọi file icon khai báo trong `manifest.json` phải tồn tại thực sự với đúng kích thước (16×16, 48×48, 128×128 PNG).

## 6. Tiêu chí hoàn thành tổng thể (Acceptance Criteria)
- [ ] Cài tạm thành công `dist/manifest.json` trên **Zen Browser** qua `about:debugging` → **Load Temporary Add-on** mà không có lỗi manifest hay cảnh báo nghiêm trọng trong Browser Console.
- [ ] Trên trang có danh sách bài viết (báo/blog và các feed Facebook, X, Reddit, Threads, LinkedIn), bấm `Space` cuộn mượt và đặt bài viết nằm gọn (căn giữa hoặc căn trên theo cấu hình) dưới thanh sticky header; bài dài hơn màn hình cuộn từng nấc tới hết bài rồi mới sang bài tiếp; `Shift + Space` lùi ngược tương ứng.
- [ ] Trên trang không có cấu trúc bài viết rõ ràng, `Space` / `Shift + Space` tự fallback cuộn mượt 50% khung nhìn.
- [ ] Khi đang gõ trong input/textarea/contenteditable/Shadow DOM, focus nút/checkbox/select, hoặc xem video fullscreen, phím `Space` giữ nguyên 100% hành vi mặc định.
- [ ] Popup hoạt động đúng: bật/tắt chung, bật/tắt theo domain hiện tại (áp dụng ngay không cần reload), đổi kiểu cuộn/căn, và giữ mặc định tắt trên YouTube/Netflix/Google Docs/Figma/Twitch/Spotify.
- [ ] Toàn bộ `typecheck`, `lint`, `test` và `build` pass không lỗi.
