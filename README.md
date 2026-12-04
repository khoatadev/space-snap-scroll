# Space Snap Scroll

**English** | [Tiếng Việt](README.vi.md)

A lightweight Firefox & Zen Browser extension that turns `Space` and `Shift + Space` into smart post-snap scrolling, so each post or article fits cleanly inside the viewport.

## Features

- **Post-by-post scrolling** on Facebook, X (Twitter), Reddit, Threads, and LinkedIn, plus generic article/card detection for news sites, blogs, and forums.
- **Half-screen fallback** on pages without discrete posts.
- **Tall posts** are stepped through in ~75% viewport increments before moving to the next one.
- **Sticky-header aware**, so titles never hide behind navigation bars.
- **Safe by default**: never intercepts `Space` while you type, use form controls, or watch fullscreen video.

## Install

Requires Firefox or Zen Browser 140+.

- [Space Snap Scroll on Mozilla Add-ons](https://addons.mozilla.org/firefox/addon/space-snap-scroll/) *(pending review)*

## Usage

- `Space` — snap to the next post (or step down a tall post).
- `Shift + Space` — snap to the previous post (or step up).
- Click the toolbar icon to toggle the extension globally or for the current site, and to choose `Smooth`/`Instant` scrolling and `Center`/`Top` alignment.

Disabled by default on `youtube.com`, `youtu.be`, `netflix.com`, `docs.google.com`, `figma.com`, `twitch.tv`, and `open.spotify.com`. You can re-enable any of them from the popup.

**Not scrolling?** Open `about:addons` → Space Snap Scroll → Permissions, and turn on *Access your data for all websites*.

## Privacy

Space Snap Scroll collects and transmits no data. Settings are stored locally in your browser. It needs access to all websites only to listen for `Space` on the pages you read.

## Development

Requires Node.js 24+.

```bash
npm ci
npm run dev        # watch build -> dist/
npm test           # unit tests
npm run lint
npm run typecheck
npm run build      # production build -> dist/
```

To try a build, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on...**, and select `dist/manifest.json`.

Maintainers: see [docs/RELEASING.md](docs/RELEASING.md).

## License

MIT — see [LICENSE](LICENSE).
