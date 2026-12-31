# Suggested parts

`suggested-parts.js` matches a worksheet's result to sizes a maker publishes, draws the part to scale and hands it to Find a Part. Used by `pull-box-calcs.html` (Suggested box) and `conduit-fill.html` (Conduit body). The same files run on the website, Android, iPhone and Windows.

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

## Conduit fill: how a conduit body is picked
1. The conduit must pass its fill check first. That arithmetic is unchanged.
2. The person says which way the conduit goes: LB, LL, LR, C or T.
3. **No. 6 AWG and smaller:** the listed body for that conduit size. The conduit fill sets the limit.
4. **No. 4 AWG and larger:** the smallest body whose maker's limit takes the wires. All wires are counted as the largest size, which is on the safe side. A larger body than the conduit is shown with the reducing bushings it needs. 450 kcmil is read as 500, because the chart has no 450 column.
5. Nothing is offered, and the reason is shown, for: a custom area, lead-sheathed cable, other raceway types, PVC bodies with No. 4 AWG and larger, and wires too large for the list (it points to the pull box tool).

Left and right are read with the cover facing you and the end opening up. They swap when the end opening points down, and the page says so.

| Data | Source, read 2026-12-31 |
|---|---|
| Wire limits | [Eaton wire fill chart](https://www.eaton.com/content/dam/eaton/products/conduit-cable-and-wire-management/crouse-hinds/other/industrial-fittings-wire-fill-chart.pdf) |
| Eaton Form 7, Form 8 and Mark 9 part numbers | [Eaton Form 7 catalogue page](https://www.eaton.com/content/dam/eaton/products/conduit-cable-and-wire-management/crouse-hinds/catalog-pages/crouse-hinds-form7-catalog-page.pdf) |
| IPEX Scepter PVC part numbers | [IPEX fittings brochure](https://ipexna.com/wp-content/uploads/2026/10/brochure-en-ipex-rigid-pvc-conduit-fittings.pdf) |

- A part has a wire limit only when it is in both Eaton documents. LB777, LL107B, LR107B, LL78A, LR78A, C68, C69 and LR989 are in the catalogue but not in the chart, so they are offered for small wires only.
- For a T, the smaller of the straight-through and side limits is used.
- Appleton's FM7 chart was used to check that the columns were read correctly. Ten patterns have the same largest wire. Others differ (for example, Eaton's 1-1/2 in LB takes No. 1 AWG and Appleton's No. 3), because each maker tests its own castings. **Never use one maker's limit for another maker's body.** 23 limits were read twice from Eaton's chart. **Provisional:** a person has not compared the whole list with the chart.
- The chart names no insulation type and cites the NEC for small wires. No CEC rule number is given for conduit bodies here. The limit marked on the body governs.

## Pictures
The drawing is our own, to scale, with the conduit entries on their walls. "See photos" opens a picture search for the exact part. The maker's photos are not copied into the app.

## Hand-off to Find a Part
`part-finder.html#part=&maker=&name=&size=&type=&from=`. After a `#`, because the Windows app opens a page only with a query it knows, and so the words stay off the server. Words are shown as text and used in searches, never run.

## Adding another tool
Add its line to `LINES` with a source page and read date, match on its result, and call `EWBParts.find()` for the hand-off. Never suggest a part the worksheet has not finished checking. Good next ones: wireway, lugs and connectors.

Fuses and breakers are in the shared fuse and breaker panel instead (`fuse-math.js`, `device-viewer.js`), because it already shows in every tool that sizes one. See [FUSE_BREAKER_TYPE.md](FUSE_BREAKER_TYPE.md).

Tests: `portal/src/test/js/suggested-parts.test.cjs`, `scripts/test-suggested-parts-browser.cjs`.
