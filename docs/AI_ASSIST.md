# AI Assist in the calculators

Inputs inside a closed `<details>` are skipped, unless it has `data-assist`. Then AI Assist can use them, and opens the fold when it fills one.

One helper, the same in every calculator: `ai-assist.js` (panel), `ai-assist-engine.js` (language, no page code) and `ai-assist-tools.js` (tool list made by `scripts/generate-tool-directory.cjs`).

## What it does
1. Reads the inputs, units, limits and results on the open page (`EWBAssistPage.context()`).
2. Turns ordinary words into proposed inputs, with unit conversion: "75 kVA from 600 V, feeding 120/208 V", "make the feeder aluminum", "increase the load by 10%".
3. Asks when a value fits more than one input. Lists what it could not place, what is already set and what is still blank.
4. Changes nothing until the person presses **Fill in**. Then it fills the real inputs and presses the calculator's own button. **Undo** puts them back.
5. Shows the calculator's own results and warnings. It never works out a result.
6. Offers a better or related tool and carries the words there. They stay on the device for up to five minutes.

It works offline and sends nothing. It is a set of language rules, not a live model, and the panel says so.

The button is in the page's header, at a place marked `data-ai-assist`, or in a slim row at the top. It never floats over an input.

## Live model
- **Website:** if the person's own ChatGPT account is connected with plan use, a button sends this page's inputs and results. The answer is shown as text; `SET:` lines are checked against the real inputs and still wait for a yes. This needs an OpenAI-issued website client (`OPENAI_CHATGPT_CLIENT_ID`) with plan sharing, which is not set up as of 2026-12-25.
- **Everywhere else:** the button copies the same text so it can be pasted into any assistant.
- `OpenAiElectricalAssistantProvider` stays unwired. A paid service needs the owner's budget approval.
- Never sent: names, projects, notes, serial numbers, passwords or other text boxes.

## Adding a calculator
Add `<script src="/ai-assist.js" defer></script>` before `</body>`. Give inputs labels with units in brackets, and put results in an `<output>` or an element whose id or class says result, answer or summary. `ai-assist.test.cjs` fails until a catalogue page has it or gives a reason not to. Package the three files in every app.

## Not covered
- One-line drawing, the lightning tracker, inspections, timesheets, field records, news and the troubleshooting guide: reasons are in the test.
- Statements a person must verify ("I verified…") are never ticked from words.
- Native Android and iPhone screens that are not web pages, the hosted Engineering Power, system designer and Revit pages, and signed-in pages that only exist online.
- Jurisdiction, Code edition and references are only what the page itself shows.
- The JavaFX app: it is being retired. It carries the files, because it refuses to open a page with a missing one, but the helper stays off.
- Following a job through several calculators in one go. Drawing takeoffs stay in [the takeoff roadmap](AI_DEVELOPMENT_ROADMAP.md).

## Tests
`portal/src/test/js/ai-assist.test.cjs`, and `scripts/test-ai-assist-browser.cjs`, which opens every calculator, checks nothing changes before a yes, and compares a filled-in answer with typing by hand.
