# Building and publishing

```bash
npm ci
npm run build
npm test
```

`npm run build` writes one zip per store to `dist/`. The version comes from `manifest.json`.

| Edition | How it shows sites | Source |
| --- | --- | --- |
| Chrome (also Edge, Brave, Arc) | Frames in the side panel, or in a separate window | repository root |
| Firefox | The sidebar loads the site itself | `lite/` plus shared files |
| Safari | One reused companion window | `lite/` plus shared files |

Firefox and Safari do not reuse the Chrome panel on purpose. That panel removes
framing and Content-Security-Policy headers, which Mozilla's add-on policies
forbid, and Safari has no side panel for extensions.

`npm run test:firefox` drives the built add-on in a real Firefox; see the top of
`tests/firefox-smoke.js` for what it needs.

## Chrome Web Store

1. Open the developer dashboard with the account that owns the listing.
2. Upload `ai-sidekick-chrome-<version>.zip`.
3. Copy the texts and permission reasons from `STORE_LISTING.md`.
4. In the privacy tab, declare "Website content" (see `STORE_LISTING.md`).
5. Link a hosted copy of `PRIVACY_POLICY.md` and submit.

## Firefox Add-ons

1. Sign in at addons.mozilla.org and choose Submit a New Add-on.
2. Upload `ai-sidekick-firefox-<version>.zip`. No separate source upload is
   needed: nothing is minified or bundled.
3. The manifest declares the `websiteContent` data type, because a summary
   passes page text to the chosen AI. Firefox shows this when installing.
4. The add-on ID in `lite/manifest.firefox.json` is permanent after the first upload.

## Safari

Needs a paid Apple Developer Program membership, but not a Mac.

1. In App Store Connect, create an app record (macOS, iOS or both).
2. Under Users and Access > Xcode Cloud > Safari Web Extension Packager, upload
   `ai-sidekick-safari-<version>.zip`.
3. Try the build through TestFlight, then submit it for review.
