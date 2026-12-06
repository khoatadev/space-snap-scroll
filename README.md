# Space Snap Scroll

**English** | [Tiếng Việt](README.vi.md)

A lightweight extension for Firefox, Zen, and Chromium browsers (Chrome, Edge, Brave, Vivaldi, Opera) that turns `Space` and `Shift + Space` into smart post-snap scrolling, so each post or article fits cleanly inside the viewport.

## Features

- **Post-by-post scrolling** on Facebook, X (Twitter), Reddit, Threads, and LinkedIn, plus generic article/card detection for news sites, blogs, and forums.
- **Half-screen fallback** on pages without discrete posts.
- **Tall posts** are stepped through in ~75% viewport increments before moving to the next one.
- **Sticky-header aware**, so titles never hide behind navigation bars.
- **Safe by default**: never intercepts `Space` while you type, use form controls, or watch fullscreen video.

## Install

- **Firefox / Zen Browser 140+**: install from [Mozilla Add-ons](https://addons.mozilla.org/firefox/addon/space-snap-scroll/).
- **Chromium 120+ (Chrome, Edge, Brave, Vivaldi, Opera)**: download `space-snap-scroll-<version>-chromium.zip` from [GitHub Releases](https://github.com/khoatadev/space-snap-scroll/releases), unzip it, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and select the unzipped folder.

Reload already-open tabs after installing or updating the extension.

## Usage

- `Space` — snap to the next post (or step down a tall post).
- `Shift + Space` — snap to the previous post (or step up).
- Click the toolbar icon to toggle the extension globally or for the current site, and to choose `Smooth`/`Instant` scrolling and `Center`/`Top` alignment.

Disabled by default on `youtube.com`, `youtu.be`, `netflix.com`, `docs.google.com`, `figma.com`, `twitch.tv`, and `open.spotify.com`. You can re-enable any of them from the popup.

**Not scrolling?**
- Firefox / Zen: open `about:addons` → Space Snap Scroll → Permissions, and turn on *Access your data for all websites*.
- Chromium: open `chrome://extensions` → Space Snap Scroll → **Details** → **Site access** → *On all sites*.

## Privacy

Space Snap Scroll collects and transmits no data. Settings are stored locally in your browser. It needs access to all websites only to listen for `Space` on the pages you read.

## Development

Requires Node.js 24+.

```bash
npm ci
npm run dev        # Firefox watch build -> dist/
npm test           # unit tests
npm run lint
npm run typecheck
npm run build      # production builds -> dist/ and dist-chromium/
```

To try a build:
- Firefox / Zen: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on...**, and select `dist/manifest.json`.
- Chromium: open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and select `dist-chromium/`.

Maintainers: see [docs/RELEASING.md](docs/RELEASING.md).

## License

MIT — see [LICENSE](LICENSE).
