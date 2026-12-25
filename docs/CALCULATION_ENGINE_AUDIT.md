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

Course worksheet answers now kept as parity cases: five dry-type transformers (100/90, 70/60, 100/90, 70/60, 225/200 A), capacitors (60 and 300 A) and the four-motor feeder (200 A).

## Open: needs the licensed Code

| Question | Why it is open |
| --- | --- |
| Detailed multiple-motor feeder | For 77, 41, 22 and 11 A it gives 175 A. The course worksheet gives 200 A. The tool adds the other motors to the largest **standard** branch device (125 + 74 = 199). The worksheet adds them to the **calculated** limit (134.75 + 74 = 208.75). Rule 28-204 decides. Not changed; the tool is the lower of the two |
| Refrigeration overload | One tool uses 115%. Others use 140% for a relay and 125% for other devices. Not changed; 115% is the strictest |
| Simple multiple-motor starting allowance | The allowance is also added to feeder ampacity. Confirm it belongs only in the protective device |
| Simple welder route | Rounds up. The welder worksheet rounds down. No page uses the simple route |
| Tap minimum | Uses one-third of the source device. Confirm whether the Code measures from the larger conductor instead |
| Taps other than one-third, 7.5 m | Not evaluated. The tool says so |
| Fire pump | Applies 125% to the jockey pump as well as the fire pump |

## Not started

- The 15 course PDFs were not available, so page and question references and the remaining answers are not recorded.
- Transformer-to-panel workflow, group welder feeders, fire alarm segment loads and temperature, service demand, neutral, raceway and box-fill data, and AI Assist on every calculator.
- Shared engine for every platform. The server and offline engines are still two copies held together by `calculator-parity.json`.

## Tests

`guided-voltage-drop.test.cjs` runs the code of both guided pages against hand-worked answers. `OfflineCalculatorParityTest` and `offline-calculators.test.cjs` hold the server and offline engines to the same answers.
