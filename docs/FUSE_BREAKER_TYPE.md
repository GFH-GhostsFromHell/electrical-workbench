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

## Part numbers
The panel names a part to order, with a picture search and a link that opens it in Find a Part (`part-finder.html#...`, see [SUGGESTED_PARTS.md](SUGGESTED_PARTS.md)). Read 2026-12-31. **Provisional:** no person has compared the lists with the makers' tables.

| Part | Source |
| --- | --- |
| LPJ-SP, JKS, JJN, JJS, KRP-C-SP, LP-CC, KTK-R, TCF | [Eaton catalogue CA134001EN](https://www.eaton.com/content/dam/eaton/products/electrical-circuit-protection/bussmann-iec-low-voltage-fuses/eaton-bussmann-series-low-voltage-ul-fuses-and-fuse-holders-catalogue-ca134001en-en-us.pdf) |
| LPN-RK-SP, LPS-RK-SP, FRN-R, FRS-R, KTN-R, KTS-R | [Eaton full line catalogue 1007, section 1](https://www.eaton.com/content/dam/eaton/products/electrical-circuit-protection/fuses/bussmann-series-catalogs/bus-ele-cat-1007-flc-sec-01-lv-branch.pdf) |
| Eaton BR, BRH | [Eaton Canada catalogue CA003011EN, table 11](https://www.eaton.com/content/dam/eaton/products/low-voltage-power-distribution-controls-systems/load-centers/eaton-residential-light-commercial-distribution-products-catalogues-ca003011en-ca.pdf) |
| Schneider QO, QO-VH, Homeline | [Schneider Digest section 7, tables 7.1 and 7.27](https://www.cpesupply.com/ASSETS/DOCUMENTS/ITEMS/EN/Square_D_QO115_Catalog.pdf), a distributor's copy |
| Siemens Q, QH, QHH | [Siemens QP sheet](https://cache.industry.siemens.com/dl/files/240/109800240/att_1074574/v1/SIE_SS_QP_MiniBreaker.pdf) |

- Only a size in the maker's list is named. Gaps are real: Homeline has no three-pole, Eaton BR has no two-pole 110 A, Siemens lists no 35 A. Parts marked obsolete are left out.
- A fuse is named only when its class suits. Classes G, C, K5, H, plug fuses and fast-acting Class L have no part number here.
- A breaker needs the panel make, because it must be one the panel label lists. Nothing is named until it is picked. The choice is kept on the device (`ewb.breaker-panel.v1`).
- Breakers are named only for 15 to 125 A on 120, 120/240 and 120/208 V, because these are marked 120/240 V. A 240 V supply with no neutral gets none.
- With no fault current, the lowest rating made is shown with "Only where the fault current is 10 kA or less". With one, the lowest rating that covers it is used.
- Frame breakers, main breakers, tandem, quad and adjustable-trip breakers are not named. A one-line circuit drawn with one of those shows no part.

### GFCI and AFCI breakers
The person picks Standard, GFCI, AFCI, or AFCI and GFCI. The tool never says which one the Code needs. The hot tub worksheet starts on GFCI when its GFCI is in the house panel, and the one-line drawing passes the type set on the circuit.

- **GFCI** is Class A (5 or 6 mA, for people). The 30 mA equipment types (EP, EPD, QE) are not named, so they cannot be mistaken for it. **AFCI** is the combination type.
- The part named has a neutral wire (pigtail). Where the maker lists a plug-on neutral version of the same breaker, it is given too, for panels that take it.
- A maker that lists no such breaker gives a reason. A standard breaker is never offered in its place.
- Two-pole ones are marked 120/240 V, so none is named on 120/208 V. Schneider lists three-pole QO GFCI marked 208Y/120 V.
- Homeline's AFCI tables do not state an interrupting rating, so the page says that instead of assuming 10 kA.
- Schneider's 60 A QO-GFI (QO260GFI) is for two-wire loads only, so the QO-GF 60 A is named instead. Homeline GF breakers were marked "coming soon" and are left out.
- Siemens marks most 22 kA two-pole and all 65 kA GFCI and AFCI breakers as built to order, 8 to 10 weeks.
- Sources: Eaton CA003011EN tables 14, 16 and 18; Schneider Digest tables 7.8 to 7.11 and 7.29 to 7.31; [Siemens Speedfax section 1, page 1-43](https://cache.industry.siemens.com/dl/files/287/109983287/att_1316088/v1/SF-17-Sect-01-ALL-web.pdf). Read 2026-12-31.
- The phone apps' own circuit screens show the part number without links, because that page has no address.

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
