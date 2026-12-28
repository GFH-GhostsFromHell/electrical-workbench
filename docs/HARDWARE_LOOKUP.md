# Part Names & Pictures

`hardware-lookup.html` (`hardware-lookup.js`, `hardware-data.js`, `hardware-art.js`). Catalogue ID `hardware-lookup`.

For an electrician or apprentice who was asked for a part by a name they do not know. Type the name and see the part, its other names, what to look for, what it gets mixed up with, and what to ask before grabbing it.

Not the same as **Find a Part** (`part-finder`, #240), which starts from a part in your hand and reads its barcode or label. This one starts from a name. It links to the scanner by itself once that tool is in the catalogue.

## What it holds
- 160 parts in 13 groups, from boxes and fittings to panels and controls. Every part has a drawing with numbered points.
- Search reads site names, misspellings, sizes ("3/4", "1¼", "inch and a quarter"), ratings ("200 amp"), counts ("10 3/4 couplings") and lists ("LB, 4 square and a mud ring"). A name that fits several parts shows them all. A word it does not know is named on the page, not ignored.
- It works offline and stores nothing. What was typed is kept in the page address only.

## Pictures
Our own drawings, not photographs. Manufacturer photographs are copyrighted, and every picture has to be built into the apps for offline use. They show the shape, are not to scale, and use one light backing in every theme so material colours stay true.

## Where the facts came from (read 2026-12-27)
| In the tool | Source |
| --- | --- |
| EMT outside diameter and metric mark | ANSI C80.3 tube charts published by several makers |
| Rigid outside diameter | T&B imperial dimensions sheet, and pipe dimensions in general use |
| Knockout hole, 1/2 to 2-1/2 | NEMA Bulletin 71 and the NEMA terminal box table. Larger sizes were not in the sources read, so no hole size is shown |
| LL and LR | Electrical Contractor magazine: grip the short side like a pistol, and the side the cover is on names it |
| 1104 is a device box; utility box depths | ABB Iberville catalogue |

**Not checked against a source:** the other site names, the common sizes offered, and the "what to look for" notes are general trade knowledge. An electrician should read them through. Site names differ by region.

No Code rule, table or part number is given, and nothing is sized here. Links go to the tools that do that.

## Adding a part
Add one `add(...)` line in `hardware-data.js` and a drawing with the same id in `hardware-art.js`. `hardware-lookup.test.cjs` fails if either is missing, if a dot is off the picture, or if searching the name does not find it first.
