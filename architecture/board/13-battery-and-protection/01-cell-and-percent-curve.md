# A3.13.01 Battery: the cell and its charge curve

> A3.13.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary
**Question.** What cell is in the player, how does its voltage relate to its charge, and what does that mean for the percentage shown?
**Answer.** A soldered `923033` Li-polymer cell, 3.8 V nominal, 1200 mAh, 4.56 Wh, with an NTC wire. A 3.8 V-nominal cell is a 4.35 V-charge
type, and this one reads 4.29 V full on battery (impossible for a 4.2 V cell); a 4.2 V-shaped table shows 100 % for the first tenth, then
6-14 points too high. Two 4.35 V phone cells agree within 20 mV over 5-100 %: their mean gives an open-circuit table. The path from the
cell has 0.15-0.20 Ω, so a reading while playing sits 17-23 mV below open circuit. Between 45 % and 20 % the curve moves about 3 mV per
point, less than one ADC step (4.9 mV): voltage alone gives about ± 5 points there, worse cold or aged. While charging, a 4290 mV reading
means only 85-88 % in the cell.
**Status:** WORKING (cell class high confidence; curve from relatives, ± 5 points; T.03.252-W replaces the table).


## 2. Facts
| F-id | statement | mark | source key |
|---|---|---|---|
| F.031301-1 | Cell `923033`, 3.8 V nominal, 1200 mAh, 4.56 Wh, Li-polymer, soldered, 3 wires (red BAT+, black BAT−, white NTC) | [M photo (label)] | `BOARD:recon` |
| F.031301-2 | 3.8 V-nominal cells charge to 4.35 V: a 3.8 V 385 mAh cell sheet and a 3.8 V 4200 mAh cell sheet both say 4.35 V charge, 3.0 V cut-off | [S rel (two cell sheets)] | `NOTES:research` |
| F.031301-3 | A full cell reads 4.29 V on battery and 4.30 V with the cable (stock formula, F.031301-15) | [M device readings, project notes] | `NOTES:research` |
| F.031301-4 | No data sheet was found for `923033` | [U] | `NOTES:research` |
| F.031301-5 | Open-circuit curve, mean of two 4.35 V phone cells in public Linux device trees (25 °C): 100 % 4336, 90 4207, 80 4097, 70 3998, 60 3918, 50 3835, 40 3794, 30 3768, 20 3734, 13 3686, 10 3677, 5 3642, 3 3540, 2 3458 mV; the two agree within 20 mV over 5-100 %; a 4.40 V cell has the same shape below 50 % | [S rel (Linux device-tree curves)] | `NOTES:research` |
| F.031301-6 | A table shaped for a 4.2 V cell (in use before munix@8e4d7b4) shows, at those true charges: 100, 100, 90, 79, 69, 56, 48, 42, 34, 24, 22, 16, 6, 3 — 100 % for the first tenth, then 6-14 points high ("20 %" with ~7 % left) | [D from F.031301-5] | `NOTES:research` |
| F.031301-7 | Open-circuit table for this cell (mV/%): 4300/100 4255/95 4207/90 4150/85 4097/80 4048/75 3998/70 3959/65 3918/60 3869/55 3835/50 3812/45 3794/40 3780/35 3768/30 3754/25 3734/20 3710/16 3686/13 3677/10 3663/6 3642/5 3600/4 3540/3 3458/2 3331/1 3200/0 (100 % and 95 % moved down to what this full cell reads); on battery look up reading + I_play × R_path (17-23 mV). Today's table is this one without the 85, 75, 65 and 4 % points (linear interpolation between the rest) and adds 18 mV | [S rel + M + D; V munix@8e4d7b4 services/power/battery.c (curve), battery.h BAT_LOAD_MV] | `NOTES:research` · `CODE:munix@8e4d7b4` |
| F.031301-8 | Resistance: the cell alone ≤ 60 mΩ (4200 mAh sheet) / ≤ 80 mΩ (385 mAh sheet) at 1 kHz; a 1200 mAh pack with protection ≤ 180 mΩ. **The whole path cell → reading: R_path = 0.15-0.20 Ω** (new cell): a lift of ~125-140 mV (3789-3803 mV without, 3912-3930 mV with the cable) over a current step of 0.72-0.79 A (the thermally limited charge current 0.60-0.67 A plus the system's ≈ 115 mA leaving the cell); an upper bound on the ohmic part, since the lift includes polarisation | [S rel (cell sheets); M REC:M5 2026-11-29 R1 (readings); D § 3.4; U charge current] | `NOTES:research` · `REC:M5` · `DS:SC70562x` |
| F.031301-9 | Playing ≈ 115 mA (1200 mAh over the 10-11 h reviewers report) → 17-23 mV below open circuit at 0.15-0.20 Ω (today's constant: 18 mV) | [S reviews; D] | `NOTES:research` |
| F.031301-10 | Cell impedance rises × 1.5 per 10 °C colder and about doubles in ~100 cycles (low-frequency part) | [S (a vendor's battery-gauge seminar notes, no copy on file)] | `NOTES:research` |
| F.031301-11 | The open-circuit curve at 0 °C lies within ~25 mV of 25 °C (40 mV at 65-70 %); at −20 °C up to 165 mV lower | [S rel (a 4.40 V cell's device-tree curves)] | `NOTES:research` |
| F.031301-12 | Between 45 % and 20 % the curve moves ~3 mV per point; one ADC step = 5000 / 1024 = 4.88 mV = 1.6 points there | [D from F.031301-7; V stock V1.7.8 formula] | `NOTES:research` · `STOCK:V1.7.8` |
| F.031301-13 | While charging: a 4290 mV reading = cell at 4150-4190 mV = 85-88 %; the lift is ~100 mV near 4.15 V (4234-4262 mV with, 4140-4158 mV just after unplugging); from ~4.32 V the reading stands still while the last ~10 % go in (≥ 20-26 min, 30-45 min likely) | [D § 3.3; M REC:M5b 2026-11-29 R1 (readings)] | `NOTES:research` · `REC:M5b` |
| F.031301-14 | What other open firmwares do: one keeps a separate charging curve and never shows more than 99 % until the charge ends; another shows ≤ 99 % while the charge pin is active, 100 % when power is present and the pin goes inactive, kept until the cable goes; its level rises only on power and falls only on battery | [S (Rockbox power management and InfiniTime battery controller, public code, behaviour only)] | `NOTES:research` |
| F.031301-15 | Stock battery formula mV = raw × 5000 / 1024; level thresholds 3450 / 3540 / 3666 / 3774 / 3964 mV; below 3450 mV for 21 samples → low-battery message | [V stock V1.7.8] | `STOCK:V1.7.8` |

## 3. Derivation
**3.1 Why 4.35 V.** A 4.2 V cell cannot read 4.29 V at rest; the label's 3.8 V nominal is the 4.35 V class [D from F.031301-2, F.031301-3].
Confidence high; the exact curve of `923033` comes from relatives (± 5 points) [D].
**3.2 Resolution limit.** In 45-20 %: 3 mV per point against 4.9 mV per step → 1.6 points per step; an 0.45 Ω path (old, or near 0 °C)
at 115 mA costs 52 mV ≈ 17 points of apparent error there [D]. Averaging helps only if the noise dithers (≥ ~1 step) [S ADC theory].
So ± 5 points is the floor by voltage [D; condition: the curve shape of F.031301-5 holds for this cell, T.03.252-W].
**3.3 Charging lift and the CV tail.** Reading = V_cell + ΔI × R_path; with the thermally limited current (0.55-0.72 A, A3.12.01 § 3.1)
and R_path 0.15-0.20 Ω the lift is 100-140 mV; it falls to 0 when the current stops [D]. The CV tail: the current decays with
τ = R_path × C_eff, C_eff ≈ 0.93 Ah/V at the top of the curve (= 3,350 F): τ ≈ 8.4 min at 0.15 Ω, 11.2 min at 0.20 Ω; from full current to
the 1/10 end is ln 10 = 2.3 τ ≈ 19-26 min as a minimum; diffusion makes 30-45 min more likely [D].
**3.4 Path resistance from the charge lift (home of R_path).** Without the cable the cell supplies the system (≈ 115 mA, M5's monitor
screen running [U exact]); with the cable and load sharing (A3.13.04 F.031304-9) the system runs from VBUS and the cell takes the charge
current. So the current step at the cell is ΔI = I_chg + I_sys. I_chg at a 3.8 V cell is thermally limited: 85 / (118 × 1.2) = 0.60 A in a
35 °C case, 95 / (118 × 1.2) = 0.67 A at 25 °C (A3.12.01 § 3.1; never measured, T.03.249-B). ΔI = 0.72-0.79 A, lift 125-140 mV (F.031301-8):
R = 125 / 0.79 = 0.16 Ω to 140 / 0.72 = 0.20 Ω [D]. Quoted as **0.15-0.20 Ω**: the lift contains polarisation as well as the ohmic drop,
so the true ohmic R is at most this. Conditions: a linear charger at its thermal limit (if the ISET resistor caps the current lower, R is
higher: with ΔI = 0.6 A, 0.23 Ω); V_BUS 5.0 V; the candidate's θ_JA (U on this board). The older "0.15 Ω over ~0.9 A" assumed a current
the thermal limit does not allow. Consequences: BAT_LOAD_MV = 115 mA × R_path = 17-23 mV (a range; today's 18 mV is its low end; 5 mV
is ~2 points in 45-20 %); the margin table that uses R_path lives in A3.14.01 D2.
**3.5 The smaller lift near the top.** ~100 mV near 4.15 V (F.031301-13) with 0.15-0.20 Ω means ΔI ≈ 0.5-0.67 A there, not 0.8 A: either
the ISET setting is below 800 mA or the case was warm; T.03.249-B settles it [D].

## 4. Hardware constraints
| id | constraint | trace | cost to follow (RAM · code · cycles · battery) | cost of breaking it | design status |
| --- | --- | --- | --- | --- | --- |
| R.031301-1 | A percentage from this cell's voltage must use a 4.35 V-class open-circuit table and correct an on-battery reading by I_play × R_path (17-23 mV) before the lookup (the table and constant chosen: C4.04.02 Software fuel gauge: the right curve, resistance, relaxation) | § 3.1, § 3.4 | 92 B table [E] · ~80 B code [E] · one lookup per sample · 0 | 6-14 points high, "20 %" at ~7 % | WORKING |
| R.031301-2 | The percentage cannot carry a safety decision (± 5 points, worse cold or aged): warning and power-off use voltage, not percent | F.031301-12, § 3.2 | 0 · 0 · 0 · 0 | a curve error moves a safety decision | SETTLED (forced by F.031301-12) |
| R.031301-3 | While charging the reading overstates the cell by the lift (100-140 mV) and from ~4.32 V says nothing about the last ~10 %: a percentage from voltage alone cannot reach 100 % correctly; only the charger's end (STAT, A3.12.02) with a high reading can (the display rules: C4.04.05 Charge indication) | § 3.3, F.031301-13 | ~12 B RAM [E] · ~150 B code [E] · per sample · 0 | 100 % shown at ~86 % | WORKING |
| R.031301-4 | A single reading swings by more than a point (steps of 1.6 points, load pulses, relaxation: A3.13.03), so a shown level needs filtering; which filter and which direction rules is C4.04.02's | F.031301-12, F.031301-14 | ~8 B RAM [E] · ~60 B code [E] · per sample · 0 | the number rising on battery or jittering | WORKING |

## 5. Edge cases
| id | situation | required behaviour | test id |
| --- | --- | --- | --- |
| E.031301-1 | Cold cell (0 °C) or aged cell | a larger load drop; ± 5 points worse; decisions stay voltage-based | T.03.252-W |
| E.031301-2 | Start after a day off | the first reading may be off by the relaxation; a stored level, if within 10 points and off < 1 day, is the better start (choice: C4.04.02) | none |
| E.031301-3 | A reading taken while charging used for a decision | never ([A3.12.01 Charger: identity and behaviour](../12-charger/01-identity-and-behaviour.md) R.031201-4) | none |

## 6. Optimisations
| id | change | gain | cost (RAM · code · cycles · battery) | confidence | prerequisite | used by (B/C document) |
|---|---|---|---|---|---|---|
| O.031301-1 | Replace the table with a measured rundown log of this cell | ± 5 → ± 2-3 points | one device session · 0 code change beyond the table | high | T.03.252-W | C4.04.02 Software fuel gauge: the right curve, resistance, relaxation |
| O.031301-2 | Per-device ADC gain learned at the end of charge (float 4.35 V ± 1 %) | removes the ± 2-3 % chain error (≈ ± 100 mV at 4 V) | 4 B stored [E] · ~60 B code [E] · once per charge · 0 | medium (part identity U) | A3.12.02 O.031202-1 | C4.04.03 The player cannot measure its own consumption |

## 7. Corruption modes
None for data: the table is constant; a wrong table shows a wrong number only.

## 8. Protection and security
None: the percentage has no security role, since decisions use voltage ([A3.13.04 Battery: low voltage, load peaks and cold cells](04-low-voltage-and-peaks.md)).

## 9. Open questions
| Q | test id (R2) | expected | refuting | what it decides |
|---|---|---|---|---|
| Rundown curve of this cell | T.03.252-W | full charge, cable out, music, screen off, mV each minute: 50 % of run time at 3817 ± 30 mV, 20 % left at 3716 ± 25 mV | half-time reading < 3770 or > 3870 mV: the log replaces the table | R.031301-1, F.031301-4 |
| Lift and charge current together (R_path) | T.03.249-B | at ~3.8 V, screen off: USB meter 0.6-0.8 A and a lift of 125-140 mV → 0.15-0.20 Ω | a current ≥ 0.9 A (R < 0.15 Ω) or ≤ 0.5 A (R > 0.25 Ω) | F.031301-8, § 3.4, BAT_LOAD_MV |
| Charge curve and STAT | T.03.248-W | mV rises to 4310-4360, stands 20-60 min, then STAT 0 → 1 ([A3.12.02 Charger: the STAT pin (GPIO2_3)](../12-charger/02-stat-pin.md)) | STAT high below 4250 mV | R.031301-3, F.031301-13 |

## 10. Cross-links
- [A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](../../physics/08-energy-storage-and-heat/01-li-ion-cells.md) — the laws behind the curve and the resistance.
- [A1.08.02 Capacity math: usable charge and energy, sensitivity per milliamp, off-state arithmetic, self-measurement limits](../../physics/08-energy-storage-and-heat/02-capacity-math.md) — what a mAh and a mV are worth.
- [A2.13.03 SARADC channels: battery, key ladder, spare inputs](../../chip/13-saradc/03-channels.md) — the battery channel and its step.
- C4.04.02 Software fuel gauge: the right curve, resistance, relaxation — the gauge built on this table.
- C4.04.05 Charge indication — the percentage while charging.
- C1.01.34 Battery gauge (voltage on ADC channel 0) — the driver entry for the reading.
- [A3.14.01 Regulators and rails](../14-regulators-and-rails/01-ldo-and-rails.md) — the one battery-margin table, which uses R_path from § 3.4.
- [A3.12.01 Charger: identity and behaviour](../12-charger/01-identity-and-behaviour.md) — the thermally limited charge current behind § 3.4.
- [A3.13.03 Battery: relaxation after a cable change](03-relaxation.md) — why a reading after a cable change misleads.
- [A3.13.04 Battery: low voltage, load peaks and cold cells](04-low-voltage-and-peaks.md) — the low end of the curve.
- [A3.12.02 Charger: the STAT pin (GPIO2_3)](../12-charger/02-stat-pin.md) — the end of charge.

## 11. Sources

### Public sources (source keys; titles, revisions and sha256 in R3.00.15)
| key | document |
|---|---|
| `BOARD:recon` | AP30 board reconstruction: photos, parts list, nets |
| `NOTES:research` | AP30 project research notes (electronics, parts, power; 2026-12-31 to 2027-01-01; private); their conclusions are re-derived in § 3 where used |
| `REC:M5` | device record M5 "M5 self-test: live input and power monitor (T3)", run 2026-11-29; munix docs/m5.md @8e4d7b4 (public) |
| `REC:M5b` | device record M5b "M5b: input service, power-off and charge screen (M5 part 2, T3)", run 2026-11-29; munix docs/m5b.md @8e4d7b4 (public) |
| `STOCK:V1.7.8` | Hidizs stock firmware V1.7.8 (HIFIYF18.IMG, sha256 c7601873…9840) and V1.8.3 (HIFIYF23.IMG); behaviour described in prose |
| `CODE:munix@8e4d7b4` | MUNIX source at munix@8e4d7b4 (public release on main) |
| `DS:SC70562x` | Southchip SC70562x data sheet (© 2022, no revision printed; distributor copy), sha256 537ae924…ccb; for the candidate part only |
