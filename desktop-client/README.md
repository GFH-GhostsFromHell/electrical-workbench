# JavaFX desktop app (retired)

The owner retired this app on 2026-12-24. The Windows app in `windows-client-preview/` replaces it.

- No new features, tools or parity work here. Fix only something that harms people who still have it installed.
- Its last release shows a notice with a link to the new app. The link is `/api/public/releases/windows/download` on the portal.
- Installed copies ask `/api/public/releases/desktop` for updates. Keep that address, the `client-v*` tags and the last release, or those copies report update errors.
- Saved records sync through the account and open in the new app. Favourites and the colour theme do not move. Its local files stay in `.electrical-workbench` in the user's folder.
- A change under `src/` or to `pom.xml` that reaches `main` publishes another release. Nothing else does.
