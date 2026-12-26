# Wire connector verification register

2026-12-01: New industrial workflow separates catalog references from combination candidates. Earlier 51 models have not been independently re-audited; no certification claim. UI identifies all as candidates requiring manufacturer/package verification. Do not merge for production before independent source audit, browser/mobile tests and CI.

- IDEAL P-5560 Rev 2023-08-29 pp. 9–10: direct-burial 60, 64, 66 subset; chart reviewed visually. Canadian product pages identify direct-burial applications; exact approval marking must be checked.
- IDEAL 65: conservative solid Al/Cu subset, no Al/Al. Manufacturer page identifies CSA certification; P-5560 p.10. Other combinations intentionally omitted.
- AlumiConn 95104: manufacturer Rev Q 06/23 sheet p.1–2 reviewed; 300 V, 3 ports, per-wire material/gauge torque, solid Al only. No wet use inferred. 
- Polaris IPL4-3: reference-only; product page heading/specifications and narrative differ (#12 versus #14); older catalogs also differ on torque. Current 2025 family instructions linked. No numeric torque recommendation made.
- ABB terminal, lug and split bolt references and WAGO ferrule link exact product pages. No inferred tool/die, voltage, current, strand class, main/tap or approval. Range screening is not compatibility approval. Larger than #1 AWG not modeled by the AWG filter; references with unknown range remain searchable without gauge.
- Pending: expanded manufacturer models and all applicable tool/die charts, larger conductor sizes, insulation diameter and receiving-terminal matching, product images, field/QA and release. User must verify manufacturer instructions and local requirements.

2026-12-09: Renamed to Wire Nut & Connector Sizing for software testing only. Catalog audit and field-use release approval remain outstanding.

## Visual workspace (2026-12-21; testing preview only)

- Keep the existing catalog, matcher, gauge range, product references,
  voltage/current conditions and limitations unchanged. No new manufacturer
  data or standard values. Existing independent audit/release gate remains.
- Split typical splice selection, industrial reference search and limited
  mixed-material check into separate tabs. Existing industrial anchor remains
  usable. The selected conditions remain visible in a concise editable
  disclosure. Click a gauge to add a wire; generic cross-sections distinguish
  solid, stranded, fine and unknown types and permit removal. Illustrations
  are schematic, not to scale or actual strand counts.
- Show one catalog candidate by default, with a selector and explicit Show
  all option; no candidate is recommended or approved. Existing exact model,
  voltage, current-status, port, strip, temperature and manufacturer links
  remain on the card. Catalog order and calculation logic unchanged.
- Existing JS regression suite passed locally. New browser CI compares
  exact candidate IDs with unchanged engine, tests add/remove, conditions,
  category, capacity, tabs/deep links, industrial and mixed checks, six widths
  in four themes and fixture-only network traffic. Web UI; Android bundled
  route eligibility unchanged, actual native devices/Windows/iOS not yet
  verified. Screenshots and independent catalogue verification required
  before field-use release.

- Follow-up screenshot review: separate Wires and Candidates screens, a live
  candidate-count action (including active type filter), visible connection
  context in results, restored readable wire-chip text in themed buttons.
  The same candidate order and filters are retained; warnings remain visible
  on both screens. Requests to switch screens never change conductor inputs.

## Package labels and redesigned page (2026-12-25; testing preview only)

- Owner photographed packages in a Canadian store on 2026-12-25. Read from the labels: C3, C4, C6 (Commercial
  Electric assortment, IDEAL Can-Twist lid chart), WT51, WT52 (IDEAL 30-5152R), WT54 (Commercial Electric
  1000 663 555), Can-Twist 007 packs, In-Sure 32/33/34 packs and 1/2 in strip length.
- Added models: C3, C4, C6, WT51, WT52, WT54. Smallest and largest combinations and strip lengths are from the
  photographed labels. The WT51/WT52 voltage and temperature are not on the photographed faces; they come from the
  IDEAL WingTwist sheet (all models: 600 V, 1000 V signs and luminaires, 105 °C, CSA C22.2 No. 188).
- New match status. "listed": exact combination on a chart or label. "range": label models only; every gauge is
  between the largest and smallest printed, two to six wires, and total nominal copper area is within the printed
  limits. Shown as "Within label range" and never as listed. This is a screening estimate, not a manufacturer listing.
  IDEAL Canada publishes the same C3/C4/C6 limits as areas (1.64 to 6.26, 3.74 to 9.42, 4.25 to 15.78 mm²); calculated
  areas agree within 0.03 mm². Models with a full chart, including 007, are never widened by range.
- The IDEAL WingTwist sheet has a combination chart, but its columns could not be assigned to models with certainty.
  It was not used. Adding it would turn many "range" results into "listed".
- Not read from the photos because glare or size made them unreliable: the 40-piece assortment sizes, shelf-sign
  charts, most packages in the wide shelf photo. Shelf prices were left out on purpose.
- Page: wires and connectors on one screen, side by side from 900 px. New Guide tab with label limits, strip lengths
  and install steps from the packages. Same conditions, exclusions and limitations as before. Earlier chart entries unchanged.
- Shared page: website, Android and Windows use it directly. The iPhone App Store edition packs it from the portal
  folder on its release branch, so it needs that branch updated and built.
- Outstanding: independent catalog audit, physical phones and tablets, field-use release approval.
