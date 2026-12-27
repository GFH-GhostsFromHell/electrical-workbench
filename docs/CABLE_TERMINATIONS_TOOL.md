# Cable Terminations & Glands

Draft, 2026-12-27. `/cable-terminations.html`, catalogue ID `cable-terminations`. Arithmetic in `cable-termination-math.js`, page and drawings in `cable-terminations.js`, run by the shared `utility-tools.js`. A link can open one job with `?task=`.

| Task | Answers |
| --- | --- |
| `pick` | Cold shrink, heat shrink, slip-on, hand-taped or elbow, and why |
| `marks` | Where to cut the jacket, shield, semi-con and insulation, from the end of the wire |
| `field` | What a stress cone or stress control tube does, with the stress in the cable |
| `taped` | Layers, finished diameter and tape length for a hand-taped cone |
| `shield` | Joining a ground braid to tape, wire, corrugated or three-core shields |
| `ends` | Voltage at the open end with one end grounded, or shield current with both grounded |
| `fault` | Whether the copper shield can carry the ground fault |
| `ct` | Whether a window ground fault CT sees the fault for each way of grounding the shield |
| `gland` | Gland type by cable and location, and whether the measured cable fits its printed range |
| `plate` | Steel, aluminum, stainless or insulating entry plate for single conductors |
| `layout` | Gland holes on a plate, to scale |
| `lug` | Wire, lug and pad metals, plating, joint compound and washers |

## Where the numbers come from

- **229 mm kit length, and 6, 13 and 19 mm aluminum lug growth; order of work for the braid, spring and mastic:** 3M instruction 78-8117-0566-0 for QT-III 769x-S-4 kits. The three-core braid order is from 3M 7600-T-3G and 7600-S-3G sheets. The figures apply to those kits only.
- **Other starting lengths, gland ranges and plate sizes:** made-up examples. The page says so. No gland or kit catalogue is included.
- **Over 200 A: common non-ferrous or insulating plate of at least 6 mm, and non-ferrous hardware. Over 425 A: sheath current, 70% derating or isolating one end.** Rule 4-008 (2005 articles call part of it 12-3024 or 12-3022). Taken from an IAEI Canadian article, cable makers' handbooks and public quotations. **Not compared with a licensed 2024 copy.**
- **Shield voltage and current:** two-dimensional induction between balanced conductors and their shields. The triangle result equals the published EPRI/ICEA formula and the flat result equals the separate published outer and middle cable formulas, both in the tests.
- **25 V:** a common planning figure, editable. Not presented as a Code limit.
- **Shield fault current:** the ICEA copper short-circuit equation. **Tape area:** the usual effective area for overlapped helical tape. Both written from general engineering knowledge and checked by hand, not against a purchased copy of ICEA P-32-382 or P-45-482.
- **Shield ground through the CT:** Okonite Tech 10 and switchgear and GE relay manuals.
- **Lug metals:** makers' markings and product pages (AL9CU tin-plated lugs, Belleville stacks).

## Not covered, or still to review

- Kit, gland and lug part numbers. Hazardous-location gland selection: the page only says what must be decided.
- Ampacity with both ends grounded, transposed or cross-bonded shields, surge arresters, fault-time shield voltage.
- Clearance and creepage, BIL, hipot, VLF and partial discharge testing.
- Splices, and cable above 46 kV.
- A qualified person must review the wording and limits before release. Licensed check needed for Rules 4-008, 12-3022, 36-100 and 36-104.
