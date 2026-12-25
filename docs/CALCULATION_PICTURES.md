# Calculation pictures

Each result is drawn as equipment: service entrances, panels, transformers, motor circuits, pumps, taps and more. One file does the drawing for every platform: `portal/src/main/resources/static/worksheet-visuals.js`.

| Platform | How it gets the pictures |
| --- | --- |
| Web | 12 calculator pages load the file |
| iOS | Web calculators load it from the site. Offline calculators, industrial worksheets and circuit sizing use the bundled copy (`CalculationPicture.swift`) |
| Android | Same for web calculators. Bundled worksheets, circuit sizing, transformer sizing, fault current and industrial worksheets use the bundled copy (`CalculationPicture.kt`) |
| JavaFX (retired 2026-12-24) | CEC sections, guided worksheets, circuit review, transformer sizing, bender calibration and industrial worksheets use the bundled copy (`CalculationPictureView.java`) |
| Windows (C#) | Packaged worksheets load the packaged copy |

## Rules

- A picture shows entered values and numbers the calculator reported. It never calculates a rating or a pass. The only arithmetic is lengths, the load voltage left after a reported drop, and the margin between two reported numbers.
- If an input changes, the picture is removed or marked out of date. Bender calibration answers as you type, so its picture is redrawn instead. This includes a server answer that arrives after the edit.
- Pictures are illustrations, not wiring diagrams, and are not a Code review.
- Under 560 pixels wide, a tall version with larger text is used.
- Native screens send `{kind, text, fields, data, body}` to `EWBVisuals.render`. The page has no network, file or account access.
- Changing the wording of a result can hide its picture. `portal/src/test/js/worksheet-visuals.test.cjs` checks sample wording and that every kind an app asks for exists. Update it with any wording change.

Not drawn: record-keeping tools. Unit conversions (`unit-conversions.js`) draws its own scale and circuit from the value entered and the answer. Tools that already had their own drawing keep it.

## Built into the apps, not loaded from the website

Every worksheet that draws a picture, `worksheet-visuals.js`, and the CEC arithmetic in `offline-calculators.js` ship inside each app. An installed app must be able to calculate and draw with no connection.

- `offline-calculators.js` mirrors the Java calculators. `calculator-parity.json` holds recorded server answers; `OfflineCalculatorParityTest` (Java) and `offline-calculators.test.cjs` (JavaScript) both have to match it, so the two cannot drift apart.
- Android direct download: packaged pages are shown at the portal address, so drafts and account projects still work when online. Google Play: packaged pages only.
- Windows and JavaFX: packaged pages and arithmetic. In JavaFX the project tools (`field-suite.html`) use the portal while it can be reached.
- The website itself still uses the server answer and falls back to the same arithmetic only when the connection is lost.
- Live by nature, so still online: sign-in, account records and sync, code news, power system analysis and the conduit route planner.

## Export and Print inside the apps

Page views in the Android, iPhone and JavaFX apps ignore file downloads and `window.print()`. `app-output.js` passes a worksheet's own Export and Print buttons to the device's save or share window and print window. Each app adds that file to its packaged pages; the website does not load it. Worksheets need no special code: use a link with `download` and a `blob:` address, and `window.print()`. Do not print through `window.open`.

- Android: `WorksheetFiles.kt`. iPhone: `WorksheetFileSharing.swift`. JavaFX: `WorksheetOutput.java`, which also shows alerts and questions. Windows does all of this itself.
- Files allowed: xlsx, xml, csv, json, svg, png, txt, pdf. A control that only makes sense in a browser gets `data-browser-only` and is hidden in the apps.
- Links to other websites open in the device's browser and keep the worksheet. The App Store and Google Play editions open only the reference sites the worksheets already link to (owner's decision, 2026-12-24): the list is in `app-output.js`, `WorksheetFiles.kt` and `AppStorePolicy.swift`, and `app-output.test.cjs` keeps them equal to the links. Never add a site that sells access to this app. Any other address is shown with a Copy button.
- Links to pages the Google Play and App Store editions do not hold (account records, code status, project pages) are hidden there. Dashboard and Find a Tool close the worksheet and show the app's own tool list. Each app sets `EWBPages` to the worksheets it packages before `app-output.js` runs, so a newly packaged worksheet needs no other change. The other apps can open those pages, so nothing is hidden in them.
- `scripts/test-app-output-browser.cjs` presses the real buttons and reference links with a stand-in for the device. The real print and save windows need a check on a phone.

## Printing

Every theme prints as dark ink on white. The rules are in the "PAPER" block of `workbench-themes.css`; the few worksheets without that file have their own print colours. Browsers leave out page backgrounds, so white text on a coloured tile needs `print-color-adjust: exact`. `scripts/test-print-browser.cjs` checks 35 worksheets in four themes.

A printout is a record, so every entered value prints. Buttons do not, except the chosen option of a set (`aria-pressed`, `aria-selected` or `.active`). An example hint in an empty field is hidden, because on paper it reads like an entry; a field with no label keeps it. Use `no-print` for a section that only makes sense on screen, and never hide `input`, `select`, `form` or `fieldset` in print. The same script checks this.

People also print without the worksheet's own button: the browser's menu, and Print and Save PDF in the Windows app. A page must never come out blank that way.

- A page with a separate report (circuit sizing, pull box marking) shows it only while its own button's class is on `body`. The next touch of the page removes the class. Do not use `afterprint` for this: a phone's print window lays the pages out again while it is open.
- The one-line drawing fills its sheet on `beforeprint`.
- `data-print-open` on a closed `details` opens it for printing. Use it where the section holds entries.
- `print-only` marks a line that shows only on paper, such as "No worksheet is open" on a menu.
