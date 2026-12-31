# Suggested parts

`suggested-parts.js` matches a worksheet's result to sizes a maker publishes, draws the part to scale and hands it to Find a Part. First used by `pull-box-calcs.html` (Suggested box). The same files run on the website, Android, iPhone and Windows.

## Pull box: how a box is picked
1. **Rule 12-3036 minimum**: the width, height and depth the worksheet already worked out. That arithmetic is unchanged.
2. **Room for fittings**: for each wall, the space the marking worksheet's own fitting estimates need, without its rounding (`fittingRoom()`).
3. A box is offered only when its inside size is at least the larger of the two on every side. The smallest box by volume comes first, then the next two.
4. "Where it goes" picks the box type. Type 3R is never turned on its side, because the drip shield has to stay on top.

No box is offered, and the reason is shown, when: entries are missing, a back-wall entry has no conductor outside diameter, the layout has not been confirmed, no listed size is big enough, or the job is a splice box (it also needs splice volume, which this worksheet does not work out).

## Data
| Choice | Line | Sizes | Source |
|---|---|---|---|
| Indoors, dry | CS, Type 1, screw cover | 45 | https://www.hammfg.com/electrical/products/commercial/cs |
| Outdoors, rain and snow | C3R ESCNK, Type 3R, screw cover | 10 | https://www.hammfg.com/electrical/products/commercial/c3rescnk |
| Hosed down, dusty or oily | HJ, Type 3R/4/12/13, clamped cover | 12 | https://www.hammfg.com/electrical/products/industrial/hj |
| Corrosive and wet | 1414 N4 SS, Type 4X, 304 stainless | 8 | https://www.hammfg.com/electrical/products/stainless/1414n4ss |

- Read from the maker's website on 2026-12-30. Only part numbers and sizes are recorded, not descriptions, prices or photos. **Provisional:** no second person has compared the list with the maker's tables.
- The tables do not say inside or outside. Sizes are taken as **outside**, and two thicknesses of steel are taken off (1.52 mm for 16 gauge, 1.9 mm for 14, 2.66 mm for 12). If they are inside sizes, the pick is on the safe side.
- One maker is listed because its full tables could be read. This is not an endorsement. Other makers can be added to `LINES`.

## What it does not check
Stock, price, the real inside size, the chosen fittings, the space between openings that carry the same conductors, conductor bending space at devices, and approval of the box for the location. The page asks the person to check these.

## Pictures
The drawing is our own, to scale, with the conduit entries on their walls. "See photos" opens a picture search for the exact part. The maker's photos are not copied into the app.

## Hand-off to Find a Part
`part-finder.html#part=&maker=&name=&size=&type=&from=`. After a `#`, because the Windows app opens a page only with a query it knows, and so the words stay off the server. Words are shown as text and used in searches, never run.

## Adding another tool
Add its line to `LINES` with a source page and read date, match on its result, and call `EWBParts.find()` for the hand-off. Never suggest a part the worksheet has not finished checking. Good next ones: conduit bodies, wireway, breakers and fuses, lugs and connectors.

Tests: `portal/src/test/js/suggested-parts.test.cjs`, `scripts/test-suggested-parts-browser.cjs`.
