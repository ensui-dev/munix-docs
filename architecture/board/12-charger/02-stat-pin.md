# A3.12.02 Charger: the STAT pin (GPIO2_3)

> A3.12.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** What does GPIO2_3 tell software about charging?
**Answer.** GPIO2_3 reads 0 with the cable in and charging, 1 otherwise, changing in the same millisecond as VBUS: a CHRG-type STAT
output (open drain, low while charging) with a pull-up. So 1 with USB present means "not charging": full, or stopped by the cell's
temperature, or no valid input or a fault; it is not a "full" pin. At full the charger restarts 120 mV below its target, so the pin can go
low again during a long stay on the cable. A reliable "full" needs STAT high with USB present for ≥ 5 s and a reading ≥ 4200 mV; STAT
high below 4200 mV is "not charging". Today MUNIX reads the pin and decodes it this way (100 % only at ≥ 4200 mV).
**Status:** the meaning SETTLED (independent of the exact part); whether an external pull-up exists is open (T.03.005-W).

## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031202-1 | GPIO2_3 (GPIO2_A3, ball B1) reads 0 with the cable in (cell charging) and 1 without, changing in the same ms as VBUS | [M REC:M5 2026-11-29 R1] | `REC:M5` |
| F.031202-2 | The candidate charger's status table: charging → STAT low, STDBY open; charge ended → STAT open, STDBY low; input under-voltage, over-voltage, VIN − V_BAT too small or input removed → both open; shut down (EN low or ISET floating) → both open; **NTC fault (cell too hot or too cold) → both open** | [V DS:SC70562x § 9.4 Table 1 p. 9 for the candidate] | `DS:SC70562x` |
| F.031202-3 | The AP30 pin behaves as STAT with a pull-up; a STDBY pin would have read 1 both with the cable in while charging and with the cable out | [D from F.031202-1, F.031202-2] | `DS:SC70562x` |
| F.031202-4 | The behaviour fits any charger with the usual CHRG-type pin, independent of the part being an SC70562B: high confidence | [D] | `NOTES:research` |
| F.031202-5 | At full the candidate restarts when the cell falls 120 mV below its target (≈ 4.23 V for 4.35 V), after a 0.5 s deglitch: on a long stay on the cable the pin can go low again; the input is not a one-shot "full" event | [V DS:SC70562x § 7.5 p. 6 (VRECH, TRECH_DGL), § 9.3.6 p. 8 for the candidate] | `DS:SC70562x` |
| F.031202-6 | Stock takes "STAT high for 100 s" as "full": wrong on a hot or cold cell that stopped early | [V stock V1.7.8; D] | `STOCK:V1.7.8` |
| F.031202-7 | GPIO2_3's pad pull is "up" by default (PMU domain), which suits an open-drain STAT; whether an external pull-up also exists is open | [V DS:RKNANOD-1.8 Table 2-2 p. 20 (ball B1); U external] | `DS:RKNANOD-1.8` · `BOARD:recon` |
| F.031202-8 | Today: the board reads the pin (0 = charging), the power loop turns USB power + STAT into "on the cell / charging / USB power but not charging", and the battery service shows 100 % only when the charger has stopped with the cell at ≥ 4200 mV for 5 s (or after 90 min at ≥ 4310 mV), kept until the cable goes | [V munix@8e4d7b4 boards/ap30/base/board.c:62, services/powerloop/power.c:12, services/power/battery.c (target_usb), services/power/include/munix/battery.h] | `CODE:munix@8e4d7b4` |
| F.031202-9 | STAT and VBUS change in the same millisecond on plug and unplug: read them as one sample | [M REC:M5 2026-11-29 R1] | `REC:M5` |

## 3. Derivation
**3.1 Decoding table.** With VBUS present: STAT 0 → charging; STAT 1 and V ≥ 4200 mV → full (the only "not charging" state with a high
cell voltage); STAT 1 and V < 4200 mV (held, e.g. 60 s) → not charging (temperature stop, shut down or fault) [D from F.031202-2].
Without VBUS STAT is always 1 (input removed → open) and means nothing [D]. Condition: a charger whose STAT follows F.031202-2; a
different part with a CHRG-type pin decodes the same (F.031202-4).
**3.2 Restart cycling.** After termination the cell relaxes; when it falls 120 mV below the float (≈ 4.23 V) the charger restarts and
STAT goes low until the next termination [V F.031202-5]. A display that treats the first high as the final "full" and then shows
"charging" again confuses the reader; keeping 100 % until the cable goes is the display's choice (A3.13.01, C4.04.05) [D].
**3.3 Why 4200 mV.** A termination happens at the float (4.35 V candidate) minus the charge lift falling to 0, so a cell that has just
ended a charge reads 4.29-4.35 V; a temperature stop can happen at any charge. 4200 mV sits below every end-of-charge reading and above
the reading of a cell that stopped below about 90 % (A3.13.01 curve) [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031202-1 | STAT high with USB present is "full" only together with a high cell reading (≥ 4200 mV, held ≥ 5 s); below that it is "not charging", never "full"; short changes are ignored (the exact times and what is shown: C4.04.05 Charge indication) | § 3.1, § 3.3 | ~8 B RAM [E] · ~40 B code [E] · one GPIO read per battery sample · 0 | "full" shown on a cold cell that stopped at 60 % | SETTLED (forced by F.031202-2) |
| R.031202-2 | GPIO2_3 stays an input with its pad pull-up on unless T.03.005-W shows an external pull-up | F.031202-7 | 0 · 0 · 0 · 0 from the cell (the pull-up carries current only while STAT is low, i.e. on USB power) | a floating STAT reads at random | WORKING |
| R.031202-3 | STAT and VBUS are read together; STAT is never interpreted without VBUS | F.031202-9 | 0 · 0 · 0 · 0 | "full" flashes on unplug | SETTLED (forced by F.031202-9) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031202-1 | Full cell on the cable overnight | the display stays at 100 % through restart cycles | T.03.248-W |
| E.031202-2 | Cell too hot or too cold while on USB | "not charging" | T.03.248-W |
| E.031202-3 | No cell (protection open) with USB | STAT behaviour unknown; a reading near 0 or unstable → "no cell" ([A3.12.03 Charger: charge safety lives outside software](03-safety-outside-software.md) R.031203-3) | T.03.248-W (STAT column) |
| E.031202-4 | STAT never goes high (fault) | fallback: 100 % after 90 min at ≥ 4310 mV | T.03.248-W |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.031202-1 | Use the end-of-charge moment (STAT 0 → 1 with VBUS) as a battery-ADC calibration point (float 4.35 V ± 1 % on the candidate) | a per-device gain correction to ± 1 % | 4 B stored [E] · ~60 B code [E] · one median per charge · 0 | medium (part identity U) | T.03.251-C (part), T.03.248-W | C4.04.03 The player cannot measure its own consumption |

## 7. Corruption modes
None known for data: misreading STAT only shows a wrong charge state (display rules in
[A3.13.01 Battery: the cell and its charge curve](../13-battery-and-protection/01-cell-and-percent-curve.md)).

## 8. Protection and security
STAT is read-only information with no security role. A stray write that turns GPIO2_3 into an output could fight the charger's open
drain (harmless for the charger, but the reading becomes wrong): a periodic check of the pin's direction catches it. No persistence.
Cost: one register read per check.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| External pull-up on STAT | T.03.005-W | pad pull-up off, cable out, 10 s: reads 1 steadily | reads 0 or toggles: keep the pad pull-up on | R.031202-2 |
| STAT over a whole charge | T.03.248-W | from < 50 %, log mV + GPIO2_3 each minute: mV rises to 4310-4360, stands 20-60 min, then GPIO2_3 0 → 1 and mV falls to ~4300 within minutes; overnight on the cable the display stays 100 % | GPIO2_3 high below 4250 mV, or still 0 after 2 h at the top | R.031202-1 |

## 10. Cross-links
- [A3.12.01 Charger: identity and behaviour](01-identity-and-behaviour.md) — the candidate part and its numbers.
- [A3.00.04 Pin table (board view)](../00-board/04-pin-table.md) — GPIO2_3 among the board's pins.
- C4.04.05 Charge indication — what is shown while charging, built on § 3.1.
- C1.01.33 Charger status (one wire) — the driver entry that reads the pin.
- C4.04.03 The player cannot measure its own consumption — the calibration point of O.031202-1.
- [A3.13.01 Battery: the cell and its charge curve](../13-battery-and-protection/01-cell-and-percent-curve.md) — the percentage while charging.
- [A3.13.03 Battery: relaxation after a cable change](../13-battery-and-protection/03-relaxation.md) — why the voltage after a change means little.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `REC:M5` | device record M5 "M5 self-test: live input and power monitor (T3)", run 2026-11-29; munix docs/m5.md @8e4d7b4 (public) |
| `DS:SC70562x` | Southchip SC70562x data sheet (© 2022, no revision printed; distributor copy), sha256 537ae924…ccb; for the candidate part only |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
