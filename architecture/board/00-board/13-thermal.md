# A3.00.13 Thermal

> A3.00.13 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question:** how hot can the board get, what heats it, and what can software know about temperature?
**Answer:** the worst case (charging + loud playback + full backlight) dissipates ≈ 1.5-2 W in a 68 × 53 × 17 mm case, a steady rise of
≈ 15-20 K over ambient (more in a pocket); the charger's own 120 °C foldback limits the largest term. **No temperature sensor is
readable by software**: the cell NTC goes to the charger only. Indirect signals: charger STAT open while USB is present and the cell is
below 4.2 V (charging stopped, possibly by temperature), the SoC's PVTM ring-oscillator count (a relative indicator, unproven), and a
longer-than-expected charge time. So thermal protection is hardware's job; software must never assume a temperature, and its
heat-sensitive timing margins fall back on errors.
**Status:** WORKING.


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.030013-1 | The SoC's thermal limits (its own facts, A2.00.01): junction ≤ 125 °C (abs max); ambient −10..85 °C recommended ("the reference software will limit the chipset temperature about 85 °C") | [V RKNanoD DS V1.8 table 3-1, table 3-2 note 2 (prelim)] | `DS:RKNANOD-1.8` |
| F.030013-2 | The DAC's thermal limits (its own facts, A3.01.02): ambient −20..+70 °C functional (DS1156F2 table 3-2), abs max operating ambient −50..+115 °C (table 3-3); output gain drift ±100 ppm/°C (table 3-4) | [D from the DAC's sheet, tables 3-2 / 3-3 / 3-4] | `DS:CS43198` |
| F.030013-3 | The board's charger candidate cuts its current back at 120 °C die temperature and charges only inside the cell's NTC window (45-80 % of VIN): its own facts in A3.12.01 / A3.12.03 | [D from F.031201-3 (for the candidate)] | `DS:SC70562x` |
| F.030013-4 | Li-ion cell: charge typically 0-45 °C, discharge −20-60 °C; this cell's own sheet [U]; the panel's operating temperature [U] | [S cell data sheets in general] | `NOTES:research` |
| F.030013-5 | No temperature sensor on the SoC or the board that software can read; the NTC goes to the charger only (no firmware reads it: only ADC0 / ADC1 are used) | [V TRM V1.0 (absence); M photo; V stock V1.7.8] | `TRM:RKNANOD-1.0` · `BOARD:recon` · `STOCK:V1.7.8` |
| F.030013-6 | The SoC's PVTM (GRF_PVTM_CON0-2, STATUS0-1) is an on-chip ring oscillator with a counter (its home: A2.05.06) | [D from F.020506-1 / -2] | `TRM:RKNANOD-1.0` |
| F.030013-7 | Case 68 × 53 × 17 mm | [V vendor spec page] | `VENDOR:hidizs-ap30` |
| F.030013-8 | Cell impedance × 1.5 per 10 °C colder | [S TI SLYP819 (no copy on file)] | `NOTES:research` |

## 3. Derivation
**D1 — heat sources.**

| source | dissipation | basis |
|---|---|---|
| charger at 0.8 A from 5 V into a 3.7 V cell | (5.0 − 3.7) × 0.8 = **1.0 W**; at the candidate's 118 °C/W more than its 120 °C limit allows ⇒ it folds back | [D from F.031201-8] |
| backlight at full | 4 LEDs × 15-20 mA × 3.0-3.2 V ≈ 0.2-0.26 W + the driver's drop | [D from the LEDs' figures, A3.08.01 (relative)] |
| output stage at full output (vendor figure 2 × 137 mW balanced; topology OPEN C-26) | ≈ 0.2-0.4 W for a linear stage (class-AB efficiency 40-60 % [S]) | [S vendor spec; D] |
| DAC | 26 mW quiescent (at 1.8 V rails, VP 3.6 V, 44.1 kHz, no signal, 25 °C: A3.01.11) + its Class H output stage | [D from the DAC's sheet, table 3-17] |
| SoC | tens of mW [U]; a launch claim of 12 mA at 3.3 V for playback | [S press claim] |
| panel | ≈ 15 mA × ~3 V ≈ 45 mW | [S relative panel] |

Worst case ≈ **1.5-2 W**. Case surface ~0.01 m², natural convection h ≈ 10 W/m²K [S]: ΔT = P / (h·A) ≈ **15-20 K** steady, more in a
pocket; the charger's foldback limits the largest term by itself [D].

**D2 — PVTM as a thermometer.** A CMOS ring oscillator slows as temperature rises and speeds up with supply voltage (A2.05.06
F.020506-9); with a regulated core supply its count tracks die temperature [D]. Absolute calibration is impossible without a reference;
a relative reading (the count now vs at a cool boot) is possible, pending T.03.030-W.

**D3 — why margins shrink when hot.** CMOS slows ~0.3 %/°C [S]: the SD High Speed read margin (≈ 2 ns) and the panel's out-of-spec
strobes lose margin hot; errors rise, which the fallbacks of A3.00.09 catch [D].

**D4 — cold.** The cell's resistance × 1.5 per 10 °C ⇒ deeper load sags ⇒ the loaded-voltage cut-off powers off earlier: correct
behaviour. LCD response slows (ghosting) [S]. Crystal ppm shifts matter only to the RTC (A3.00.07) [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.030013-1 | No software decision may assume a temperature; thermal protection is the charger's and the cell protection's job | F.030013-5 | 0 | a false sense of protection | SETTLED (forced by F.030013-5) |
| R.030013-2 | "STAT open + USB + V < 4.2 V" means "not charging (maybe temperature)", never "full" (homes: C4.04.05 Charge indication, [A3.12.02 Charger: the STAT pin (GPIO2_3)](../12-charger/02-stat-pin.md)) | F.030013-3 | 0 · ~20 B · one compare per sample · 0 | "full" shown on a hot cell that stopped charging | SETTLED (forced by F.030013-3) |
| R.030013-3 | PVTM gives no absolute temperature; a relative heat signal from it may be used only after T.03.030-W shows it tracks temperature usably. Whether to act on it (e.g. dimming the backlight, the largest software-controlled heat source after the charger) is a choice (home: C10.06.02 Heat: no sensor, indirect signs, margins) | D1, D2 | ~8 B · ~60 B · a PVTM read (µs) per period · 0 | none if not done (hardware protects) | WORKING (conditional on T.03.030-W) |
| R.030013-4 | Timing margins that shrink with heat (SD High Speed, an out-of-spec panel strobe) need their error fallbacks (A3.00.09 R.030009-1 / -6) | D3 | 0 (priced in A3.00.09) | CRC errors / wrong pixels hot | SETTLED (forced by D3) |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.030013-1 | Below 0 °C | an earlier cut-off by the loaded rule (correct); a slower LCD | — |
| E.030013-2 | Hot pocket while charging | the charge time grows; never "full" from STAT alone | — |
| E.030013-3 | Crystal drift with temperature | irrelevant except the RTC | — |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.030013-1 | Dim the backlight under a PVTM heat signal while charging + loud play | up to ≈ 0.2 W less heat | ~8 B · ~60 B · PVTM reads (µs) and a threshold calibration | low | T.03.030-W | C10.06.02 Heat: no sensor, indirect signs, margins |

## 7. Corruption modes
None specific to heat beyond the margin loss of A3.00.09 (CRC-detected on SD; visible on the panel).

## 8. Protection and security
None: heat is not reachable as an attack beyond "run the backlight and the output at full" (bounded by hardware foldback and the
cell protection; nothing persists). Hearing safety at high output:
C11.05.01 Hearing: SPL math; volume as a safety function; start cap; upward rate limit — what software could do to the listener's hearing.

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Is PVTM a usable thermometer? | T.03.030-W | a monotonic drift of a few % over 30 min of charging + loud play + full backlight from cold | no change above noise | R.030013-3 |
| Cell temperature limits (own sheet) | none (no data sheet) | — | — | F.030013-4 |

## 10. Cross-links
- [A1.08.05 Heat: sources, thermal resistance, case temperature, no sensor](../../physics/08-energy-storage-and-heat/05-heat.md) — the physics behind D1.
- [A2.05.06 PVTM: the on-chip ring-oscillator monitor](../../chip/05-pmu/06-pvtm.md) — the ring oscillator of D2.
- C4.06.03 Energy edge cases (E1-E33) — the power handlers' edge cases.
- C10.06.02 Heat: no sensor, indirect signs, margins — what the kernel does with a heat signal.
- C4.04.05 Charge indication — how "full" is decided.
- [A3.12.02 Charger: the STAT pin (GPIO2_3)](../12-charger/02-stat-pin.md) — the STAT pin.
- [A3.12.03 Charger: charge safety lives outside software](../12-charger/03-safety-outside-software.md) — why the charger protects itself.
- [A3.00.09 Signal integrity](09-signal-integrity.md) — the margins that shrink with heat.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `DS:RKNANOD-1.8` | Rockchip RKNanoD datasheet V1.8 (electrical tables preliminary: [V prelim]) |
| `DS:CS43198` | Cirrus Logic CS43198 data sheet DS1156F2 (Dec 2022), sha256 e2da18e0…351d; identical to the vendor's current copy |
| `DS:SC70562x` | Southchip SC70562x data sheet (© 2022, no revision printed; distributor copy), sha256 537ae924…ccb; for the candidate part only |
| `TRM:RKNANOD-1.0` | Rockchip RKNanoD Technical Reference Manual V1.0 |
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `VENDOR:hidizs-ap30` | Hidizs AP30 product specification page and images (public web) |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
