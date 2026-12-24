# Cross-platform parity

"Bundled" means the page ships inside the app and works offline after sign-in. "Hosted" means the app opens the same page from the portal and needs internet. A row says how a tool is delivered, not that it was tested on a device.

## Powerline and utility tools (2026-12-24)

| Platform | Delivery | Evidence | Not done |
| --- | --- | --- | --- |
| Web | Portal, also cached by the field-tools service worker | Unit and browser tests | Production check after release |
| Android (Play) | Bundled, in `PLAY_LOCAL_WEB_PATHS` and `playWorksheetAssets` | Bundle dependency check in CI | Physical device |
| Android (sideload) | Hosted | Shared directory | Bundling |
| iOS | Hosted, listed from the shared directory in its own category | Compile in CI | Simulator and device run, bundling |
| JavaFX | Hosted, listed from the shared directory | Build in CI | Opening each page by hand |
| Windows C# | Bundled, exact routes and assets | `verify-assets.cjs`, Windows CI | Installed-app check |

All five use the same `utility-math.js`, so there is one set of formulas and test values. The app stores update only after a release is approved.

## Whole catalog

- Web to Windows C#: every canonical web tool has a Windows route, enforced by `windows-client-preview/verify-assets.cjs`.
- Web to iOS, Android and JavaFX: tools are listed from the generated `tool-directory.json`, enforced by `scripts/validate-tool-navigation.cjs`. Many open as hosted pages.
- Android Play blocks tools that are not bundled. Compare `PLAY_LOCAL_WEB_PATHS` with the directory before claiming Android coverage.
