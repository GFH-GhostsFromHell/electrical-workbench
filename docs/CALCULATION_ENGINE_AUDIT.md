# Calculation engine audit

Started 2026-12-25. Arithmetic is tested. **Nothing here is a claim of CEC or OESC compliance.** The licensed Code text was not available to the reviewer. Rule limits come from published guidance and are marked "confirm".

## Fixed

| Calculator | Before | After | Basis | Platforms |
| --- | --- | --- | --- | --- |
| Guided voltage drop and Table D3/K | Metres used with a per-foot K of 12.9, so drop read 3.28 times low. 40 A, 120 V, 30 m: 1.88 V, #8 copper | 6.15 V on #8, 3.87 V on #6, 2.43 V on #4. Picks #4 for 3%. Aluminum starts at K 21.2 | Arithmetic. Matches the circuit sizing engine | Web, Android (bundled page), iOS (hosted page), Windows (its own page) |
| Guided voltage drop, no size fits | Named the largest size as the answer | Refuses and says why | Arithmetic | Web, Android, iOS. Windows already refused |
| Guided fire alarm | Wire started at 0.08 Ω/km | Starts at 8.3 Ω/km, about #14 copper. 1 A over 100 m: 1.66 V | Arithmetic | Shared guided page |
| MV and HV transformer primary | A fuse kept the breaker's 300%. 1 MVA, 27.6 kV: 70 A | Fuse starts at 150%, next standard size: 35 A. Breaker 300%, not above: 60 A. A higher factor shows a warning | Rule 26-250 as described by IAEI Magazine. Confirm | Server and offline engine |
| Tap | 50 m passed. Blank length counted as zero | PASS, FAIL or INCOMPLETE. Checks 7.5 m for the one-third path, needs length, downstream device and damage protection | Rule 14-100 as described by IAEI Magazine. Confirm | Server and offline engine |
| Power-factor capacitors | 165%, rounded up | Up to 250%, rounded down, the same as the capacitor worksheet | Course worksheets and a secondary source for Rule 26-210. Confirm | Server and offline engine |
| Simple multiple-motor feeder | Maximum rounded up. 77, 41, 22, 11 A: 225 A | Rounded down: 200 A | Course worksheet. Rule 28-204, confirm | Server and offline engine. No page uses this route |
| Detailed multiple-motor feeder | Added the other motors to the largest rounded branch device. 77, 41, 22, 11 A: 175 A | Adds them to the largest calculated branch limit: 208.75 A, so 200 A | Review 1, question 35; Multiple Motors worksheet | Server and offline engine |
| Simple multiple-motor starting allowance | Also raised the feeder wire ampacity | Changes the protective device only | Multiple Motors worksheet | Server and offline engine. No page uses this route |
| Refrigeration, default factor | 115% when no factor was sent | 125%. The page already sent 140% or 125% | Refrigeration worksheets | Server and offline engine |
| Non-fused disconnect | Picked from breaker sizes, such as 35 A | Picked from switch sizes, such as 60 A. The fusible switch size is shown too | Refrigeration and disconnect worksheets | Server and offline engine |
| Tap minimum | One-third of the source device | One-third of the feeder wire ampacity. INCOMPLETE without it | Tap worksheet | Server and offline engine |
| Motor and welder | Normal limit only | Also shows the most allowed if the motor will not start or the welder trips its device | Motor and welder worksheets | Server and offline engine |
| School, hospital and other services | Showed the plain load current. School example: 275 A | Also shows the size for an 80%-rated main: 343.75 A. Apartments add 25% to common and vehicle loads only. Houses add it to vehicle charging only | Section 8 key, questions 8, 22 to 29; Section 8 sheets | Server and offline engine |
| School and hospital heating | First 10 kW at 100%, the rest at 75% | All at 75%. Lowers the 60 kW example by 2.5 kW | Hospital sheets citing Rule 62-118(5)(b) | Server and offline engine |
| Box fill, deep device | Two wires plus 32 mL/cm | 32 mL/cm in place of the two wires, never less than them. 245 mL box, 3 cm timer: 5 No. 12, was 3 | Outlet Box Fill, question 16 | Shared page |
| Circuit sizing, single wires in free air | 125% at most. 72 A asked for a 90 A wire | New choice, continuous load only: load ÷ 0.70 on 80%-rated equipment, ÷ 0.85 on 100%-rated. 72 A asks for 102.9 A. The breaker is still checked at 125% or 100% | Section 8 key, questions 24 and 25; Review 2, question 34 | Web and Windows (shared page), Android, iOS |

## Course answer keys

The owner confirmed the typed keys as verified solutions. Handwritten pages are not treated as verified: each result was recalculated, and only answers that held up are used. Motor full-load currents looked up by hand (Tables 44, 45 and D2) could not be checked without the tables. The files are not stored here because this repository is public. Only the numbers are kept, with the worksheet and question.

Covered: transformers, capacitors, taps, motors, refrigeration, welders, houses, apartments, a school, hospitals, conductor correction factors, continuous-load wire sizes, raceway fill, box fill and bonding basis.

Checked by hand and left out because the printed answer does not follow from its own numbers:

| Source | Printed | Works out to |
| --- | --- | --- |
| Welder feeder total | 81 A | 81.95 A |
| Level 1 Review, box question 41 | 64 No. 10 wires | 63 |
| Section 8 sheet, Apartment 4 | 400 A service for 705 A, and heat counted once for 20 suites | More than 705 A |
| Section 8 sheet, first Hospital | 1200 A service for 613.5 A | Next listed size is 700 A |
| Motor handouts, hand-worked | 66 A gives 70 A; 56 A gives 60 A | 60 A and 50 A. The printed keys round down |
| Motor handouts, hand-worked | 68 A DC motor breaker at 250% | 150%, so 100 A |
| Motor handouts, hand-worked | 74.8 A at 225% written as 163.3 A | 168.3 A |
| Motor Assignment 1, question 11, hand-worked | No. 8 at 55 A | 50 A in the 75 °C column. The size is still right |
| Motor Assignment 1, question 19, hand-worked | 13.2 A at 115% written as 14.95 A | 15.18 A |
| Motor handouts, hand-worked | Overload at 115% for a 1.2 service factor motor | 125%, so 100 A |

## Open

| Question | Why it is open |
| --- | --- |
| Group of welders | The key uses 126 A for the largest welder although its own device is held to 70 A. The app matches the key |
| Free-air table values | The app holds only the conduit and cable sizes, so its suggested free-air size can be larger than needed. Table 1 or 3 values can be typed in |
| Hotels and motels | The sheet applies 80% to the whole non-heating load under Rule 8-208. There is no tool for it. The other-occupancy tool does not do this |
| Simple welder route | Rounds up. The welder worksheet rounds down. No page uses the simple route |
| Taps other than one-third, 7.5 m | Not evaluated. The tool says so |
| Fire pump | Applies 125% to the jockey pump as well as the fire pump |
| 2024 rule numbers and limits | Several keys follow earlier editions. Confirm in a licensed copy |

## Not started

- Heater circuit tool (Rule 62-114), hotel and motel service, motor full-load current lookup, capacitor on a motor circuit.
- Transformer-to-panel workflow, fire alarm segment loads and temperature, neutral, and AI Assist on every calculator.
- Shared engine for every platform. The server and offline engines are still two copies held together by `calculator-parity.json`.

## Tests

`guided-voltage-drop.test.cjs` runs the code of both guided pages against hand-worked answers. `course-worksheets.test.cjs` and `course-worksheet-sizing.test.cjs` hold the course answers. `OfflineCalculatorParityTest` and `offline-calculators.test.cjs` hold the server and offline engines to the same answers.
