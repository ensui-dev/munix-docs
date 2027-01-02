# A3.12.03 Charger: charge safety lives outside software

> A3.12.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** Can any software behaviour overcharge, overheat or over-discharge the cell?
**Answer.** No, as far as the board is known: the end voltage and current are enforced by the charger IC (candidate: 4.35 V ± 1 %, end
at 1/10, restart 120 mV low), the cell's temperature window by the charger's NTC input (most likely wired to the cell's NTC wire), the
die temperature by the charger's own fold-back, and the cell's protection PCB is the last line (over-charge, over-discharge,
over-current). Software has no write path to any of these (no I²C to the charger, no ADC on the NTC). So charge safety is a hardware
property and no software function is one. Two conditions would weaken this: GPIO1_0 having a role in charging (unknown,
T.03.250-B; still within the IC's own limits) and the NTC not being wired to the charger (a hot cell would charge at full current).
**Status:** WORKING (proof sketch; the NTC net is untraced, T.03.035-C).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031203-1 | The cell has 3 wires (red BAT+, black BAT−, white NTC) and the board an `NTC` pad at J6: the cell's facts are F.031301-1 in [A3.13.01 Battery: the cell and its charge curve](../13-battery-and-protection/01-cell-and-percent-curve.md) | [D from F.031301-1; M photo of the pad] | `BOARD:recon` |
| F.031203-2 | The charger enforces on its own (if it is the candidate): CV 4.35 V ± 1 %, end at 1/10, restart 120 mV low, thermal regulation at 120 °C die and shutdown at 150 °C, an NTC window (45-80 % of VIN; the temperatures depend on the board's resistors), no timer: U11's own facts are F.031201-3 / -4 in [A3.12.01 Charger: identity and behaviour](01-identity-and-behaviour.md) | [D from F.031201-3, F.031201-4] | `DS:SC70562x` |
| F.031203-3 | The cell's protection strip (protection IC + dual MOSFET by layout, DW01 + 8205 class) is the last line: its facts are F.031302-1 / -4 in [A3.13.02 Battery: the protection PCB](../13-battery-and-protection/02-protection-pcb.md) | [D from F.031302-1] | `BOARD:recon` |
| F.031203-4 | The NTC wire probably goes to the charger's NTC pin; no software reading of it is known | [U] | `BOARD:recon` |
| F.031203-5 | Software has no I²C to the charger and no ADC channel on the NTC: ADC0 = battery, ADC1 = key ladder; channels 2-7 changed with no plug or key in a scan, their static values were never recorded | [V munix@8e4d7b4 boards/ap30/board.toml `[[adc]]`; V stock V1.7.8; M REC:M5 2026-11-29 R2; U ADC2-7 roles] | `CODE:munix@8e4d7b4` · `STOCK:V1.7.8` · `REC:M5` |
| F.031203-6 | A charger that stops on the cell's temperature leaves STAT open with USB present (looks like "full" to a naive reader) | [V DS:SC70562x § 9.4 Table 1 p. 9, § 9.6 p. 9 for the candidate] | `DS:SC70562x` |
| F.031203-7 | Battery absent with USB present: the battery input reads the charger's output regulating or oscillating ⇒ a "no battery" state, never a "low battery" shutdown | [D] | `NOTES:research` |

## 3. Derivation
**3.1 Proof sketch.** Claim: no software behaviour can overcharge the cell. Assumptions: (A) the end voltage and current are enforced by
the charger IC alone [V for the candidate, F.031203-2; U identity]; (B) the temperature window by the charger's NTC input wired to the
cell's NTC [U: net not traced]; (C) the protection PCB trips at over-charge [S class, F.031203-3]; (D) software has no write path to
(A)-(C): no I²C, no ADC on the NTC, EN pulled up, GPIO1_0 never driven [V/M, F.031203-5, F.031201-5]. Then the set of reachable cell
states is independent of software [D]. Breaks if: GPIO1_0 has a role in charging (unknown, T.03.250-B;
still within the IC's limits), or (B) fails (then a hot cell charges at full current: a hardware question) [D].
**3.2 What software can still do wrong.** Only what is shown and what the listener then does: a wrong percentage, "full" on a temperature stop (A3.12.02),
a late power-off on a mis-referenced battery reading (C-12, A3.13.04). None of these changes what the charger does [D].
**3.3 Over-discharge.** The only software part in discharge is the cut-off (A3.13.04); if it fails (late or never), the protection PCB
still disconnects at about 2.4-2.5 V (class value, F.031302-4): a failed cut-off costs data integrity and cell ageing, not safety [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031203-1 | No software function is a charge-safety function: the hardware enforces all of them (§ 3.1); if a line to the charger is found later, safety still stays in hardware (choice: C11.05.02 Battery and power traps: drain, one-store power-off, charge safety outside software) | § 3.1 | 0 · 0 · 0 · 0 | a software bug becomes a cell hazard | WORKING |
| R.031203-2 | No software drives GPIO1_0 or any charger line without a measured reason (same rule as R.031201-2) | § 3.1 "breaks if" | 0 · 0 · 0 · 0 | a possible current change | an open decision |
| R.031203-3 | A battery reading near 0 or wildly unstable with VBUS present means "no cell": nothing is calibrated from it and no "low battery" shutdown follows (what is shown: C10.01.03 Battery disconnect: no cell, protection trips) | F.031203-7 | ~4 B RAM [E] · ~40 B code [E] · one comparison per sample · 0 | a wrong shutdown or a corrupted calibration | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031203-1 | Cell hot in the sun while on USB | the charger stops (NTC) → STAT open → "not charging" | none (no safe way to heat the cell on purpose) |
| E.031203-2 | NTC not wired to the charger | a hot cell charges at full current: a hardware finding to report | T.03.035-C |
| E.031203-3 | Protection trip under a short (a damaged headphone cable) | all rails collapse as in the 8 s cut; the next start must cope | none (equal to a power cut, covered by A3.13.02 R.031302-1) |

## 6. Optimisations
None: the safety functions are hardware; software's only contribution is not to interfere.

## 7. Corruption modes
None: no data is involved here. (Brown-outs caused by protection trips are [A3.13.02 Battery: the protection PCB](../13-battery-and-protection/02-protection-pcb.md)'s.)

## 8. Protection and security
No software attacker, K3 code included, can overcharge the cell (§ 3.1). A physical attacker with a bad adapter meets the charger's
input lock-out (candidate 6.5-7 V) and the protection PCB. Thermal-runaway risk is therefore a hardware property, not a firmware one,
and no document may claim otherwise. No persistence. Cost: none.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| NTC wired to the charger | T.03.035-C | continuity NTC pad ↔ a charger pin, with the two window resistors | open: no hardware temperature guard | § 3.1 (B), F.031203-4 |
| GPIO1_0's role | T.03.250-B | not a charge line | a current select | § 3.1 "breaks if" |
| Roles of ADC channels 2-7 | T.03.025-W | static values, none following the cell's temperature | one tracks the NTC | F.031203-5 |

## 10. Cross-links
- [A3.12.01 Charger: identity and behaviour](01-identity-and-behaviour.md) — the charger's own limits that (A) rests on.
- [A3.13.02 Battery: the protection PCB](../13-battery-and-protection/02-protection-pcb.md) — the last line, (C).
- [A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](../../physics/08-energy-storage-and-heat/01-li-ion-cells.md) — why over-charge and heat matter.
- [A1.08.03 Charging: CC/CV, the linear charger's thermal limit, what the SoC sees and cannot control](../../physics/08-energy-storage-and-heat/03-charging.md) — the charger's loops.
- C11.05.02 Battery and power traps: drain, one-store power-off, charge safety outside software — physical harm and where safety stays.
- C4.04.05 Charge indication — "not charging" on a temperature stop.
- C10.01.03 Battery disconnect: no cell, protection trips — the "no cell" state.
- [A3.12.02 Charger: the STAT pin (GPIO2_3)](02-stat-pin.md) — what STAT says in each charger state.
- [A3.13.04 Battery: low voltage, load peaks and cold cells](../13-battery-and-protection/04-low-voltage-and-peaks.md) — the cut-off, the only software part of discharge.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `DS:SC70562x` | Southchip SC70562x data sheet (© 2022, no revision printed; distributor copy), sha256 537ae924…ccb; for the candidate part only |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `REC:M5` | device record M5 "M5 self-test: live input and power monitor (T3)", run 2026-11-29; munix docs/m5.md @8e4d7b4 (public) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
