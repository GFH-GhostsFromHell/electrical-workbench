# Calculation engine

Each calculator is also a module. People open calculators one at a time. The one-line drawing, workflows and AI can run many of them together, with the same answers.

| File | What it holds |
| --- | --- |
| `calc-engine.js` | The registry and the solver. No formula, page code, network or storage |
| `calc-modules.js` | The modules, each calling an existing calculator, and the jobs |
| `complete-circuit.html`, `.js` | The jobs as one page: Complete Circuit. `#load`, `#motor` and `#transformer` open a job |

## Jobs so far
`load-circuit` (a load from a panel) and `motor-circuit` (a motor from a panel, or with a new feeder and transformer). Plan a job links to all three. The separate Lighting Designer is also exposed as a programmatic `lighting-layout` job, not as a Complete Circuit mode.

## Modules so far
| Module | Calls |
| --- | --- |
| `motor-branch` | `offline-calculators.js`, motor |
| `wire-size` | `splitter-planner.js`, wire |
| `wire-voltage-drop` | `circuit-review-math.js` |
| `motor-feeder` | `offline-calculators.js`, multi-motor-detailed |
| `transformer-size` | `transformer-loads.js` |
| `transformer-protection` | `offline-calculators.js`, transformer |
| `feeder-device` | Compares two limits already worked out |
| `motor-fault` | `one-line-engine.js`, on a small drawing it builds |
| `load-branch` | `splitter-planner.js`, equipment |
| `raceway-fill` | `one-line-takeoff.js`, run |
| `load-fault` | `one-line-engine.js`, on a small drawing it builds |
| `lighting-branch-layout` | `lighting-control-math.js`, branchPlan |

All twelve are marked unverified against the licensed Code. The other calculators are not modules yet.

## Rules
- A blank required input is never zero. The step says what it needs and later steps wait.
- A value used without being entered is listed as an assumption with its reason.
- Units must match before a job can run. Loops, missing modules and unknown inputs are refused.
- When an input changes, only the steps that depend on it run again.
- Every answer carries its module, source, reference and verification status. `codeComplianceVerified` is always false.
- A job is plain data. An assistant may pick modules and explain answers. It never supplies a number.

## Adding a module
1. Make sure the calculator can be called without its page.
2. Call `define` in `calc-modules.js` with typed inputs, units, outputs, source, reference and status. Do not add a formula, factor or table.
3. Add a test that compares it with the calculator over many values, and one case worked by hand.
4. Add any new file to the web offline cache, Android and Windows lists. A test checks the page's files.

## Lighting layout job

`EWBCalcEngine.solve(EWBCalcEngine.job('lighting-layout'), inputs)` calls the existing deterministic Lighting Designer model, with typed metre, voltage, input watt/current, grouping and fixture-count inputs. Its output includes the load, proposed circuit count, minimum circuit count by entered load limits and a structured `lighting-layout-v1` design. Backbone mode requires an entered maximum fixtures per side and cable topology; optional max boxes per circuit is an installation grouping preference, not a breaker rule. The result contains the same fixture IDs, circuit groups, JBs, cable links and EMT segments that the designer uses. The scalar outputs include box count and estimated EMT/cable metres; these are null for other grouping modes. Changing inputs runs the model again. If a selected grouping is over a limit, the module reports a bad note; calculated is not approval. An invalid or incomplete design has no output. This job is not eligible for the existing single-load one-line handoff, which cannot represent multiple proposed circuits.

See [office layout assumptions and worked example](LIGHTING_CONTROL_PANELS.md#office-example-emt-backbone-and-distribution-junction-boxes). Actual circuit verification, route measurements, project persistence, reviewed plan import and downstream equipment sizing remain separate work.

## Decisions to review
- Tier (2026-12-27): the owner left the choice to the assistant for now. The page is open to everyone and labelled "Preview: free for now". Tier 3 is the planned home once the Code values are checked. That move needs a server-side check and the owner's approval.
- Conduit fill counts the bond as large as the other wires. Its real size is not chosen.
- A wire is made larger for voltage drop. Parallel sets are never added only for that.
- The transformer is sized from the feeder ampacity, which already has 125% of the largest motor.
- The feeder wire also meets 125% of the transformer secondary current.
- The run to the motor uses the circuit page's method (resistance only). Total drop uses the one-line's (power factor, reactance and the transformer), so the parts do not add up exactly to the total.

## On the one-line drawing
**Put it on a one-line** on Complete Circuit hands over the job and what was entered, never the sizes. The drawing loads the same engine, works the job out again and draws it with `EWBCalcEngine.drawing.draw()`.

- It asks where the circuit is fed from. It offers only bars at the right voltage and phase, or a new drawing with its own supply. A panel takes a breaker, not a fused switch, and needs free spaces.
- Nothing already on the drawing is changed, and Undo takes the circuit off.
- Tests hold the drawing's fault current, total drop and starting dip equal to the job's.
- On an existing drawing the supply is the drawing's. If its fault current at the new device differs by more than 5% from the one entered, a message says so and stays until closed.
- Other motors are drawn without the wires and protection, because the job does not work those out. The drawing suggests them.
- The hand-off lasts five minutes in the same tab.

**Open in Complete Circuit** on a motor or load goes the other way (`drawing.read()` and `drawing.update()`).

- Only what is on the drawing is filled in. The page lists what is missing or estimated, such as amps worked out from horsepower. The circuit that was on the page can be put back.
- **Update … on the drawing** returns to that drawing, even if another is open, and lists every value now and new. Nothing changes before **Update the drawing**, and Undo puts it back.
- Only that motor or load, its breaker or fuses and the wires after them change. A motor with no protection drawn gets it.
- A switch or starter after the protection counts as part of the run. Its own wire length stays.
- Below a transformer, the starting dip and the fault current at the motor can differ a little between the two (17.7% and 19.2% in the example). The page takes the panel as one fault current; the drawing knows the transformer. The fault current at the breaker is the same.
- Refused, with the reason: drives, welders, motors not marked continuous, two protective devices in a row, anything not live, and a circuit whose voltage or phase no longer matches the drawing.

## Not covered
Reduced-voltage starting, wound-rotor and DC motors, drives, non-continuous duty, other loads on the feeder, bonding sizes, conduit derating, coordination and arc flash. Plan a job opens the jobs, but its checklists do not read the answers. AI Assist fills and previews the jobs from plain words (see [AI Assist](AI_ASSIST.md)). The one-line drawing sends circuits to the jobs and takes them back. Its own automatic sizes still come from `one-line-engine.js`, which calls the same calculators. Results are copied, not saved to a project.
