# Harmonics, High Current & Low Voltage (`power-quality.html`)

For a technician with a harmonic meter, clamp or voltmeter. Three modes: **Harmonics**, **High current** and **Low voltage**. Each reads the measurements entered, says what stands out, lists what was not entered, and gives steps to tick off. Files: `power-quality.html`, `.js`, `.css`. Works offline in every app and makes no network request.

A blank is never treated as zero. With no voltage THD the tool does not say harmonics are fine. Pictures show entered values and reported results only.

## Status
Arithmetic is tested. **Not independently reviewed, and not a CEC/OESC, IEEE or CSA compliance result.** The standards themselves were not read. These figures come from pages that reproduce them, read on 2026-12-25:

| Used for | Values | Source |
| --- | --- | --- |
| Voltage THD and single harmonic | 8 % and 5 % up to 1 kV; 5 % and 3 % to 69 kV | IEEE 519-2022, from [powerquality.blog](https://powerquality.blog/2023/06/01/power-quality-ieee-519-2022/) |
| Current TDD and single harmonics, 120 V to 69 kV | 5 to 20 % TDD by fault current ÷ demand current | The same page and [TransCoil](https://www.transcoil.com/?p=5456), which agree |
| 5 % voltage and 20 % current "look closer" levels | Warnings only | [Fluke](https://www.fluke.com/en-ie/learn/blog/power-quality/how-to-troubleshoot-harmonic-distortion-in-data-centers) |
| Voltage unbalance 1 % and 5 %, current unbalance 6 to 10 times, voltage ±10 % | Motor checks | NEMA MG 1, from [Pumps & Systems](https://www.pumpsandsystems.com/unbalanced-voltages-and-electric-motors) |
| Service entrance voltage ranges | 120/240, 120/208 and 347/600 V | CAN3-C235-83, from [Hydro Ottawa ECG0008](https://static.hydroottawa.com/documents/specifications/ECG0008.pdf). A later C235 exists and was not checked. No range is given for 480 V |
| 3 % and 5 % voltage drop | Guide | Rule 8-102, as already used by the full-path voltage drop tool |

The two IEEE 519 pages disagree on the limit for even harmonics (50 % or 25 % of the table), so the tool gives no pass or fail for them.

## The app's own screening values
Not from a standard: current more than 15 % above nameplate or normal is red; current unbalance over 10 %; neutral current beyond unbalance by more than 20 % of the highest phase; 2nd harmonic of 2 % or more; resonance within 10 % of the 5th, 7th, 11th or 13th; supply sag over 3 %; a measured drop more than 30 % and 1 V above the wire's own.

## Arithmetic
- Fundamental = RMS ÷ √(1 + THD²). Harmonic amps = fundamental × THD. Extra RMS = √(1 + THD²) − 1. % r is converted to % f first.
- TDD = harmonic amps ÷ maximum demand amps.
- Neutral from unbalance = √(A² + B² + C² − AB − BC − CA). The rest, by root sum of squares, is put down to triplen harmonics. This assumes similar power factor on each phase.
- K-factor = Σ(I²h²) ÷ ΣI², from the harmonics entered. Shown as "at least" when they do not add up to the THD.
- Resonance order = √(transformer kVA ÷ %Z ÷ kvar). The utility's impedance is left out.
- Wire drop uses the one-line drawing's ohms (`wireOhms`, 75 °C) and the full impedance, so it is the most the wire should drop.

## Tests
`portal/src/test/js/power-quality.test.cjs`, `scripts/test-utility-tools-browser.cjs`, `scripts/test-print-browser.cjs`.
