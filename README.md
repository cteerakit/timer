# Floating Timer

A Chrome extension that shows a draggable floating countdown timer on any webpage. Press a keyboard shortcut or click the extension icon to toggle it on or off.

Built with [WXT](https://wxt.dev).

## Development

```bash
npm install
npm run dev
```

WXT opens Chrome with the extension loaded. Output is written to `.output/chrome-mv3/`.

## Build

```bash
npm run build
```

Load unpacked from `.output/chrome-mv3/` in `chrome://extensions`, or create a zip:

```bash
npm run zip
```

## Usage

- **Toggle timer:** Press `Ctrl+Shift+.` on any normal webpage
- **Change shortcut:** Click the extension icon to open settings, then use **Change shortcut**
- **Start / Pause / Reset:** Use the icon buttons in the floating panel
- **Edit duration:** Click the timer and type `M:SS` (e.g. `5:00`, `5:30`) when idle or paused — this also becomes your new default for reset and new tabs
- **Drag:** Grab the handle at the top of the panel to reposition it
- **Google Slides:** The timer stays on top during slideshow presentation

## Project structure

```
entrypoints/
  background.ts       # Service worker: shortcuts, injection, storage bridge
  timer.content.ts    # Runtime content script (floating host + iframe)
  overlay.html        # Timer UI (loaded in iframe)
  popup.html          # Extension popup (shortcut settings)
utils/                # Shared timer logic, storage client, constants
wxt.config.ts         # Manifest permissions, commands, action
```

## Privacy policy (Chrome Web Store)

A privacy policy for store submission is in [`docs/privacy-policy.html`](docs/privacy-policy.html).

To publish on GitHub Pages:

1. Push this repository to GitHub.
2. Go to **Settings → Pages**.
3. Set **Source** to **Deploy from a branch**, branch **main**, folder **/docs**.
4. Use this URL in the Chrome Web Store listing:

   `https://<your-username>.github.io/<repo-name>/privacy-policy.html`

## Known limitations

- The shortcut works only when Chrome is focused
- The timer cannot be injected on restricted pages (`chrome://`, Chrome Web Store, some PDF viewers)
- After a full page navigation, press the shortcut again to restore the timer (state is preserved per tab)
- Shortcut customization is done via Chrome's shortcuts UI
