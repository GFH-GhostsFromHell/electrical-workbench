# Routes on a plan

The **Route** tab of `/plan-takeoff.html` plans conduit, BX, Teck or cable tray between two points, around marked obstructions and between floors. It is a field planning and coordination tool, not a substitute for approved engineered drawings. Everything runs on the device.

## Who can use it
Routes are **Tier 3 and up**, by the owner's decision on 2026-12-27 ("tier 3 for now"). Counting symbols, runs, the material list and circuits stay open to every signed-in account.

- The website gives the six `plan-route*` files only to accounts with the `PLAN_ROUTES` feature (`PlanRouteFilesController`). An administrator can turn it on or off for one account.
- Android and Windows bundle the files and refuse them below Tier 3, using the tier from the last sign-in, so routes also work offline. They do not see a one-account change made by an administrator.
- In a browser the route files are not kept for offline use, because that copy is shared by every account on the device.
- Without the files the tab says routes are part of Tier 3. Routes already on a plan are kept.
- The older measured-room planner stays Tier 4.

## What was there before
| Existing | Used as |
| --- | --- |
| `plan-takeoff*` symbol counting, legend, scale, BX and EMT runs, review gate | Host page. The review gate is unchanged |
| `drawing-read*` straightening, panel schedule reader | Straightening reused for wall photos. Schedules are still read at `/one-line.html?read=panel` |
| `cable-tray-math.js`, `one-line-takeoff.js` | Tray supports, conduit fill and areas |
| `one-line*` Panel Designer | Receives checked symbols as branch circuits |
| `installation-route*`, `BankRouteSearch` (Tier 4, one measured room, on the server) | Unchanged. It cannot run offline, use a drawing without a scale, or cross floors |
| `integrations/revit` and its unmerged branches | See `REVIT_FIELD_PLANNER_ROADMAP.md` |
| `integrations/ai-takeoff` | Still an unused command-line trial |

## Files
| File | Holds |
| --- | --- |
| `plan-route-engine.js` | Path search, risers, lengths, parts, circuits, wall photo, Revit input. No page code |
| `plan-route.js` | The tab, marking and drawing |
| `plan-route-3d.js`, `plan-route-pdf.js` | Optional 3D view, PDF |
| `plan-route-sample.js` | Made-up three-floor condo with a main electrical room, utility rooms, risers and rooftop units |
| `plan-route-walk.js` | Walking a route on site, with photos. Needs no drawing |
| `plan-circuits.js`, `one-line-plan.js` | Checked symbols as circuits, and putting them on a panel |

## How it works
1. A person marks ducts, beams, walls, keep-out areas, hallways and risers. **Nothing on the drawing is recognized as an obstruction by itself.**
2. The search runs across and along, on lines through the points and the edges of what was marked. Ducts and keep-outs are never crossed unless the route ends there. Walls and beams can be crossed at a cost. Hallways are favoured.
3. Up to five different routes are offered: along the hallway, shortest, fewest bends, fewest crossings. None is called best.
4. A change to a mark, the scale, a riser or the route's own settings makes it out of date. It cannot be exported or sent on until it is planned again. Hand-drawn routes are left alone, but are still checked against what is marked.
5. Floors join at risers with the same name. A riser can be kept for fire alarm only.
6. Fire alarm is always its own route. It is kept off other wiring by an entered distance, and side by side parts are reported.

Routes in or under the slab are not offered.

## Heights
A route runs at its own height, else the floor's, else 2.7 m. A duct, beam or keep-out area can be given its underside and top, above the floor.

- **Clear below or above:** with the clearance and half the thickness of the run, it is ignored.
- **In the way, with room to drop:** the route goes down before it and up after it, and the extra length counts. A change up to 0.6 m is one offset; a larger one is two square bends. Drops less than 1 m apart are joined.
- **No room:** below "lowest it may drop to" (2.1 m to start, an entered value, not a Code headroom) the area blocks the way and the warning gives the height.
- **No height entered:** as before. A duct blocks at every height and a beam is one offset.

Two routes far enough apart in height are not reported as close. The 3D view and the Revit input use the same heights.

## Teck
- **Diameter:** three-conductor 1000 V copper TECK90, nominal, from [Prysmian spec 8150](https://na.prysmian.com/sites/na.prysmian.com/files/media/products/TECK90%20SPEC%208150.pdf) (February 2025). Another cable is entered by its outside diameter.
- **Bend:** the inside radius starts at 7 times the diameter, which most makers state. CEC Rule 12-614 is reported as 6 times for low-voltage armoured cable ([Texcan](https://www.texcan.com/articles/technical-news/cable-bending-radius-for-power-control)). Not checked against the licensed Code text. The value can be changed. Shielded cable needs more.
- **Length:** each square corner is shortened to a quarter circle. When a straight part is too short for its bends, a warning says so and nothing is taken off.
- **Straps:** 1.5 m, and 0.3 m from each end, the same rule as the cable strap calculator (12-618). Connectors over 35 mm trade size may be strapped farther from the box; this is not worked out.
- Connector trade size, single-conductor cable, burial, tray fill and pulling tension are not worked out.

## Walkdowns
**Walk a route on site** works with or without a drawing. Each straight part has a way (straight on, left, right, back, up, down), a length, how it is known, a note and photos. Lengths can be typed as metres, centimetres, millimetres, feet or feet and inches.

- It is **measured** only when every part came from a laser or tape. One paced or guessed part makes the whole length "Partly paced or guessed". A walked length goes on a plan route only when it is all measured, and it does not disagree with the check.
- **Check it with one long measurement** compares a straight line from start to end with the one worked out from the parts. More than 2% or 0.15 m apart, whichever is larger, is reported.
- Turns are taken as square and level. A walkdown cannot show a slope or an odd angle.
- Walkdowns and photos stay on the device, in the `ewb-walkdowns` database. They are not synced or backed up. Photos are redrawn at up to 1600 px, which drops the place and time a camera stores in them. Up to 60 for each walkdown.
- Lasers are read by eye and typed. Bluetooth lasers, LiDAR scans and 360 pictures are not read.

## Where numbers come from
Every quantity carries one of these:

| Label | Meaning |
| --- | --- |
| Counted and checked | One box for each symbol a person checked |
| From a length measured on site | The person typed the length |
| Estimate from the scaled drawing | A real dimension set the scale |
| Estimate with assumed spacing or allowance | Also uses spacing, stock length, waste or height |
| Partly paced or guessed | A walkdown with at least one part that was not measured |
| From the sketch, no scale | Corners and connectors only |

A route without a scale, or between floors without heights, **has no length**. Its parts are listed apart and never reach a quote or project.

Support spacing starts from the same values as the conduit and cable strap calculators, enforced by a unit test, and carries their verification status. These are editable starting values with no Code basis: 0.1 m clearance, 0.3 m from fire alarm to other wiring, four 90° bends between pull boxes, 10% waste, rod length, tray span, and centre-to-centre distance. The starting centre distance comes from the inside area on file plus room for couplings; it is not a maker's dimension.

## Checked symbols to circuits
**Send runs to the Panel Designer** on the Runs tab makes each run a circuit. It is refused while any symbol on the runs is unchecked, or if a fire alarm or data symbol is on one. The list can be used once, expires after ten minutes and is checked again on arrival. Lengths go only when the page has a scale. Loads start from the designer's planning values, and the designer sizes the breaker and wire.

## Wall photos
**Straighten from a door or panel** uses four corners of something flat with a known width and height. Only things on that same wall are to scale. A square-on photo can use two points and one known length instead.

## Tests
`portal/src/test/js/plan-route.test.cjs`: worked by hand. `scripts/test-plan-route-browser.cjs`: the whole flow, the PDF read back, five sizes and four themes. `scripts/test-walkdown-browser.cjs`: a walkdown with photos, Teck and heights.

## Limits
- Not tried on real drawings. The marked-up condo plan was not in the repository or the owner's Downloads folder.
- Square corners only. Bent conduit is slightly shorter than shown. No saddles, kicks, pulling tension or box sizing.
- Heights of ducts and beams are typed in, never read from the drawing. A route is not planned over the top of something; it only passes when it already runs above.
- Structural capacity of strut, rod and anchors is not checked. Fire-stopping is not listed.
- Routes on phones and computers can open the same picture at different sizes. Saved plans stay on one device, so this does not arise yet.
- A riser is not checked for room.

## Apps
Web, Android and Windows carry the files. The iPhone app from `main` shows the hosted page.

The App Store edition packs them on `feature/plan-routes-ios`, made from `release/ios-remaining-tools`. **Merge that before the release branch next takes `main`**, or its plan and one-line pages will miss files; without `plan-circuits.js` and `one-line-plan.js`, **Send runs to the Panel Designer** cannot work. The parity check fails there until it is done. There the packed page loads the route files only when the app says `PLAN_ROUTES` is on, using the portal's answer from the last sign-in, so routes work offline and a one-account change is followed. With no answer they stay closed.

`scripts/test-platform-packages-browser.cjs` lets the website's shared offline copy, and nothing else, go without the six route files. It fails if that copy ever holds one, or if an app does not pack them.
