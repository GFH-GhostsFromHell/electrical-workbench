# Fuse and breaker type

Every tool that sizes a fuse or breaker shows its type beside the answer: the class or breaker type, a picture, the ratings to look for and what to check. It never changes the size. Engine: `fuse-math.js`. Panel, pictures and how each result is read: `device-viewer.js`.

It is no longer a tool of its own (owner decision, 2026-12-26). `/fuse-selector.html` still opens from saved links, but no list shows it. The saved shortcuts `calc-fuse-type` and `fuse-type` open motor protection.

**Status: unverified planning help.** No licensed 2024 Code book was used. Check every rule below against one before removing any warning.

## Rules used
| Point | Rule | Where it came from |
| --- | --- | --- |
| Interrupting rating at least the available fault current | 14-012 | IAEI Canada column; Eaton Bussmann handbook 10892 (2018 CE Code) |
| Class H up to 10 kA; CA, CB, CC, G, J, K, L, R, T, HRCI-MISC in its place; C and HRCII-MISC only with other overload protection | 14-212 | 2012 edition text and search excerpts of 2024 wording. Eaton handbook lists the same classes |
| Class C held to 85% of the largest fuse permitted | 14-212 | 2012 edition only. **Not confirmed for 2024** |
| Plug fuses 30 A or less, 125 V between conductors or 150 V to ground, non-interchangeable | 14-202, 14-204, 14-208 | IAEI Canada guide; 2024 excerpt for 14-204 and 14-208 |
| D (time-delay) and P (low-melting-point) marks; cycling loads over 50% | 14-200, 14-610 | Electrical Industry Canada guide, 26th edition |
| Motor sizes depend on fuse speed | Table 29 | IAEI Canada article. The table is not stored here |
| Instantaneous-trip breakers | 28-210 | Electrical Industry Canada guide, Section 28 |

Ontario amendments were not checked.

## Class data
Amp ranges, voltage and interrupting ratings: Mersen Canada fuse summary (AP 4), Eaton handbook 10892 and data sheets, Littelfuse class guide. Lengths and diameters: Mersen UL/CSA catalogue, Class R, J, T and L; Class G from the Bussmann SC sheet. Class CC uses the common 1.5 × 0.41 in size and was not re-checked. Class C, CF and plug fuses are drawn as shapes only, and the page says so. Makers may mark some fuses higher than the figures used, for example 300 kA; the lower class figure is used.

Example fuses are catalogue series names seen in those sources, not a stock check or an endorsement.

## App decisions, not Code
- The order of recommendation: current-limiting classes that keep wrong fuses out come first.
- The list of common breaker interrupting ratings.
- Class H, K5 and plug fuses are recommended only when the holder leaves nothing better.

- Time-delay fuses only for compressors (`cooling`) and motor feeders (`feeder`), because both draw a starting surge.
- The panel starts on a breaker at 240 V or less and on a fuse above that. Where the tool already chose one, only that one is shown.

## Where it shows
| Tool | Size used |
| --- | --- |
| Motor, motor group (the feeder and each motor), transformer (all worksheets), capacitor, welder, compressor, compressor group (the supply and each one), service | The size in the live answer (`calculators.html`) |
| Guided transformer and cooling; advanced motor feeder, transformer and nameplate check | The size in the result. A typed-in size is drawn only when the worksheet passes it |
| Guided motor tap, Section 14 tap, welder group, heater, lighting, starter selector, transformer from loads | The size in the Tap and disconnect panel |
| Circuit sizing, on the web and in the Android and iPhone screens | The entered breaker, once it fits the load and the wire |
| EV charger and hot tub | The sized two-pole breaker |
| One-line drawing | The selected fuse or breaker, and each panel circuit's breaker, with the drawing's supply and fault current |

Left out on purpose: DC motors and anything over 600 V (the data does not cover them), fire pumps (special rules), sizes that are not standard ratings, and tools that only take a breaker size without sizing it (panel balancing, existing service, grounding, guided ampacity). The native Android and iPhone power calculators give an unrounded upper limit, not a device size, so they have no picture.

## Assumptions the panel states
- No voltage in the tool: a 600 V device is shown.
- 240 V three-phase, or 481 to 600 V: shown for a supply with no neutral, so no slash-rated breaker is offered until the supply is chosen.
- No fault current: the interrupting rating is marked as not checked. Transformer worksheets fill in their own estimate at the transformer; the one-line uses its fault study.
