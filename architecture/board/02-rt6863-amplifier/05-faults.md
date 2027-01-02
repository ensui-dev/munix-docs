# A3.02.05 RT6863: behaviour under brown-out, overload and heat

> A3.02.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** what does the amplifier do at a low battery, a shorted output, overheating or a SoC reset, and what can software do?
**Answer:** little is known: no data sheet in hand for short-circuit or thermal protection (usual for the class, unconfirmed). Software has
no current measurement on the audio path; an overload shows only indirectly as battery sag. What software controls is order: amplifier off
before DAC changes, before every reset it starts and before every planned power loss, silence first on every fault, and a safe pin state
when software is absent (GPIO1_4's pull-down). A power collapse after the amplifier is off is quiet; before it, it pops like a cut during
playback. Heat matters only as one of the board's sources.
**Status:** WORKING; protection unknown until T.03.121-B; the silencing line OPEN C-2.




## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030205-1 | No data sheet in hand; short-circuit and thermal protection are usual for the class, unknown here | [U] | `NOTES:research` |
| F.030205-2 | Enable = GPIO1_4 (pad pull-down); after a pin reset the enable falls to its pull-down; after a SoC reset that keeps GPIO driven, the last level stays (the watchdog keeps the GRF and GPIO2, measured; GPIO1 across it is open, C-21) | [M REC:M7b 2026-11-30 (GPIO1_4 silences); V DS1.8 Table 2-2 p. 22 (pull-down); D] | `REC:M7b` · `DS:RKNANOD-1.8` |
| F.030205-3 | Software has no current measurement on the audio path; signs of an overload: battery voltage sag under music, a protection trip in the worst case | [D] | `NOTES:research` |
| F.030205-4 | Heat sources that matter on the board are the charger (≈ 1 W while charging) and the amplifier; the SoC itself needs no thermal management | [D from the power study] | `NOTES:research` |
| F.030205-5 | A latch-up is cleared only by removing power; with USB present POWERHOLD cannot remove it ([A3.11.01 Power key and the power latch](../11-power-key-and-latch/01-latch-circuit.md)) | [S (the board's power latch); D] | `NOTES:research` |
| F.030205-6 | ESD enters at both jacks among other points; effects soft (state upsets) or hard (latch-up) | [S] | `NOTES:research` |
| F.030205-7 | A 3.5 mm plug sliding in shorts the outputs to ground and the channels to each other for milliseconds | [S jack mechanics] | `NOTES:research` |
| F.A30205-1 | Today every reset the kernel starts (a crash, an unexpected interrupt, damaged kernel state) switches the amplifier off before it notes the cause and resets; the start code switches it off first; the power-off runs the DAC first and drops the amplifier after the DAC's PDN_DONE (≤ 80 ms) | [V munix@8e4d7b4:soc/rknanod/system/system.c (`end`); boards/ap30/base/board.c; services/player/player.c (`off_now`)] | `CODE:munix@8e4d7b4` |

## 3. Derivation
**D1. Brown-out direction.** If the amplifier's rail collapses with the battery, its output heads to its mid-point (or ground) along the
rail's decay: a step of up to the rail fraction at the jack (≈ 1 V class → ≈ 115-133 dB SPL peak upper bound,
[A3.02.03 RT6863: pops, and its order with the DAC and the mute](03-pops-and-sequencing.md) D1) unless the amplifier is already off [D]. Software can pre-empt only predictable cuts (the 8 s Power cut,
fenced at 4 s: [A3.11.02 The eight-second power cut](../11-power-key-and-latch/02-eight-second-cut.md); the low-battery power-off), not a sudden cell disconnect. For a planned power-off the
exposure window is the time until GPIO1_4 low (A3.02.03 D5): the fade with the amplifier first, the fade plus the DAC's PDN_DONE wait with
the DAC first.

**D2. Abnormal drain as detection.** A shorted output draws current visible as a cell-voltage slope beyond the model at a known load;
software can warn and power off [D]. The battery ADC resolves no better than ≈ 20-30 mA of load change [S], which limits this to gross shorts.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030205-1 | Amplifier off before any DAC change and before every SoC reset path software starts (watchdog pre-warning, reboot, power-off) | D1, F.030205-2 | 0 · ≈ 4 B code (one store) · one GPIO write per reset · 0 | pops at resets | WORKING C-27 |
| R.030205-2 | Before a planned power loss (power-off, the 4 s Power-hold fence, low-battery cut-off): silence and amplifier off first, before any step longer than the fade ([A3.02.03 RT6863: pops, and its order with the DAC and the mute](03-pops-and-sequencing.md) R.A30203-1) | D1 | 0 · 0 · 0 · 0 | a pop at every power-off, and at every collapse during one | WORKING C-27 |
| R.030205-3 | With no current sensor on the audio path, an overload can be seen only as a cell-voltage slope beyond the model at a known load; whether and how software acts on it is a choice (choice: C10.05.02 Faults of the other chips, each on its own) | D2, F.030205-3 | ≈ 16 B · ≈ 200 B code [E] · one compare per battery sample · 0 | a shorted output drains or heats unnoticed | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030205-1 | Output shorted by a cable or adapter | amplifier protection unknown; software: abnormal-drain check only (**MUNIX, not fixed**) | T.03.121-B |
| E.030205-2 | Low battery with high gain | HV_EN off at the next pause (DAC side); the amplifier clips first if its rail follows the battery [U] | T.03.122-B |
| E.030205-3 | Watchdog reset while playing | GPIO2 pins stay (REC:T40); GPIO1_4 falls or stays (C-21, GPIO1 not read); silence must not depend on software | T.03.123-W |
| E.030205-4 | Plug insertion (ms shorts) | the amplifier's limit protects it [U]; the listener hears a scratch at the current volume | none ([A3.16.01 Headphone detect: the circuit](../16-headphone-detect/01-detect-circuit.md)) |
| E.A30205-1 | Cell protection trips during the empty-battery power-off | quiet only if GPIO1_4 is already low ([A3.13.02 Battery: the protection PCB](../13-battery-and-protection/02-protection-pcb.md)) | T.03.013-W (extended) |

## 6. Optimisations
None: fault handling here costs only ordering.

## 7. Corruption modes
None: the amplifier keeps no state; a latch-up (F.030205-5) is a fault, cleared by a full power removal (cable out and power off).

## 8. Protection and security
K3 can drive a shorted load at full level (heat, drain) only if a short exists; no attacker-created short exists. Nothing persists in the
amplifier. Residual: none beyond [A3.02.01 RT6863: identity, outputs and the level it can deliver](01-identity-and-outputs.md) § 8.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Short and thermal protection (F.030205-1) | T.03.121-B | listed in the maker's sheet, or a bench current limit | absent → the volume floor matters more | R.030205-3 |
| Amplifier rail source (battery-following or regulated) | T.03.122-B | a regulated symmetric rail | battery-following | E.030205-2 |
| Silence through resets | T.03.123-W | silence until entry hygiene | pop or sound | R.030205-1 |
| A power collapse at each power-down step | T.03.013-W (extended, as in A3.02.03) | quiet after GPIO1_4 low | a pop after it | R.030205-2 |

## 10. Cross-links
- [A1.05.02 Latch-up: mechanism, triggers, and recovery only by power-off](../../physics/05-esd-latchup-emc/02-latch-up.md) — why only a power removal clears it.
- [A3.00.13 Thermal](../00-board/13-thermal.md) — the board's heat sources.
- [A3.00.06 Resets and safe states](../00-board/06-resets-and-safe-states.md) — what each reset leaves.
- [A3.11.01 Power key and the power latch](../11-power-key-and-latch/01-latch-circuit.md) — the latch that keeps power with USB present.
- [A3.11.02 The eight-second power cut](../11-power-key-and-latch/02-eight-second-cut.md) — the cut the 4 s fence pre-empts.
- [A3.13.02 Battery: the protection PCB](../13-battery-and-protection/02-protection-pcb.md) — the cell's own cut-off.
- C10.05.02 Faults of the other chips, each on its own — board-chip faults in the kernel.
- C10.01.01 Brown-out — supply dips.
- C10.06.02 Heat: no sensor, indirect signs, margins — heat.
- C4.05.02 The power-off sequence — the power-off steps.
- [A3.01.10 CS43198: faults, and scrubbing by read-back](../01-cs43198-dac/10-faults-and-scrubbing.md) — the DAC's faults.
- [A3.02.03 RT6863: pops, and its order with the DAC and the mute](03-pops-and-sequencing.md) — the pop window in a power-off.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:T40` | device record T40, run 2027-01-01, one unit: what the GRF (pin functions), GPIO2's levels and PMU_SYS_REG0-2 keep across the watchdog reset, the global soft reset and a reset request (kept); the USB GRF power-on values |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `REC:M7b` | device record M7b "M7b: first sound (T5 steps 2-5, 8, 9, 13; AU-A1, AU-A10 part, AU-A13 prep)", run 2026-11-30; munix docs/m7b.md @8e4d7b4 (public) |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
