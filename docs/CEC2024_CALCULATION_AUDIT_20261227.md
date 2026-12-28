# CEC 2024 calculation audit, 2026-12-27

Scope: the calculators in the web, Android, iPhone and Windows (C#) apps, against CSA C22.1:24 and the Ontario amendments. JavaFX is retired and was not changed.

**No licensed copy of the Code was available.** Rules were compared with text and worked examples published by ESA, CSA, IAEI and Technical Safety BC, then with the course answers already recorded in [CALCULATION_ENGINE_AUDIT.md](CALCULATION_ENGINE_AUDIT.md). No NEC rule was used. Each calculator’s rule, formula, worked example and status is in [CALCULATION_VERIFICATION_REGISTER.md](CALCULATION_VERIFICATION_REGISTER.md).

## The reported voltage-drop error

Already fixed before this audit. 40 A, 120 V, 30 m, No. 8 copper, K 12.9 gives 6.15 V (5.13%) on every platform’s formula, and No. 4 for 3%. The old metres-as-feet slip gives 1.88 V. It is now a shared case that all platforms run.

## Confirmed and fixed

Each was reproduced on the unmodified code first.

| Calculator | Before | After | Basis | Platforms |
| --- | --- | --- | --- | --- |
| Neutral | Sized from the balanced current. 80, 55 and 30 A passed a 60 A neutral. Balanced non-linear 100 A passed a 1 A neutral | Largest load from neutral to any one line: 80 A. 70% over 200 A only on linear load, only when chosen | 4-018, Technical Safety BC IB-EL 2016-06, ESA Bulletin 4-3-11 | Web, Android, iPhone, Windows |
| Guided ampacity | Wire ignored the breaker. 16 A on a 100 A breaker: No. 8 copper or No. 12 aluminum, PASS | Wire is raised to suit the breaker, or REVIEW | 14-104. Aluminum small-wire limits unverified | Web, Android, iPhone, Windows’s own page |
| Fire pump | Two pages disagreed: 151.25 A and 156.3 A | 156.25 A on both: 125% of every load | 32-200, IAEI Magazine | All |
| Motor feeder, advanced page | Starting current was added to the feeder wire | Wire from running current. Device has its own check, capped at 300% of the feeder | 28-204, IAEI Magazine | All |
| Motors starting together | Typed allowance with no cap: 600 A device on a 100 A feeder | Tick the motors. Held to 300% of the feeder ampacity: 300 A | 28-204(2), IAEI Magazine | All, server |
| Transformer bonding, advanced page | 12.5% of secondary wire, a United States method | Removed | No Canadian rule found for it | All |
| Small transformers and capacitors | 15 A device shown over limits from 3.6 to 10.4 A | “None listed” | “Not exceeding” limits | All, server |
| U pull, pull box | Phones checked one wall only | Both walls use the two largest raceways | 12-3036, unverified | All |
| Busbar, iPhone | No 1200 A or thickness limit | Same limits as the web page | Parity. 4-036 unverified | iPhone |
| 3% per segment | Could fail exactly 3% through rounding | Exactly 3% passes | Arithmetic | All |
| Panel Designer, neutral rating | Compared with the balanced current: 60 A of one-pole load on every phase passed a 20 A neutral | Largest load on any one phase: 60 A. Panels below count the same way. Over 200 A, a rating that only fits with the 70% factor is a question, not a pass | 4-018, as above | Web, Android, Windows; iPhone once its branch takes these files |

Tested and not found: standard sizes missed through rounding.

## Added

- **Fuse & Breaker Range** (Section 26): smallest that carries full load, suggested, and most allowed, for dry or liquid-filled, 750 V or less or over, with or without secondary protection. The Code gives only the largest; the other two are named as the app’s own.
- The same three figures beside motor, motor group, dry transformer and capacitor answers.
- Hotels and motels up to 900 m². Larger ones are refused because the factor above 900 m² was not confirmed.
- “Checked” or “Unverified” beside results on the worksheets, the separate tool pages and the native Android and iPhone calculators, and the full list on the Code reference status page. The words come from the register, so they cannot drift apart.

## Tests

- `shared-calculation-cases.txt`: 30 cases run by JavaScript, Kotlin and Swift, and recomputed separately by `scripts/check-shared-calculation-cases.py`.
- `calculation-audit.test.cjs`: a regression for each fix.
- `scripts/calculation-register.cjs --check`: every worked example, run through the shipped code.
- `calculator-parity.json`: server and offline engines, 10 new cases.

## Not confirmed

| Item | State |
| --- | --- |
| Tables 1 to 4, 5A, 5C, 8 to 10, 13, 14, 16, 22, 23, 27, 29, 42, 44, 45, 50, 53, 68 and D3 | No row was compared with a licensed copy |
| 26-252, liquid-filled | One exam guide |
| Table 50, high voltage with secondary protection | Refused |
| 8-208 above 900 m² | Refused |
| 8-210 heating | First 10 kW at 100%, unlike schools and hospitals at 75%. The higher figure was kept |
| 28-204 with different device types starting together | Lowest factor used. The app’s choice |
| Compressor groups | Adds to the rounded branch size, so it can come out a size low |
| Resistance welder groups, magnetic-only breakers, soft starter and drive supply wire, capacitors on a motor circuit, fire pump protection, tray ampacity | Not worked out |
| Small welder protection | Corrected in worksheet server/offline engines: no listed device below their existing 15 A minimum (arc input under 7.5 A; resistance under 5 A). Splitter refuses, existing one-line flags the load. The older `welder` calculation, which only the server still offers, rounded up (36 A gave 80 A against a 72 A limit). It now gives the size at or below. Rule factors and Table 42 data remain unverified. |
| `philtech.ca` PDF cited in the older register | Not recognized as an authorized copy, and not used here. Entries that rest on it need another source |
| Worksheets on the owner’s computer | Not opened in this audit |

CSA raises the 750 V transformer limit to 1000 V in the 27th edition. 750 V stays right for C22.1:24.
