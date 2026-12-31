# Relay Ladder Trainer

`/relay-trainer.html`, catalogue ID `relay-trainer`. `relay-trainer-engine.js` works out the ladder, `relay-trainer.js` draws it. A link can open one circuit with `?circuit=`.

| Circuit | Teaches |
| --- | --- |
| `loop` | A supervised series loop, normally closed contacts, lights in parallel |
| `latch` | Sealing in, reset, bypass, and a relay race at power-up |
| `hands` | Enable, then two buttons in series with no seal |
| `water` | One relay remembers the alarm, another remembers the acknowledgement |
| `order` | Each relay fed through the one before |
| `tank` | A seal around the low float, the high float after it |
| `lube` | Oil pressure permissive and an on-delay timer |

## How it works

A rung is a list of contacts in series, with `any` for parallel branches, then its loads. The engine finds every live wire, sets the relays, and repeats until nothing changes. All relays act together on each pass, which is why `latch` comes up in alarm. A real pair of relays can go either way; the page says so.

`steps` holds what to do and exactly which loads are on afterwards. `faults` are parts that can fail. A faulty contact is drawn as it should look while the wires show the truth, so the learner follows the live wire. Tests check that every step ends as written and that every fault can be seen.

## Sources

The operating descriptions of the first five circuits, and the ideas for the last two, are from the owner's George Brown College booklets for ELCL 6030 and 6032 (2022). The ladders were designed here to meet those descriptions. No page, photo, question or diagram from the booklets is stored or shown. The booklets leave their ladders blank, so there is no official answer to compare with.

## Not covered

Fuses, bonding, terminal and pin numbers, contact ratings, off-delay timers and drawing your own ladder. The two-hand circuit is for learning: it is not a safety-rated two-hand control, and the page says so.
