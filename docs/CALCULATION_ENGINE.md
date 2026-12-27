# Calculation engine

Each calculator is also a module. People open calculators one at a time. The one-line drawing, workflows and AI can run many of them together, with the same answers.

| File | What it holds |
| --- | --- |
| `calc-engine.js` | The registry and the solver. No formula, page code, network or storage |
| `calc-modules.js` | The modules, each calling an existing calculator, and the jobs |
| `motor-circuit.html`, `.js` | The first job as a page: Complete Motor Circuit |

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

All eight are marked unverified against the licensed Code. The other calculators are not modules yet.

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
4. Add any new file to the web offline cache, Android and Windows lists. A test checks the motor page's files.

## Decisions to review
- No tier rule was added. The page is open like the other local calculators until the owner decides. A paid tier needs a server-side check.
- A wire is made larger for voltage drop. Parallel sets are never added only for that.
- The transformer is sized from the feeder ampacity, which already has 125% of the largest motor.
- The feeder wire also meets 125% of the transformer secondary current.
- The run to the motor uses the circuit page's method (resistance only). Total drop uses the one-line's (power factor, reactance and the transformer), so the parts do not add up exactly to the total.

## Not covered
Reduced-voltage starting, wound-rotor and DC motors, drives, non-continuous duty, other loads on the feeder, bonding sizes, conduit fill, coordination and arc flash. The one-line drawing, field workflows and AI Assist do not call the engine yet. Results are copied, not saved to a project.
