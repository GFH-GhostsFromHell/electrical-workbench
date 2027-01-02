# Calculation verification register

Written by `node scripts/calculation-register.cjs`, which runs the shipped code. Do not edit by hand.

Scope: CSA C22.1:24 with the 2024 Ontario amendments. **No entry was compared with a licensed copy of the Code.**

| Status | Meaning | Count |
| --- | --- | --- |
| PASS | The arithmetic matches a hand-worked answer, and the rule was compared with text published by ESA, CSA, IAEI or a provincial authority, or uses no rule | 25 |
| UNVERIFIED | The arithmetic matches, but the rule or table rests on course keys, study guides or typed values | 34 |
| FAIL | The app’s answer is wrong | 0 |

Sources, fixes and open questions: [CEC2024_CALCULATION_AUDIT_20261227.md](CEC2024_CALCULATION_AUDIT_20261227.md). Table rows: [CEC2024_TABLE_VERIFICATION_REGISTER.json](CEC2024_TABLE_VERIFICATION_REGISTER.json).

## Voltage drop

### Circuit sizing — PASS

| | |
| --- | --- |
| Rule or table | 8-102, 8-104 |
| Formula and units | VD = 2 (1φ) or √3 (3φ) × K × I × L × 3.2808 ÷ cmil. K in Ω·cmil/ft, L in metres |
| Assumptions | Resistance only. K = 12.9 copper, 21.2 aluminum. One segment |
| Worked example | 40 A, 120 V, 30 m, No. 8 copper (the reported unit error gave 1.88 V) |
| Expected | volts 6.15, percent 5.13, longestM 17.55 |
| Actual | volts 6.152, percent 5.127, longestM 17.554 |
| Rule checked against | Published text: Ohm’s law; ESA Bulletin 8-6-5 for the 3% limit |
| Platforms | Web and Windows (shared page), Android (Kotlin), iPhone (Swift) |
| Still open | No reactance, so large wire in steel conduit drops more than shown |

### Guided conductor and voltage drop — PASS

| | |
| --- | --- |
| Rule or table | 8-102 |
| Formula and units | First size that passes ampacity and voltage drop |
| Assumptions | 75 °C planning sizes |
| Worked example | 40 A, 120 V, 30 m, 3%, copper |
| Expected | sizeAwg 4, volts 2.43 |
| Actual | sizeAwg 4, volts 2.43 |
| Rule checked against | Published text: Ohm’s law |
| Platforms | Web, Android, iPhone (shared page); Windows has its own page, held to the same cases |
| Still open | Planning sizes are not compared with Tables 2 and 4 |

### Table D3 and K factor — PASS

| | |
| --- | --- |
| Rule or table | Table D3 is not stored |
| Formula and units | Solves the voltage-drop equation for length, cmil, K or volts |
| Assumptions | K method, not a Table D3 lookup |
| Worked example | 40 A, 120 V, 30 m, 16 510 cmil |
| Expected | volts 6.152 |
| Actual | volts 6.152 |
| Rule checked against | Published text: Ohm’s law |
| Platforms | Web, Android, iPhone (shared page); Windows has its own page, held to the same cases |
| Still open | Table D3 values and its notes need a licensed copy |

### Full-path voltage drop — PASS

| | |
| --- | --- |
| Rule or table | 8-102 |
| Formula and units | Sum of each segment’s percent; 3% each, 5% in total |
| Assumptions | One voltage base |
| Worked example | 30 m at 40 A and 2.07 Ω/km on 120 V |
| Expected | percent 4.14 |
| Actual | percent 4.14 |
| Rule checked against | Published text: ESA Bulletin 8-6-5 |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Exceptions to 8-102 are not worked out |


## Ampacity

### Termination temperature and correction — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 4-004, 4-006; Tables 1 to 5C |
| Formula and units | Table ampacity × ambient × grouping |
| Assumptions | Terminal column entered, no factor over 1 |
| Worked example | 55 A at 60 °C, 0.82 ambient, 0.80 grouping |
| Expected | amps 36.08 |
| Actual | amps 36.08 |
| Rule checked against | Not confirmed: Factors are typed in |
| Platforms | Web and Windows (shared page), Android (Kotlin), iPhone (Swift) |
| Still open | No row of Tables 1 to 4, 5A or 5C was compared with a licensed copy |

### Guided ampacity and branch limits — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 14-104, Table 13 |
| Formula and units | Smallest size that carries the load and suits the breaker |
| Assumptions | Next listed device above the wire is allowed; 15/20/30 A small copper, 15/25 A small aluminum |
| Worked example | 16 A load on a 100 A breaker, aluminum (was No. 12, now No. 1) |
| Expected | sizeAwg 1 |
| Actual | sizeAwg 1 |
| Rule checked against | Not confirmed: 14-104 as summarized by IAEI |
| Platforms | Web, Android, iPhone (shared page); Windows has its own page |
| Still open | Planning sizes and the small aluminum limits need a licensed copy |

### Continuous load limit — PASS

| | |
| --- | --- |
| Rule or table | 8-104 |
| Formula and units | Lower of device × marking and wire × 80% (70% for single wires in air) |
| Assumptions | Corrected ampacity entered |
| Worked example | 100 A device marked 80%, 100 A single wires |
| Expected | amps 70 |
| Actual | amps 70 |
| Rule checked against | Published text: IAEI Magazine, 8-104(5) and (6) |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |

### Unmarked terminal temperature — PASS

| | |
| --- | --- |
| Rule or table | 4-006 |
| Formula and units | 100 A or less: 60 °C. Over 100 A: 75 °C |
| Assumptions | Low-voltage equipment |
| Worked example | 100 A unmarked |
| Expected | celsius 60 |
| Actual | celsius 60 |
| Rule checked against | Published text: IAEI Magazine on Rule 4-006 |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |


## Service and feeder

### House — PASS

| | |
| --- | --- |
| Rule or table | 8-200, 8-110 |
| Formula and units | 5000 W + 1000 W per extra 90 m² + range + heat + cooling + EV + 25% of other loads; 24 kW least at 80 m² |
| Assumptions | Basement at 75%; heating and cooling interlocked |
| Worked example | The bulletin’s 140 m² house with a 32 A charger |
| Expected | watts 26055, amps 108.56 |
| Actual | watts 26055, amps 108.56 |
| Rule checked against | Published text: ESA Bulletin 8-3-16 |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |

### Apartment, identical suites — PASS

| | |
| --- | --- |
| Rule or table | Ontario 8-202(3) |
| Formula and units | Suites at 100, 65, 65, 40, 40, 25% × 15, 10%; heat, cooling and EV apart; common loads at 75% |
| Assumptions | Suite figures already factored |
| Worked example | 12 suites of 90 m² with 12 kW ranges, 18 kW common, 208 V 3φ |
| Expected | watts 66850, amps 185.56 |
| Actual | watts 66850, amps 185.56 |
| Rule checked against | Published text: Ontario amendments, items 34 to 36 |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | The 60 A least size for one suite is not shown |

### Apartment, suites that differ — PASS

| | |
| --- | --- |
| Rule or table | Ontario 8-202(3) |
| Formula and units | Largest first, same factors |
| Assumptions | Each suite’s demand entered |
| Worked example | 12, 10.5 and 8 kW at 208 V 3φ |
| Expected | amps 66.69 |
| Actual | amps 66.69 |
| Rule checked against | Published text: Ontario amendments, items 34 to 36 |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |

### School — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 8-204, 62-118 |
| Formula and units | 50 W/m² classrooms, 10 W/m² rest, plus loads; 75% to 900 m², 50% beyond; heat at 75% |
| Assumptions | Balance spread evenly by area |
| Worked example | 1500 m² with 800 m² of classrooms, 28 kW other, 20 kW heat, 600 V 3φ |
| Expected | watts 63750, amps 61.34 |
| Actual | watts 63750, amps 61.34 |
| Rule checked against | Course keys: Owner’s typed course keys |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Factors need a licensed copy |

### Hospital — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 8-206, 62-118 |
| Formula and units | 20 W/m² + 100 W/m² high-intensity, plus loads; 80% to 900 m², 65% beyond; heat at 75% |
| Assumptions | Balance spread evenly by area |
| Worked example | 1300 m² with 275 m² high-intensity, 85 kW other, 110 kW heat, 600 V 3φ |
| Expected | watts 186907.69, amps 179.85 |
| Actual | watts 186907.69, amps 179.85 |
| Rule checked against | Course keys: Owner’s typed course keys |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Factors need a licensed copy |

### Hotel, motel, dormitory up to 900 m² — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 8-208, 62-118 |
| Formula and units | 20 W/m² plus loads, at 80%; heat at 75% |
| Assumptions | Up to 900 m² only |
| Worked example | 800 m² with 6 kW of ballroom lighting, 208 V 3φ |
| Expected | watts 17600, amps 48.85 |
| Actual | watts 17600, amps 48.85 |
| Rule checked against | Study guides: An Ontario exam key and the owner’s hotel sheet |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | The factor above 900 m² is not confirmed, so larger hotels are refused |

### Industrial and other — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 8-210, Table 14 |
| Formula and units | Area × W/m² × factor + motors + special + EV + heat + cooling |
| Assumptions | First 10 kW of heat at 100%, the rest at 75% |
| Worked example | 1000 m² at 25 W/m², 50 kW motors, 20 kW heat, 600 V 3φ |
| Expected | watts 92500, amps 89.01 |
| Actual | watts 92500, amps 89.01 |
| Rule checked against | Not confirmed: Table 14 values are typed in |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Heating is counted higher than in schools and hospitals. Which one applies here is open; this way is the safer one |

### Own demand factors — UNVERIFIED

| | |
| --- | --- |
| Rule or table | Section 8 |
| Formula and units | Sum of load × factor |
| Assumptions | A factor of 0 is refused |
| Worked example | 100 kVA and 50 kVA at 100%, 600 V 3φ |
| Expected | amps 144.34 |
| Actual | amps 144.34 |
| Rule checked against | Not confirmed: Factors are typed in |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |


## Existing load

### 12-month utility demand — PASS

| | |
| --- | --- |
| Rule or table | 8-106(8) |
| Formula and units | Highest hourly kWh × 1000 × 1.25 ÷ 240 |
| Assumptions | Ontario house on 120/240 V, 12 full months of hourly readings |
| Worked example | The bulletin’s 9.99 kWh peak |
| Expected | amps 52.03 |
| Actual | amps 52.031 |
| Rule checked against | Published text: ESA Bulletin 8-3-16 |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Houses only. A commercial demand-meter reading is typed in as amps |

### Timing the meter — PASS

| | |
| --- | --- |
| Rule or table | None |
| Formula and units | Wh per turn × turns × 3600 ÷ seconds |
| Assumptions | A short reading, never the maximum demand |
| Worked example | 7.2 Wh, 1 turn, 8.4 s |
| Expected | watts 3085.71 |
| Actual | watts 3085.714 |
| Rule checked against | Published text: Meter constant arithmetic |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |

### Room on a service — PASS

| | |
| --- | --- |
| Rule or table | 8-106, 8-500 |
| Formula and units | Limit − (existing + added) |
| Assumptions | Demand basis confirmed by the user |
| Worked example | 80 A existing, 30 A added, 200 A limit |
| Expected | amps 90 |
| Actual | amps 90 |
| Rule checked against | Published text: Ontario amendments, 8-106(10) and (11) |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |


## Neutral

### Neutral size — PASS

| | |
| --- | --- |
| Rule or table | 4-018 |
| Formula and units | Largest load from neutral to any one line. 70% on the linear part over 200 A |
| Assumptions | No reduction for discharge lighting or non-linear load |
| Worked example | 80, 55 and 30 A (was 43.3 A). The BC bulletin’s 400 A with 50 A of discharge lighting gives 355 A |
| Expected | plainA 80, bulletinA 355, operatingA 43.3 |
| Actual | plainA 80, bulletinA 355, operatingA 43.3 |
| Rule checked against | Published text: Technical Safety BC IB-EL 2016-06; ESA Bulletin 4-3-11 |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | The least size in 10-210 and Table 16 is named, not worked out |


## Transformers

### Full-load current — PASS

| | |
| --- | --- |
| Rule or table | None |
| Formula and units | kVA × 1000 ÷ (√3 × V) |
| Assumptions | Balanced |
| Worked example | 75 kVA, 600 V to 208 V, 3φ |
| Expected | primaryA 72.17, secondaryA 208.18 |
| Actual | primaryA 72.17, secondaryA 208.18 |
| Rule checked against | Published text: kVA arithmetic |
| Platforms | Web and Windows (shared page), Android (Kotlin), iPhone (Swift) |

### Dry type, 750 V or less — PASS

| | |
| --- | --- |
| Rule or table | 26-254, 26-256 |
| Formula and units | 125% of primary, next size up allowed. Wire at 125%, or the device if larger, through the ratio |
| Assumptions | Primary device only |
| Worked example | 225 kVA at 600 V: 216.5 A. And the magazine’s 100 A device at 600/208 V |
| Expected | limitA 270.63, maximumA 300, secondaryWireA 288.46 |
| Actual | limitA 270.63, maximumA 300, secondaryWireA 288.46 |
| Rule checked against | Published text: IAEI Magazine, C22.1-24 text of 26-250, 26-254, 26-256 |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |

### Smallest, suggested and largest device — PASS

| | |
| --- | --- |
| Rule or table | 26-254 |
| Formula and units | Smallest carries full load. Suggested is within 125%. Largest is the rule limit |
| Assumptions | The Code gives no smallest size |
| Worked example | 75 kVA dry, 600 V |
| Expected | smallestA 80, suggestedA 90, largestA 100 |
| Actual | smallestA 80, suggestedA 90, largestA 100 |
| Rule checked against | Published text: IAEI Magazine, C22.1-24 text of 26-250, 26-254, 26-256 |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Inrush is shown as a check, not tested against a device curve |

### Dry type with secondary protection — PASS

| | |
| --- | --- |
| Rule or table | 26-254(2) |
| Formula and units | Primary up to 300%, secondary up to 125%, both not above |
| Assumptions | 750 V or less |
| Worked example | 50 kVA, 600 V to 208 V, 3φ |
| Expected | primaryA 125, secondaryA 150 |
| Actual | primaryA 125, secondaryA 150 |
| Rule checked against | Published text: IAEI Magazine, C22.1-24 text of 26-250, 26-254, 26-256 |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |

### Liquid-filled, 750 V or less — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 26-252 |
| Formula and units | 150%, next size up. Under 9 A 167%, under 2 A 300%, not above |
| Assumptions | Not dry type |
| Worked example | 10 kVA at 240 V 1φ: 62.5 A |
| Expected | limitA 62.5, largestA 70 |
| Actual | limitA 62.5, largestA 70 |
| Rule checked against | Study guides: A CEC 2024 exam guide only |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Confirm every percentage in 26-252 in a licensed copy |

### Over 750 V — PASS

| | |
| --- | --- |
| Rule or table | 26-250 |
| Formula and units | Fuse 150%, next size up. Breaker 300%, not above |
| Assumptions | 750 V stays the dividing line in C22.1:24. CSA’s change to 1000 V starts with the 27th edition |
| Worked example | 200 kVA, 4160 V to 600 V |
| Expected | fuseA 45, breakerA 80 |
| Actual | fuseA 45, breakerA 80 |
| Rule checked against | Published text: IAEI Magazine, C22.1-24 text of 26-250, 26-254, 26-256 |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Table 50, for transformers with secondary protection, is not built in |

### Fault current at the terminals — PASS

| | |
| --- | --- |
| Rule or table | None |
| Formula and units | Full-load current ÷ impedance |
| Assumptions | Unlimited supply |
| Worked example | 75 kVA, 208 V, 3% |
| Expected | amps 6939 |
| Actual | amps 6939.31 |
| Rule checked against | Published text: Impedance arithmetic |
| Platforms | Web and Windows (shared page), Android (Kotlin), iPhone (Swift) |
| Still open | Not an interrupting-rating study |

### Transformer size from its loads — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 8-104 |
| Formula and units | kW ÷ power factor × demand × 125% if continuous, + spare, then the next common kVA |
| Assumptions | Common sizes, not a Code list |
| Worked example | 40 kW at 0.9, continuous, 20% spare, 600 V to 208 V 3φ |
| Expected | needKva 66.67, kva 75, secondaryA 208.18 |
| Actual | needKva 66.667, kva 75, secondaryA 208.179 |
| Rule checked against | Not confirmed: Load arithmetic; the 125% and demand percentages are typed or ticked |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Demand percentages are not checked against Section 8 |


## Motors

### AC motor branch circuit — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 28-106, 28-200, Table 29, 28-306 |
| Formula and units | Wire 125%. Time-delay fuse 175%, breaker 250%, fast fuse 300%, not above. If it will not start: 225%, 400/300%, 400/300% |
| Assumptions | Full-voltage start; least size 15 A |
| Worked example | 34 A, time-delay fuse, service factor 1.15 |
| Expected | wireA 42.5, smallestA 35, usualA 50, largestA 70, overloadA 42.5 |
| Actual | wireA 42.5, smallestA 35, usualA 50, largestA 70, overloadA 42.5 |
| Rule checked against | Course keys: Owner’s typed course keys; the will-not-start limits match IAEI Magazine’s text of 28-200(4) |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | The 125% wire, normal device and 125% or 115% overload figures come from the course keys. Tables 44 and 45 are not stored, so the current is typed in |

### Breaker limit when a motor will not start — PASS

| | |
| --- | --- |
| Rule or table | 28-200(4) |
| Formula and units | 400% up to a 100 A breaker, 300% above |
| Assumptions | None beyond the formula |
| Worked example | 30 A motor on a breaker |
| Expected | usualA 70, largestA 100 |
| Actual | usualA 70, largestA 100 |
| Rule checked against | Published text: IAEI Magazine, text of 28-200(4) and 28-204 |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |

### DC motor — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 28-200, Table 29 |
| Formula and units | 150%, not above |
| Assumptions | None beyond the formula |
| Worked example | 40 A |
| Expected | usualA 60 |
| Actual | usualA 60 |
| Rule checked against | Course keys: Owner’s typed course keys |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | The magnetic-only limits of 250% and 200% are not confirmed |

### Several motors on a feeder — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 28-108, 28-204(1) |
| Formula and units | Wire: 125% of the largest + the rest. Device: highest calculated branch limit + the other motors |
| Assumptions | Motors only |
| Worked example | 77, 41, 22 and 11 A on time-delay fuses |
| Expected | wireA 170.25, limitA 208.75, usualA 200 |
| Actual | wireA 170.25, limitA 208.75, usualA 200 |
| Rule checked against | Course keys: Owner’s typed course keys; the device method matches IAEI Magazine’s text of 28-204(1) |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | The 28-108 wire rule needs a licensed copy. Demand factors under 28-108(3) are not applied |

### Motors that start together — PASS

| | |
| --- | --- |
| Rule or table | 28-204(2) |
| Formula and units | One motor of their total current + the others, held to 300% of the feeder ampacity |
| Assumptions | Different device limits: the lowest is used |
| Worked example | 40 and 40 A together, 10 A running |
| Expected | usualA 110, largestA 150 |
| Actual | usualA 110, largestA 150 |
| Rule checked against | Published text: IAEI Magazine, text of 28-200(4) and 28-204 |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |

### Motor tap — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 28-110(2) |
| Formula and units | 3 m in metal: motor wire. 7.5 m protected: at least one-third of the feeder |
| Assumptions | None beyond the formula |
| Worked example | 42 A motor, 125 A feeder, 5 m |
| Expected | amps 52.5 |
| Actual | amps 52.5 |
| Rule checked against | Course keys: Owner’s typed course keys |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Rule text needs a licensed copy |

### Compressor — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 28-704 to 28-710 |
| Formula and units | Wire 125% of RLA. Device 50% of locked rotor, 65% if it will not start |
| Assumptions | Blank locked rotor is 6 × RLA |
| Worked example | 28 A RLA |
| Expected | wireA 35, usualA 80, largestA 100 |
| Actual | wireA 35, usualA 80, largestA 100 |
| Rule checked against | Course keys: Owner’s typed course keys |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Rule text needs a licensed copy |

### Several compressors — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 28-204, 28-706, 28-714 |
| Formula and units | Wire: 125% of the largest + the rest. Device: highest branch size + the others |
| Assumptions | None beyond the formula |
| Worked example | 28 and 18 A RLA |
| Expected | wireA 53, usualA 90 |
| Actual | wireA 53, usualA 90 |
| Rule checked against | Course keys: Owner’s typed course keys |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Adds to the rounded branch size, so it can come out one size lower than the motor method |


## Drives and starters

### Starter, soft starter and drive choice — UNVERIFIED

| | |
| --- | --- |
| Rule or table | Section 28; manufacturer data |
| Formula and units | Catalogue current × derating must reach motor current |
| Assumptions | No wire or fuse is sized |
| Worked example | 15 A motor, 18 A drive at 80% |
| Expected | amps 14.4, passes 0 |
| Actual | amps 14.4, passes 0 |
| Rule checked against | Not confirmed: Nameplate comparison only |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Supply wire and protection for drives and soft starters are not worked out. Use the drive’s input current and instructions |


## Welders

### One welder — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 42-006, 42-008, 42-014, 42-016 |
| Formula and units | Wire: current × duty factor. Device: 200% arc, 300% resistance |
| Assumptions | Duty factor picked from the worksheet list |
| Worked example | 30 kVA at 600 V, 60% duty, 50 A wire |
| Expected | wireA 39, largestA 100 |
| Actual | wireA 39, largestA 100 |
| Rule checked against | Course keys: Owner’s typed course keys |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Tables 42A to 42C need a licensed copy. If even 15 A is over the limit, no size is shown |

### Several arc welders — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 42-006(2) |
| Formula and units | 100, 100, 85, 70, then 60% |
| Assumptions | Arc welders only |
| Worked example | 25, 63, 33, 25 and 42 A from the course sheet |
| Expected | wireA 81.95, usualA 175 |
| Actual | wireA 81.95, usualA 175 |
| Rule checked against | Course keys: Owner’s typed course keys |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | No group method for resistance welders |


## Capacitors

### Capacitor bank — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 26-208, 26-210, 26-214 |
| Formula and units | Wire and switch 135%, device up to 250% |
| Assumptions | None beyond the formula |
| Worked example | 25 kvar at 600 V 3φ |
| Expected | currentA 24.06, wireA 32.48, largestA 60 |
| Actual | currentA 24.06, wireA 32.48, largestA 60 |
| Rule checked against | Course keys: Owner’s typed course keys |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Capacitors on the load side of a motor starter are not covered |

### Power-factor correction — PASS

| | |
| --- | --- |
| Rule or table | None |
| Formula and units | kW × (tan θ1 − tan θ2) |
| Assumptions | No harmonics |
| Worked example | 100 kW from 0.75 to 0.95 |
| Expected | kvar 55.32 |
| Actual | kvar 55.32 |
| Rule checked against | Published text: Power triangle |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |


## Fire pumps

### Fire pump supply wire — PASS

| | |
| --- | --- |
| Rule or table | 32-200 |
| Formula and units | 125% of pump + jockey pump + auxiliary loads |
| Assumptions | None beyond the formula |
| Worked example | 100 A pump, 5 A jockey, 20 A auxiliary (one page gave 151.25 A) |
| Expected | guidedA 156.25, sectionA 156.3 |
| Actual | guidedA 156.25, sectionA 156.3 |
| Rule checked against | Published text: IAEI Magazine, text of 32-200 |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | The published text is from earlier editions. Breaker setting is shown, not judged |


## Grounding and bonding

### Current to take to Table 16 — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 10-616 |
| Formula and units | Device ÷ parallel groups, or wire ampacity |
| Assumptions | Table 16 is not stored |
| Worked example | 400 A device, 2 groups |
| Expected | amps 200 |
| Actual | amps 200 |
| Rule checked against | Not confirmed: Reviewed in an earlier pass; not repeated |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Needs a licensed copy |

### Service grounding conductor — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 10-114 |
| Formula and units | No. 6 copper or No. 4 aluminum |
| Assumptions | None beyond the formula |
| Worked example | Copper |
| Expected | awg 6 |
| Actual | awg 6 |
| Rule checked against | Not confirmed: Secondary sources |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Needs a licensed copy |

### Ground rod resistance — PASS

| | |
| --- | --- |
| Rule or table | None |
| Formula and units | ρ ÷ 2πL × (ln(8L ÷ d) − 1) |
| Assumptions | Uniform soil |
| Worked example | 100 Ω·m, 3 m rod, 16 mm |
| Expected | ohms 33.49 |
| Actual | ohms 33.493 |
| Rule checked against | Published text: Dwight; IEEE 142 |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |


## Taps and panelboards

### Feeder tap — PASS

| | |
| --- | --- |
| Rule or table | 14-100(c) |
| Formula and units | At least one-third of the feeder wire, 7.5 m or less, one device at the end |
| Assumptions | Protected from damage |
| Worked example | 230 A feeder, 3 m tap of 100 A |
| Expected | amps 76.67, passes 1 |
| Actual | amps 76.67, passes 1 |
| Rule checked against | Published text: IAEI Magazine on Rule 14-100 |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Taps to a transformer, 14-100(f), are not checked |

### Splitter with mixed loads — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 14-100, 28-108, 42-006, 26-256 |
| Formula and units | Each group by its own rule, added together |
| Assumptions | All running at once |
| Worked example | 27 A motor and a 30 A continuous load |
| Expected | amps 71.25 |
| Actual | amps 71.25 |
| Rule checked against | Not confirmed: Owner’s typed course keys; mixed loads not confirmed |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | The main for a mix of motors, welders and other loads |

### Panel branch circuit — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 8-104, 14-104, 8-304 |
| Formula and units | Continuous load ÷ 0.8, next size up |
| Assumptions | 80%-marked breaker |
| Worked example | 16 A continuous, 120 V |
| Expected | breakerA 20 |
| Actual | breakerA 20 |
| Rule checked against | Not confirmed: Published summaries |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | The shared-neutral current shown is the vector sum of the loads entered. Size that wire from the largest single line (4-018) |

### Lighting circuits — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 8-104, 30-104 |
| Formula and units | Whole lights held to 80% of the breaker |
| Assumptions | Even spread over the phases |
| Worked example | 60 lights of 150 W at 0.9, 347 V, 15 A |
| Expected | circuits 3, amps 9.61 |
| Actual | circuits 3, amps 9.606 |
| Rule checked against | Not confirmed: Published summaries |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Largest breaker for the lampholder is not checked |


## Boxes and raceways

### Box fill, studs and hickeys — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 12-3034, Tables 22 and 23 |
| Formula and units | Wires + 1 per connector pair + 1 per stud + 1 per hickey + 2 per device |
| Assumptions | 24.6 mL for each No. 14 |
| Worked example | 4 No. 14, one receptacle, one stud, one hickey |
| Expected | ml 196.8 |
| Actual | ml 196.8 |
| Rule checked against | Course keys: Owner’s typed course keys |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Volumes per wire need a licensed copy |

### Raceway fill — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 12-910, Tables 8, 9, 10 |
| Formula and units | 53% for one, 31% for two, 40% for three or more |
| Assumptions | Listed wire and conduit areas |
| Worked example | 9 No. 12 (11.6 mm²) in 21 mm EMT (330 mm²) |
| Expected | percent 31.64, limit 40 |
| Actual | percent 31.636, limit 40 |
| Rule checked against | Course keys: Owner’s typed course keys |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Wire and conduit areas need a licensed copy |

### Pull box — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 12-3036 |
| Formula and units | Straight: 8 × largest. Angle and U: 6 × largest + the rest |
| Assumptions | No. 4 AWG and larger; trade sizes in mm |
| Worked example | Straight pull, 53 mm |
| Expected | mm 424 |
| Actual | mm 424 |
| Rule checked against | Not confirmed: Two native copies and the page agree |
| Platforms | Web and Windows (shared page), Android (Kotlin), iPhone (Swift) |
| Still open | Rule text needs a licensed copy |


## Underground

### Burial depth — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 12-012, Table 53 |
| Formula and units | Cover by wiring method and traffic |
| Assumptions | High voltage is over 1000 V AC or 1500 V DC |
| Worked example | Conduit under a driveway, 600 V |
| Expected | mm 600 |
| Actual | mm 600 |
| Rule checked against | Not confirmed: Nexans presentation of Table 53, read in an earlier pass |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Needs a licensed copy. No reduction for added protection |


## Cable tray and busbar

### Tray supports — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 12-2200; maker’s load tables |
| Formula and units | Supports = whole bays + 1 |
| Assumptions | Span is typed in |
| Worked example | 12 m at 3 m spans |
| Expected | supports 5 |
| Actual | supports 5 |
| Rule checked against | Not confirmed: Geometry only |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Tray load and cable ampacity in tray are not worked out |

### Flat busbar — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 4-036 |
| Formula and units | 1000 A/in² copper, 700 aluminum, 1200 A at most, up to 6.35 mm thick |
| Assumptions | One bare bar |
| Worked example | 100 × 6 mm copper |
| Expected | amps 930.23 |
| Actual | amps 930.233 |
| Rule checked against | Not confirmed: No source found in this audit |
| Platforms | Web, Android, Windows (same page), iPhone (Swift) |
| Still open | Densities, the 1200 A limit and the thickness all need a licensed copy |


## Other

### Standby generator load — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 14-612, 28-904 |
| Formula and units | Running amps × volts, + spare. Hardest start = everything running, with one motor at its locked-rotor amps |
| Assumptions | kVA added straight, and kW taken as kVA when no power factor is given. Both give the larger answer |
| Worked example | 240 V: 20 A of heat and a 16 A motor of 80 A locked rotor, 20% spare |
| Expected | needKw 10.37, startKva 24 |
| Actual | needKw 10.368, startKva 24 |
| Rule checked against | Not confirmed: Nameplate arithmetic |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Rule numbers and clearances need licensed copies |

### Vehicle charger or hot tub circuit — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 8-104, 14-104, Section 86 |
| Formula and units | Load × 1.25, next size up; wire to suit the breaker |
| Assumptions | 75 °C terminals, copper |
| Worked example | 32 A charger at 240 V, 10 m |
| Expected | breakerA 40, wireAwg 8 |
| Actual | breakerA 40, wireAwg 8 |
| Rule checked against | Not confirmed: Reviewed in an earlier pass; not repeated |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Wire ampacities need a licensed copy |

### Electric heating — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 62-114 |
| Formula and units | Watts ÷ (√3 × V), × 125% |
| Assumptions | Balanced |
| Worked example | 18 kW at 208 V 3φ |
| Expected | amps 49.96, withFactorA 62.45 |
| Actual | amps 49.96, withFactorA 62.45 |
| Rule checked against | Not confirmed: Factor is typed in |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Rule 62-114 limits are not applied |

### Conduit and cable supports — UNVERIFIED

| | |
| --- | --- |
| Rule or table | 12-560, 12-618, 12-1010, 12-1114 |
| Formula and units | First strap near the end, then even spacing |
| Assumptions | Straight run |
| Worked example | 10 m of 21 mm EMT |
| Expected | supports 7 |
| Actual | supports 7 |
| Rule checked against | Not confirmed: Not reviewed in this audit |
| Platforms | Web, Android, Windows (same page); iPhone (hosted page) |
| Still open | Needs a licensed copy |
