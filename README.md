# Space Snap Scroll

A lightweight Firefox & Zen Browser (Manifest V3) extension that turns `Space` and `Shift + Space` into smart post-snap scrolling so each post or article fits cleanly inside the viewport.

## Features

- **Smart 3-Tier Post Detection**:
  1. **Site-specific feed adapters** for **Facebook, X (Twitter), Reddit, Threads, and LinkedIn** (handles dynamic/infinite scroll feeds, filters nested comments, and detects custom scrollable containers).
  2. **Generic article/card detection** (`<article>`, `[role="article"]`, repeated feed cards) for news sites, blogs, and forums.
  3. **Half-viewport fallback**: scrolls 50% of the usable viewport height on pages without discrete posts.
- **Tall-Post Stepping**: Posts taller than the viewport align to the top (below sticky headers) and step through in ~75% viewport increments until the bottom is visible before advancing to the next post.
- **Sticky Header Awareness**: Automatically detects fixed/sticky top bars so post titles are not hidden behind navigation headers.
- **Input & Media Safety Guards**: Never intercepts `Space` while typing in inputs, textareas, `contenteditable` elements (including Shadow DOM), IME composition, interactive controls, or fullscreen media.
- **Zero Page Pollution**: No floating overlays or background service workers; post geometry is calculated on demand when `Space` is pressed.

## Install

### From Mozilla Add-ons (AMO)

- **Firefox / Zen Browser**: [Space Snap Scroll on AMO](https://addons.mozilla.org/firefox/addon/space-snap-scroll/) *(pending AMO review)*

> Release builds of Firefox and Zen Browser require signed add-ons from AMO for permanent installation across browser restarts.

### Load Temporarily from Local Build / Zip

1. Build and package the extension locally (see [Build from Source](#build-from-source)), or run `npm run package` to generate `web-ext-artifacts/space-snap-scroll-<version>.zip`.
2. Open `about:debugging#/runtime/this-firefox` in Firefox or Zen Browser.
3. Click **Load Temporary Add-on...** and select `web-ext-artifacts/space-snap-scroll-<version>.zip` (or `dist/manifest.json`).
4. Note that temporary add-ons are removed when the browser closes.

## Usage

- Press **`Space`** to snap forward to the next post (or step through a tall post).
- Press **`Shift + Space`** to snap backward to the previous post (or step up through a tall post).
- Click the toolbar icon to open the popup and configure:
  - **Global enable / disable**
  - **Per-site enable / disable** for the active domain
  - **Scroll behavior**: `Smooth` or `Instant`
  - **Alignment mode**: `Center` or `Top`

### Default Disabled Domains

To avoid interfering with media players and keyboard-driven editors, Space Snap Scroll is disabled by default on the following domains (you can re-enable any of them per site from the popup):

- `youtube.com`
- `youtu.be`
- `netflix.com`
- `docs.google.com`
- `figma.com`
- `twitch.tv`
- `open.spotify.com`

## Permissions & Privacy

- **Zero Data Collection**: Space Snap Scroll does not collect, track, or transmit any user data (`browser_specific_settings.gecko.data_collection_permissions.required: ["none"]`). There are no analytics, remote requests, or background workers.
- **`storage`**: Saves your settings (global toggle, scroll behavior, alignment mode, and per-site disabled domain list) locally in `browser.storage.local`.
- **`activeTab`**: Reads the active tab's URL in the popup solely to display and toggle the current hostname.
- **Host permissions (`http://*/*`, `https://*/*`)**: Allows the content script to intercept `Space` / `Shift + Space` on web pages.

### Re-enabling Revoked Host Permissions

In Firefox / Zen Browser (Manifest V3), host permissions can be toggled off by the user. If the extension stops scrolling on web pages:

1. Open `about:addons` (Add-ons Manager).
2. Select **Space Snap Scroll** and open the **Permissions** tab.
3. Turn on **Access your data for all websites** (`http://*/*`, `https://*/*`).

## Build from Source

Requirements: **Node.js 24 LTS** (or newer) and **npm**.

```bash
npm ci
npm run build
```

This produces the reproducible extension bundle in `dist/` (a self-contained IIFE `dist/content.js`, `dist/popup/`, `dist/icons/`, and `dist/manifest.json`, minified with esbuild with source maps disabled).

To also run the Mozilla linter and build the extension/source zip packages:

```bash
npm run lint:ext
npm run package
```

Output artifacts are written to `web-ext-artifacts/`:

- `space-snap-scroll-<version>.zip` — built extension package
- `space-snap-scroll-<version>-source.zip` — clean source archive from committed `HEAD` (`git archive`)

## Development

```bash
npm install          # Install dependencies
npm run dev          # Watch mode build (unminified) -> dist/
npm run build        # Production build -> dist/
npm run typecheck    # TypeScript check (tsc --noEmit)
npm run lint         # ESLint check
npm test             # Run Vitest + jsdom unit tests
npm run lint:ext     # Build and run web-ext lint on dist/
npm run package      # Version check, build, web-ext lint, and zip packaging
```

- **Target runtime**: Firefox / Zen Browser (`gecko.strict_min_version: "140.0"`, Manifest V3).

## Releasing

Releases are published to AMO (listed channel) and GitHub Releases by pushing a `vX.Y.Z` tag.

1. **One-time setup**: create API credentials at the [AMO Developer Hub](https://addons.mozilla.org/developers/addon/api/key/) (*Tools → Manage API Keys*), then store them as repository secrets:

   ```bash
   gh secret set AMO_JWT_ISSUER
   gh secret set AMO_JWT_SECRET
   ```

   (paste each value when prompted; never commit them).
2. **Bump the version** in both `package.json` and `public/manifest.json` (they must match), then commit.
3. **Tag and push** (the tag must equal the version with a `v` prefix):

   ```bash
   git tag vX.Y.Z
   git push origin master vX.Y.Z
   ```

4. The `Release` workflow verifies, packages (`npm run package -- --expect-version X.Y.Z`), submits the build plus source zip to AMO with `amo-metadata.json`, and creates a GitHub Release with both zips. The AMO listing then waits for Mozilla review (`--approval-timeout 0`, the workflow does not block on it).

### Troubleshooting

- **Version already exists on AMO / AMO rejects the submission**: AMO never accepts a duplicate version. Bump the version, commit, and tag again.
- **Version mismatch**: the workflow stops before signing if the tag, `package.json` and `manifest.json` versions differ.
- **Metadata rejected on the first submission** (e.g. category or license): fix `amo-metadata.json`, then delete and recreate the tag:

  ```bash
  git tag -d vX.Y.Z
  git push origin :refs/tags/vX.Y.Z
  git tag vX.Y.Z
  git push origin vX.Y.Z
  ```

  If the failed run already created a GitHub Release, delete it first: `gh release delete vX.Y.Z --yes`.
- **Add-on ID** `space-snap-scroll@khoatadev` is permanent after the first AMO submission; never change it.

## License

MIT License — see [LICENSE](LICENSE).
