# A3.13.03 Battery: relaxation after a cable change

> A3.13.03 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** How long after plugging or unplugging USB does the cell voltage mean something again?
**Answer.** Much longer than a 3 s settling time covers: 3 s removes only the ohmic step (I × R). The electrochemical relaxation takes
minutes to an hour: a battery-gauge vendor shows complete relaxation in about 2000 s, and a study of commercial cells found points where
4 h was not enough. Straight after unplugging the reading is still too high; at ~3 mV per point, 30 mV too much is 10 points too many, so a
number taken at once falls quickly for half an hour. Power-off decisions may wait only 3 s because a high reading can only delay them
while it falls; a displayed number must follow slowly and one way.
**Status:** WORKING (relaxation time from relatives; T.03.253-W measures this cell).

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031303-1 | Today's battery service ignores readings for 3 s after a cable change (BAT_SETTLE_MS = 3000): that covers only the ohmic step | [V munix@8e4d7b4 services/power/include/munix/battery.h, services/power/battery.c; D] | `CODE:munix@8e4d7b4` |
| F.031303-2 | Complete relaxation in about 2000 s | [S (a vendor's battery-gauge seminar notes, no copy on file)] | `NOTES:research` |
| F.031303-3 | Commercial cells (NMC, LFP): points where 4 h of rest was not enough; no fixed rule | [S rel (a 2023 study of commercial cells)] | `NOTES:research` |
| F.031303-4 | ~3 mV per point between 45 % and 20 %: 30 mV too high = 10 points too many | [D from A3.13.01 F.031301-12] | `NOTES:research` |
| F.031303-5 | The lift with the cable is ~100-140 mV (ΔI × R_path); it goes to 0 when the current stops | [M REC:M5 2026-11-29 R1, REC:M5b 2026-11-29 R1; D] | `REC:M5` · `REC:M5b` |
| F.031303-6 | A level rule that moves in both directions by 3-point steps (in use before munix@8e4d7b4) lets the number **rise** on battery when the load drops; today the level only falls on battery and only rises on USB power | [S (older tree, not re-checked); V munix@8e4d7b4 services/power/battery.c] | `NOTES:research` · `CODE:munix@8e4d7b4` |
| F.031303-7 | Load pulses move the reading, at R_path 0.15-0.20 Ω: backlight on-phase 60-80 mA → 9-16 mV (2-3 steps); an SD write busy up to 80 mA → 12-16 mV; a Bluetooth burst ~2-5 mV; core 24 → 200 MHz a few mV | [D from A3.13.01 F.031301-8] | `NOTES:research` |

## 3. Derivation
**3.1 Two time scales.** After a current step ΔI the terminal voltage jumps by ΔI × R_ohmic at once (ms), then relaxes with the cell's
diffusion time constants (minutes to hours) [S electrochemistry; S F.031303-2]. 3 s catches the first only [D]. Conditions: room
temperature (cold lengthens the relaxation [S]), a cell near mid charge (the curve's slope sets how many points a mV is worth).
**3.2 Asymmetric safety.** After unplugging, the reading is high and falling: a power-off decision delayed by a high reading errs late by
at most the relaxation amount (tens of mV), which the cut-off margin absorbs (A3.14.01 D2: 0.15-0.30 V); so decisions may use the reading
after 3 s [D]. After plugging in, nothing is decided on USB power (the reading carries the lift) [D]. The display must not follow the
voltage directly in either case.

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031303-1 | Power-off checks may resume 3 s after a cable change (the ohmic step is gone; the remaining relaxation only delays a decision) | § 3.2 | 4 B RAM [E] · ~20 B code [E] · one timestamp per change · 0 | a power-off taken on the ohmic step | WORKING |
| R.031303-2 | A shown level must not follow the relaxing voltage after a cable change: it keeps its value at the change and then moves slowly, down only on battery and up only on USB power (rates chosen: C4.04.02 Software fuel gauge: the right curve, resistance, relaxation; today ≤ 1 point per 30 s down, per 10 s if > 15 points off, per 20 s up) | § 3.1 | 8 B RAM [E] · ~60 B code [E] · per sample · 0 | a number falling fast for half an hour after unplugging | WORKING |
| R.031303-3 | Load pulses (F.031303-7) are synchronous with backlight PWM, card writes and radio bursts: a battery value for decisions is a mean over ≥ one backlight PWM period (the level then low-passed, τ ≈ 60 s), and the start-up check sample is not taken during a card write or at full backlight | F.031303-6, F.031303-7 | 8 B RAM [E] · ~40 B code [E] · one mean per sample · 0 | noisy or rising numbers; wrong start decisions | WORKING |
| R.031303-4 | Below the warning threshold for the warning time the cell is low whatever the table says: a shown level above ~5 % then contradicts the warning (threshold: [A3.13.04 Battery: low voltage, load peaks and cold cells](04-low-voltage-and-peaks.md)) | A3.13.04 | 0 · ~10 B code [E] · 0 · 0 | "20 %" shown while the warning fires | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031303-1 | Unplug at ~60 % | the reading falls another 15-50 mV after 3 s; the number must not rise | T.03.253-W |
| E.031303-2 | Plug and unplug several times in a minute | each change keeps the shown level; only slow moves | none |
| E.031303-3 | Start after being off | the first sample may jump (a stored level, if close and off < 1 day, is the better start: C4.04.02) | none |

## 6. Optimisations
None beyond the filter rules: relaxation is cell chemistry; the only lever is not to believe the voltage too early.

## 7. Corruption modes
None: no data is involved; a wrong number only.

## 8. Protection and security
None: no security role.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Relaxation of this cell | T.03.253-W | unplug at a charging level of ~60 %, screen off, log 40 min at rest: mV falls another 15-50 mV after the first 3 s, most of it in 10 min; the number never rises | flat within 5 mV after 3 s (slow steps unnecessary, harmless) | R.031303-2, F.031303-2, F.031303-3 |

## 10. Cross-links
- [A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](../../physics/08-energy-storage-and-heat/01-li-ion-cells.md) — the two time scales of a cell's response.
- [A3.13.01 Battery: the cell and its charge curve](01-cell-and-percent-curve.md) — the curve's slope and R_path.
- C4.04.02 Software fuel gauge: the right curve, resistance, relaxation — the gauge's filter and direction rules.
- C1.01.34 Battery gauge (voltage on ADC channel 0) — the driver entry for the reading.
- [A3.12.02 Charger: the STAT pin (GPIO2_3)](../12-charger/02-stat-pin.md) — the charge state at a cable change.
- [A3.13.04 Battery: low voltage, load peaks and cold cells](04-low-voltage-and-peaks.md) — the thresholds a late reading could delay.
- [A3.14.01 Regulators and rails](../14-regulators-and-rails/01-ldo-and-rails.md) — the margin that absorbs a late decision.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `REC:M5` | device record M5 "M5 self-test: live input and power monitor (T3)", run 2026-11-29; munix docs/m5.md @8e4d7b4 (public) |
| `REC:M5b` | device record M5b "M5b: input service, power-off and charge screen (M5 part 2, T3)", run 2026-11-29; munix docs/m5b.md @8e4d7b4 (public) |
