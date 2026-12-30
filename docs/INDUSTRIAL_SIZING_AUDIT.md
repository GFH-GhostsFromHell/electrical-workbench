# Industrial sizing audit, 2026-12-28

One industrial system checked by hand through every calculator that sizes it: a 16 kV supply, three transformers, four motors, a panel and other loads. The test is `portal/src/test/js/industrial-sizing.test.cjs`; the screens are checked by `scripts/test-industrial-sizing-browser.cjs`. The owner's coursework is not in this repository.

**Status: planning estimate.** The licensed CSA C22.1:24 text was not available for this audit. Rules were read in the 2015 Ontario text, then compared with the published 2024 Ontario amendments (read in part) and IAEI Magazine articles on Rules 26-250 to 26-256 and 28-200 to 28-204. Nothing here changes a calculator to "verified".

## Provisional targets

| Target | Result | Notes |
| --- | --- | --- |
| Motor feeder ampacity 184.2 A | Agrees | 52 × 1.25 + 27 × 1.2 + 62 × 1.4 |
| Motor feeder device 225 A | Agrees | 156 + 27 + 62 = 245 A, standard size at or below. The 156 A is the calculated limit, not the 150 A fuse fitted |
| TX2 running load 146.53 kVA | Agrees | Nameplate currents. At this system's voltages the load flow gives about 150.3 kVA, just over a 150 kVA unit |
| TX3 load 54.72 kVA | Agrees | Plain sum. With power factor it is 54.55 kVA |
| TX1 connected load 513.02 kVA | Agrees as a plain sum | With power factor and phase it is about 511.9 kVA. The busiest phase needs about 546.5 kVA, because TX3 is single-phase |
| Faults 28.87, 5.77 and 12.50 kA | Agree for each transformer alone | On the system, TX2 and TX3 give less: the supply, TX1 and the wires are ahead of them. The app shows both figures |
| PVC growth 149.8 mm | Agrees | 45.72 m × 63 °C × 0.052 |

## Corrected

| Was | Now |
| --- | --- |
| Drawing: no service factor, so no overload setting | Overload at 125% from a service factor of 1.15, otherwise 115%. A blank is held to 115% and listed as missing |
| AC motor worksheet opened on the 125% overload | Opens on 115%, "less than 1.15 or unknown" |
| Room heat at a motor was not looked at | Warns over 30 °C without a correction factor, and gives the wire insulation temperature from the person's own Table 37 value |
| Fuse ahead of a transformer over 750 V had no size | Rule 26-250: 150%, next size up. A breaker there shows the 300% limit and no size, because its relay decides |
| Feeder to several transformers used the load rule only | Rule 26-256(1)(b): all rated primary currents + 25% of the largest |
| Nothing said when a primary device leaves the secondary wire unprotected | Warns with the device's size as seen from the secondary |
| Industrial example: breakers for M1 to M3 and a 1.25 factor for M2 | Fuses, and 1.2 for 15-minute duty. An older test had locked in 33.75 A and 185.55 A; the right values are 32.4 A and 184.2 A |
| No raceway growth calculator | On the drawing and the conduit fill page. 45 mm is when Rule 12-1118 asks for a joint. It is not how far a joint moves, so a count needs the maker's travel |
| Raceway fill stopped at 450 kcmil | A typed wire area works for any size |

## Checked, no change needed

Branch device rounding, group device rule, motors that start together, dry-type and liquid-filled limits at 750 V or less, secondary-device limits, voltage drop, series fault current with and without motors, phase balance and load carried upstream.

## Not settled

- Rule 26-256(4), the 2024 wire tables that replaced Tables 6 and 10, Table 50 and Rule 8-104(6) need the licensed 2024 text.
- Parallel wires underground need Tables D8 to D11 for their own layout. The app asks for that ampacity and does not work it out.
- Ampacity, heat correction, wire area, Table 37 and bonding sizes come from the person's own Code. Tables are not copied into the app.
- Main size: 700 A covers the calculated load. 800 A is a design choice.
- X/R of 3, wire impedance, unlimited supply and motor contribution are planning values. Use the utility's and makers' figures for equipment ratings.
