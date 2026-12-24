# Calculation pictures

Each result is drawn as equipment: service entrances, panels, transformers, motor circuits, pumps, taps and more. One file does the drawing for every platform: `portal/src/main/resources/static/worksheet-visuals.js`.

| Platform | How it gets the pictures |
| --- | --- |
| Web | 11 calculator pages load the file |
| iOS | Web calculators load it from the site. Offline calculators, industrial worksheets and circuit sizing use the bundled copy (`CalculationPicture.swift`) |
| Android | Same for web calculators. Bundled worksheets, circuit sizing, transformer sizing, fault current and industrial worksheets use the bundled copy (`CalculationPicture.kt`) |
| JavaFX | CEC sections, guided worksheets, circuit review, transformer sizing and industrial worksheets use the bundled copy (`CalculationPictureView.java`) |
| Windows (C#) | Packaged worksheets load the packaged copy |

## Rules

- A picture shows entered values and numbers the calculator reported. It never calculates a rating or a pass. The only arithmetic is lengths, the load voltage left after a reported drop, and the margin between two reported numbers.
- If an input changes, the picture is removed or marked out of date. This includes a server answer that arrives after the edit.
- Pictures are illustrations, not wiring diagrams, and are not a Code review.
- Under 560 pixels wide, a tall version with larger text is used.
- Native screens send `{kind, text, fields, data, body}` to `EWBVisuals.render`. The page has no network, file or account access.
- Changing the wording of a result can hide its picture. `portal/src/test/js/worksheet-visuals.test.cjs` checks sample wording and that every kind an app asks for exists. Update it with any wording change.

Not drawn: electrode geometry, unit conversions, bender calibration and record-keeping tools. Tools that already had their own drawing keep it.
