# Count symbols on a plan

`/plan-takeoff.html` counts receptacles, lights, switches and other symbols on a PDF, photo or screenshot, plans BX (AC90) or EMT runs between them, and sends the list to a quote or project. Everything runs on the device. No drawing, picture or count is uploaded, and no outside AI service is used.

## Files
| File | Holds |
| --- | --- |
| `plan-takeoff-engine.js` | Finding symbols, reading a legend, runs and material. No page code |
| `plan-takeoff.js`, `.css`, `.html` | The page |
| `pdf-reader*.js` | Mozilla PDF.js (Apache-2.0) at the version pinned in `portal/pom.xml`, made by `scripts/vendor-pdf-reader.cjs` |
| `scripts/plan-fixtures.cjs` | Made-up plans with a known answer |

## How it finds symbols
1. The page is drawn at up to 150 dots per inch and split into ink and paper. Photos are compared with the paper around each spot, so shadows do not count as ink.
2. A PDF with words: the legend is found and offered, with names. Anything else: the person taps a symbol, drags a box around it, or drags a box around the legend and types the names.
3. Every place is compared with that example, turned four ways. A quick line check finds candidates, then the shading of each one is compared.
4. Letter symbols (S, S3) in a PDF are matched as words. In a picture, letters inside room names are left out.
5. Where two kinds fit one place, the closer one wins. A weak or close match is still a draft candidate. Every detected symbol, even a strong match, stays dashed and marked with a question mark until explicitly reviewed. **Check them** steps through unchecked marks; the material list can jump to the next page with pending marks.
6. A correction made by hand stays when the page is counted again. A review is tied to the current label, kind and position; changes require review again. Earlier saved marks without a review snapshot also need to be checked.

It is example matching, not a trained model. It does not know what a symbol means, and it can miss symbols that are drawn over, drawn at another size (unless that option is on) or different from the example.

## Measured on made-up plans
Eleven kinds of symbol, many turned or against walls, with room names, doors, wiring arcs and look-alike shapes.

| Test | Result |
| --- | --- |
| Vector PDF, two pages | 171 of 171, every kind right |
| Clean pictures, 6 plans | 509 of 509 |
| Small screenshots at 70%, 3 plans | 251 of 251; 4 extra, all marked uncertain |
| Pictures with blur, slant, shadow and noise, 3 plans | 250 of 251; 6 extra, all marked uncertain |

Repeat the picture rows with `node scripts/measure-plan-symbols.cjs`. In these tests, nothing marked as certain was wrong. **These are not real drawings.** Real plans have more styles, clutter and overlap, so expect lower results until it has been tried on a set of real plans whose counts are known.

## Reviewed quantities and estimating
- The draft list/spreadsheet can include unchecked matches. A quote or project handoff requires explicit review of every existing marker across the pages, then confirmation of the marked-page scope. It does not establish that all rooms/pages or missed symbols were checked.
- A one-use local handoff expires after ten minutes. Earlier payloads without review evidence are refused. Imported quantity and route estimate rows do not set prices or labour: enter them explicitly before the quote can show a total.

## Runs and material
- The scale comes from two points and a real distance. It is never guessed from the page size or a printed scale note.
- Receptacles and junction boxes are joined separately from lights and switches. Data, alarm and equipment symbols are never joined to them.
- Length = across + along + rise and drop + slack at each end. Runs do not avoid ducts, beams or other trades; the Route tab does (`PLAN_ROUTES.md`). For one conduit run around obstacles, the website's conduit planner opens with the panel and device already placed (its own plan level still applies).
- Straps use the same count as the strap calculators and start from the same spacing: 1.5 m, with 0.3 m (BX) or 1 m (EMT) from each box. Heights, slack, waste, wires and devices on a run are starting values the user can change. They are not Code values.
- Not worked out for runs: boxes, covers, conduit bends, conduit size, voltage drop, circuit loading.

## Limits
- A phone takes longer: about 40 seconds for 11 kinds on a processor slowed five times. It can be stopped.
- HEIC photos and locked PDFs are refused with a reason. A page scanned sideways must be turned first.
- The last eight plans are kept on the device, not in the account.

## Tests
`portal/src/test/js/plan-takeoff.test.cjs` `portal/src/test/js/plan-takeoff-review.test.cjs` and `scripts/test-plan-takeoff-browser.cjs`.

`integrations/ai-takeoff/` was the earlier command-line trial. The app does not use it.

Photos, straightening and highlighted rooms: see `DRAWING_PHOTO_READING.md`.

