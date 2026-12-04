# Releasing

Releases are published to AMO (listed channel) and GitHub Releases by pushing a `vX.Y.Z` tag.

## Packaging locally

```bash
npm run lint:ext   # build + web-ext lint
npm run package    # version check, build, lint, zip (optional: -- --expect-version X.Y.Z)
```

Artifacts are written to `web-ext-artifacts/`:

- `space-snap-scroll-<version>.zip` — built Firefox extension
- `space-snap-scroll-<version>-chromium.zip` — built Chromium extension
- `space-snap-scroll-<version>-source.zip` — source archive from committed `HEAD` (`git archive`)

## Release steps

1. **One-time setup**: create API credentials at the [AMO Developer Hub](https://addons.mozilla.org/developers/addon/api/key/) (*Tools → Manage API Keys*) and store them as repository secrets (paste each value when prompted; never commit them):

   ```bash
   gh secret set AMO_JWT_ISSUER
   gh secret set AMO_JWT_SECRET
   ```

2. **Bump the version** in both `package.json` and `public/manifest.json` (they must match), then commit.
3. **Tag and push** (the tag must equal the version with a `v` prefix):

   ```bash
   git tag vX.Y.Z
   git push origin master vX.Y.Z
   ```

4. The `Release` workflow verifies, packages (`npm run package -- --expect-version X.Y.Z`), submits the Firefox build plus source zip to AMO with `amo-metadata.json`, and creates a GitHub Release with all three zips. It does not wait for Mozilla review (`--approval-timeout 0`).
5. Chrome Web Store publishing is manual and optional — upload `space-snap-scroll-<version>-chromium.zip` in the Chrome Web Store Developer Dashboard if desired.

## Troubleshooting

- **Version already exists on AMO**: AMO never accepts a duplicate version. Bump the version, commit, and tag again.
- **Version mismatch**: the workflow stops before signing if the tag, `package.json` and `manifest.json` versions differ.
- **Metadata rejected on first submission** (e.g. category or license): fix `amo-metadata.json`, then recreate the tag:

  ```bash
  git tag -d vX.Y.Z
  git push origin :refs/tags/vX.Y.Z
  git tag vX.Y.Z
  git push origin vX.Y.Z
  ```

  If the failed run already created a GitHub Release, delete it first: `gh release delete vX.Y.Z --yes`.
- **Add-on ID** `space-snap-scroll@khoatadev` is permanent after the first AMO submission; never change it.
