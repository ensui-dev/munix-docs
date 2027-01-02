# A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing

> A1.08.01 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** What does a lithium-ion cell's voltage say about its charge, how much does it sag under load, and how do
temperature and age change both?
**Answer.** At rest a cell's open-circuit voltage (OCV) is a fixed function of its state of charge for its chemistry class; under
load it drops by I·R_path at once and by a slower polarisation that relaxes over minutes to hours. The AP30's cell is a 4.35 V-class
cell (home [A3.13.01 Battery: the cell and its charge curve](../../board/13-battery-and-protection/01-cell-and-percent-curve.md)); its relative OCV curve puts 50 % at 3835 mV, 20 % at 3734 mV and 2 % at 3458 mV, with a nearly flat
≈ 3 mV per % between 45 % and 20 %, where one battery-ADC step (≈ 4.9 mV) is 1.6 points: voltage alone is good to about ± 5 points
there. The whole path resistance (cell, protection, wires) is 0.15-0.20 Ω new and warm, × 1.5 per 10 K colder and about × 2 after
~100 cycles. So a battery threshold is a **loaded** voltage at a stated load, never a reading taken while charging, and margins grow
when the cell is cold or old.
**Status:** laws [S]/[D]; cell class [S rel] + [M]; curve [S rel] ± 5 points (T.03.252-W); threshold values OPEN C-12.

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010801-1 | Cell label `923033 3.8V 1200mAh 4.56Wh` (another unit's filing: 3.8 V 1300 mAh 4.94 Wh); Li-polymer, soldered, three wires (BAT+, BAT−, NTC). (home: [A3.13.01 Battery: the cell and its charge curve](../../board/13-battery-and-protection/01-cell-and-percent-curve.md)) | [M photo] | REC:board photos (AP30 teardown) |
| F.010801-2 | 3.8 V-nominal cells are charged to 4.35 V: two 3.8 V cell sheets (385 mAh, 4200 mAh) state 4.35 V charge and 3.0 V cut-off. Our full cell reads 4.29 V on battery and 4.30 V with the cable, which a 4.2 V cell cannot. | [S rel: 3.8 V cell sheets] + [M] | cell datasheets (relatives); REC:M5 2026-11-29 |
| F.010801-3 | Two independent 4.35 V phone cells (25 °C) agree within 20 mV over 5-100 %; a 4.40 V cell has the same shape below 50 %. | [S rel: phone-cell OCV tables] | public device-tree battery tables of three phones (LG M216, Longcheer L8150, ASUS Z00T) |
| F.010801-4 | OCV table (mean of the two 4.35 V cells, open circuit; expected reading while playing ≈ 17-23 mV lower, § 3.3): 100 % 4336; 90 % 4207; 80 % 4097; 70 % 3998; 60 % 3918; 50 % 3835; 40 % 3794; 30 % 3768; 20 % 3734; 13 % 3686; 10 % 3677; 5 % 3642; 3 % 3540; 2 % 3458. Raw pairs: 100: 4342/4330; 90: 4206/4208; 80: 4094/4100; 70: 3994/4001; 60: 3916/3919; 50: 3831/3839; 40: 3789/3798; 30: 3769/3767; 20: 3740/3729; 13: 3684/3688; 10: 3674/3680; 5: 3643/3641; 3: 3542/3537; 2: 3458/3457. | [S rel] / [D] | as F.010801-3 |
| F.010801-5 | A table shaped for a 4.2 V cell (100 % at 4180 mV) read against this cell shows 100 % for about the first tenth, then 6-10 points high, 11-14 points high between 30 % and 5 %, and "20 %" with about 7 % left. munix@8e4d7b4 no longer uses it: its table starts at 4300 mV = 100 % (§ 5, E.A10801-7). | [D] from F.010801-4; [V code] | munix@8e4d7b4:services/power/battery.c:10-15 |
| F.010801-6 | Open-circuit table for this cell class, mV / %: 4300/100 4255/95 4207/90 4150/85 4097/80 4048/75 3998/70 3959/65 3918/60 3869/55 3835/50 3812/45 3794/40 3780/35 3768/30 3754/25 3734/20 3710/16 3686/13 3677/10 3663/6 3642/5 3600/4 3540/3 3458/2 3331/1 3200/0 (mean of the two cells; 100 % and 95 % moved down to what our full cell reads); looked up at `reading + load correction` on battery. Exact curve of the `923033` is relative only: expect ± 5 points; if wrong, only the number shown is off. (home: [A3.13.01 Battery: the cell and its charge curve](../../board/13-battery-and-protection/01-cell-and-percent-curve.md)) | [S rel] + [M] + [D] / [U] | as F.010801-3; REC:M5 |
| F.010801-7 | Resistance of relatives: cell alone at 1 kHz AC ≤ 60 mΩ (4200 mAh, 3.8 V) and ≤ 80 mΩ (385 mAh, 3.8 V); a 3.8 V 1200 mAh cell page ≤ 60 mΩ; a 1200 mAh pack with protection board ≤ 180 mΩ (search extract only). | [S rel] | cell datasheets and a pack listing (relatives) |
| F.010801-8 | Our whole path: 3789-3803 mV without, 3912-3930 mV with the cable (~125-140 mV lift); with a charge current of 0.55-0.72 A (thermally limited, [A1.08.03 Charging: CC/CV, the linear charger's thermal limit, what the SoC sees and cannot control](03-charging.md)) plus ~0.115 A of load, R_path ≈ **0.16-0.20 Ω**; the lift includes polarisation, so this is an upper bound on the ohmic part. The earlier "0.15 Ω" assumed ~0.9 A of charge current, which the charger does not reach. | [M REC:M5 R1 2026-11-29, one unit, room temperature] / [D] | REC:M5; § 3.3 |
| F.010801-9 | Impedance × 1.5 for every 10 °C colder; about doubles in ~100 cycles (low-frequency part); no figure for LiCoO₂-class pouch cells [U]. OCV at 0 °C within ~25 mV of 25 °C (40 mV at 65-70 %); at −20 °C up to 165 mV lower. | [S] (impedance) / [S rel] (OCV vs temperature, the 4.40 V cell) | TI application material on battery impedance (SLYP819); as F.010801-3 |
| F.010801-10 | Average current while playing ≈ 1200 mAh / 10-11 h ≈ 115 mA (battery side), so readings sit 17-23 mV below open circuit (115 mA × 0.15-0.20 Ω). | [D] from [S] reviews | § 3.3 |
| F.010801-11 | Battery measurement: SARADC channel 0, 10-bit, ENOB 9.8-9.9 bits; the divider ratio in front of it is 2:1 on Rockchip's evaluation board and on a sister player, not traced on the AP30 (a 1.52:1 reading is also open); at 2:1, mV = raw × 5000/1024 (4.88 mV per step). No coulomb counter or fuel-gauge chip on the board. (homes: [A2.13.01 SARADC block, clock and conversion timing](../../chip/13-saradc/01-block-and-timing.md), [A3.13.01 Battery: the cell and its charge curve](../../board/13-battery-and-protection/01-cell-and-percent-curve.md); ADC law [A1.06.07 SAR ADCs: sampling capacitor, settling vs source impedance, reference and ratiometry](../06-analog-and-audio-physics/07-sar-adcs.md)) | [V prelim DS V1.8 t3-6] (ENOB) · [S EVK] + [U AP30] (divider, C-12) | RKNanoD DS V1.8 t3-6; EVK schematic |
| F.010801-12 | Li-ion at 0 °C typically delivers 80-90 % of its 25 °C capacity at low rates; LiCoO₂-class pouch cells typically retain ~80 % after 300-500 full cycles; impedance rises faster than capacity falls; self-discharge ~1-3 % per month at room temperature plus the protection IC's drain. | [S] | general Li-ion behaviour (battery handbooks) |
| F.010801-13 | Relaxation after a current change: complete relaxation in about 2000 s in TI's example; a study of commercial cells (NMC and LFP, relatives) found points where 4 h was not enough, with no fixed rule. (display rules: [A3.13.03 Battery: relaxation after a cable change](../../board/13-battery-and-protection/03-relaxation.md)) | [S] / [S rel] | TI SLYP819; Fernando & Dubarry, HNEI 2023 |
| F.010801-14 | The thresholds that apply this law are C4.04.01 Battery cut-off and the write fence's: at munix@8e4d7b4 warning 3620 mV (~5 %, ~30 min), last-minutes mode below 3560 mV, off 3450 mV (≈ 2 % under ~115 mA), floor 3350 mV (≈ 1 %), boot refusal below 3300 mV, no flash write below 3400 mV, load correction 18 mV, settle 3 s. The curve falls off a cliff below 3640 mV (5 % → 2 % is 180 mV). A public player firmware family uses 3400 mV off and 3470 mV "no more disk writes". | [V code] / [D] / [S] | munix@8e4d7b4:services/power/include/munix/battery.h:34-56; Rockbox battery settings |

## 3. Derivation

### 3.1 OCV is a property of the chemistry, not of the cell's size
*Statement.* At rest, a cell's terminal voltage equals the difference of its electrodes' equilibrium potentials at the present lithium
content, so OCV(SoC) is shared by all cells of one chemistry and charge class (here 4.35 V graphite / LiCoO₂-class) to within tens of mV.
*Assumptions.* Equilibrium (no current for long enough, § 3.4) [S]; the same electrode materials and voltage window [S].
*Evidence.* Two unrelated 4.35 V cells agree within 20 mV over 5-100 % and a 4.40 V cell has the same shape below 50 % (F.010801-3).
*Consequence.* The relative table (F.010801-4/6) applies to our cell to ± 5 points; a 4.2 V-class table is systematically wrong for it
(F.010801-5). *Breaks if* the cell is not LiCoO₂-class (the 4.29 V full reading, F.010801-2, rules out a 4.2 V cell but not every
4.35 V chemistry).

### 3.2 Mean voltage over the table
*Derivation* [D]: trapezoid over **every** table point from 2 % to 100 % (segments 2-3-5-10-13-20-30-…-100, span 98 points), open
circuit: **3903 mV**. Under ~115 mA (−17 to −23 mV, § 3.3): ≈ 3880-3886 mV. (The first version divided a 2-100 % span by 10 and got
3892 mV, and then "checked" it against the label; the label's 4.56 Wh is simply 1.2 Ah × 3.80 V nominal, so no check follows from it.)
Capacity arithmetic is [A1.08.02 Capacity math: usable charge and energy, sensitivity per milliamp, off-state arithmetic, self-measurement limits](02-capacity-math.md)'s.

### 3.3 Terminal voltage under load: ohmic drop plus polarisation
*Statement.* V_term = OCV(SoC) − I·R_path − η_pol(t), with R_path the ohmic path (cell + protection FETs + wires) and η_pol a slower
polarisation (charge transfer, diffusion) that builds over seconds to hours.
*R_path from the cable lift* [D]: ΔV = 125-140 mV over ΔI = I_chg + 0.115 A; with I_chg = 0.55-0.72 A (the linear charger is thermally
limited, [A1.08.03 Charging: CC/CV, the linear charger's thermal limit, what the SoC sees and cannot control](03-charging.md)), ΔI = 0.67-0.84 A → R = 0.15-0.21 Ω; stated as **0.15-0.20 Ω**, an upper bound on the ohmic part because the
lift includes polarisation. The charge current itself is [U] until the bench test (T.03.252-W adds it).
*Instances* [D]: at 115 mA the load correction is 17-23 mV (munix@8e4d7b4 uses 18 mV, the low end); at 0.45 Ω (old or near 0 °C) 52 mV:
small above 50 %, but on the 3 mV/% plateau it is 17 points.
*Peak against the rail* [D]: thresholds are already loaded at ~115 mA, so a peak of 300 mA (backlight full + storage write + both cores
busy) adds only (0.300 − 0.115) A × R: 28-37 mV new (0.15-0.20 Ω), 83 mV aged (0.45 Ω). The rail margin at the peak, starting from the
3450 mV loaded cut-off and assuming the 3.3 V IO rail is an LDO from the cell [U]: 3450 − 0.185·R − V_do − 2970 mV = **≈ 0.30 V** for a new
cell (R 0.15 Ω, V_do 0.15 V) and **≈ 0.15 V** for an aged one (R 0.45 Ω, V_do 0.25 V). This is the one formula for the minimum battery
voltage; its reference (loaded at ~115 mA), the dropout range and the margin table are [A3.14.01 Regulators and rails](../../board/14-regulators-and-rails/01-ldo-and-rails.md)'s, and every other document links it.
*Consequence.* A threshold is defined as a loaded voltage at a stated load, and a reading at rest overstates the loaded voltage by
I·R_path.

### 3.4 Relaxation: why 3 s is not enough
*Statement.* After a current step the ohmic part changes at once but η_pol relaxes with time constants of minutes to hours (diffusion),
so the voltage keeps drifting long after the step.
*Consequence* [D]: a 3 s settle covers only the ohmic step (F.010801-13); on the plateau 30 mV of unrelaxed polarisation is 10 points.
Safety decisions (power-off) may use the 3 s rule because a high reading only delays them while it falls; the displayed number must
follow slowly ([A3.13.03 Battery: relaxation after a cable change](../../board/13-battery-and-protection/03-relaxation.md)).

### 3.5 Resolution of voltage-based state of charge
*Derivation* [D]: on the plateau the slope is ~3 mV per % (F.010801-4, 45 % → 20 %); one ADC step at the 2:1 divider = 4.88 mV
(F.010801-11) = 1.6 points; with the curve's own ± 5-point uncertainty and temperature drift, voltage alone is good to about
**± 5 points** there, worse cold or old; averaging helps with the ADC step only if there is noise. *Condition:* the 2:1 divider [U]; at
1.52:1 a step is 3.7 mV (1.2 points) and the conclusion is unchanged.

### 3.6 Measuring the path resistance in use (sag estimator)
*Statement.* R_path ≈ ΔV/ΔI from readings at two known loads.
*Derivation* [D]: with a ~35 mA backlight step and 4.88 mV ADC steps one reading resolves R to ± 4.88/35 = **± 0.14 Ω**; 20 averaged
pairs give **± 0.03 Ω** (÷ √20, if the errors are independent). Use: a larger warning margin when the sag per mA is large (cold, old).
*Condition:* the backlight step must be the only load change during the pair (core and storage activity vary by tens of mA).

### 3.7 Temperature and age
*Statement.* Cold raises R (× 1.5 per 10 K) and lowers the deliverable capacity (80-90 % at 0 °C, low rates); age doubles the
low-frequency impedance in ~100 cycles while capacity falls more slowly (~80 % after 300-500 cycles) (F.010801-9/12).
*Consequence* [D]: the loaded cut-off fires earlier when cold or old (correct: the sag, not the energy, is the risk); at −10 °C (the
SoC's lower ambient limit, DS V1.8, preliminary) both effects compound; OCV itself moves little down to 0 °C (≤ 25-40 mV), so the curve
stays usable while the load correction must grow.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010801-1 | A battery voltage means something only as a **loaded** value at a stated load: a reading must be load-corrected (a fixed correction or a measured R_path) before it is compared with a threshold, and a reading taken while charging is inflated by I_chg·R_path (~100-140 mV) and cannot serve a level decision. The threshold values: C4.04.01 Battery cut-off and the write fence (C-12). | § 3.3; F.010801-8 | RAM 2 B (correction) · code ≈ 20 B [D] · cycles < 10 per reading · battery 0 | cut-off too late under load (brown-out during a write) or too early at rest | WORKING (principle) · OPEN C-12 (values) |
| R.010801-2 | State of charge follows from voltage only through a curve of the right chemistry class (4.35 V here), and then only to about ± 5 points on the plateau; so warning and power-off must be decided on voltage, not on a percentage. The curve and its display: C4.04.02 Software fuel gauge: the right curve, resistance, relaxation. | § 3.1, § 3.5; F.010801-5/6 | RAM 0 · code 92-108 B for a 23-27-point table [D] · cycles ≈ 25 compares per lookup · battery 0 | "20 %" shown with 7 % left; a cut-off tied to a wrong percentage | WORKING |
| R.010801-3 | The sag per mA grows × 1.5 per 10 K colder and about × 2 with age, so any fixed margin is right for one temperature and age only; margins that must hold cold or old scale with a measured sag (§ 3.6). The choice of margin: C4.04.02 Software fuel gauge: the right curve, resistance, relaxation. | § 3.6, § 3.7 | RAM 4 B · code ≈ 60 B [D] · cycles ≈ 50 per backlight change · battery 0 | brown-outs on cold days and old cells | WORKING |
| R.010801-4 | After a current change the voltage relaxes for minutes to hours: only the ohmic step settles within seconds. A decision that must not wait can use the fast settle (a high reading only delays it); a displayed number must follow slowly. Display rules: [A3.13.03 Battery: relaxation after a cable change](../../board/13-battery-and-protection/03-relaxation.md); the service: C4.04.02 Software fuel gauge: the right curve, resistance, relaxation. | § 3.4; F.010801-13 | RAM 4 B · code ≈ 40 B [D] · cycles 0 · battery 0 | a number that jumps and then falls for half an hour | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010801-1 | Cold cell (0 to −10 °C) | deeper sags; the loaded cut-off fires earlier (correct); warning margin grows (R.010801-3) | T.03.252-W |
| E.010801-2 | Aged cell (R × 2) | as cold for sag; capacity lower; percent curve still valid in shape | — |
| E.010801-3 | Reading taken just after unplugging | still high by 15-50 mV for minutes → decisions may use it after 3 s; the display must not jump | T.03.253-W |
| E.010801-4 | Reading while charging | inflated by I_chg × R_path (~100-140 mV): never for cut-off or level decisions | — |
| E.010801-5 | Load peak on a low cell (300 mA) | +28-83 mV of sag over the loaded threshold (§ 3.3): peaks staggered (C4.04.04 Current peaks on a low or cold cell) | — |
| E.010801-6 | Battery ADC referenced to the 3.3 V rail | readings flatten near 3.45 V once the regulator drops out → thresholds blind (C-12) | T.03.024-W (home [A1.06.07 SAR ADCs: sampling capacitor, settling vs source impedance, reference and ratiometry](../06-analog-and-audio-physics/07-sar-adcs.md) / [A2.13.02 SARADC reference: what the converter measures against](../../chip/13-saradc/02-reference.md)) |
| E.A10801-7 | A 4.2 V-class table used for this cell | up to 14 points high, 100 % for the first tenth (F.010801-5) | T.03.252-W |
| E.A10801-8 | The divider ratio is not 2:1 (1.52:1) | every mV conversion is off by the ratio error; thresholds in mV then sit at other cell voltages | T.01.615-C (continuity, divider values) |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010801-1 | A 4.35 V-class table with a load correction | displayed level right to ± 5 points instead of up to 14 points high | RAM 0 · code 92-108 B [D] · cycles ≈ 25 compares per lookup · battery 0 | C4.04.02 Software fuel gauge: the right curve, resistance, relaxation (munix@8e4d7b4 has it, 23 points) | WORKING |
| O.010801-2 | Sag estimator from backlight on/off pairs | cold or old cells get a larger warning margin automatically | RAM 4 B · code ≈ 60 B [D] · cycles ≈ 50 per backlight change · battery 0 | C4.04.02 Software fuel gauge: the right curve, resistance, relaxation | WORKING |
| O.010801-3 | Replace the relative table with the measured rundown curve | removes the ± 5-point relative-cell error | RAM 0 · code 0 (same table size) · cycles 0 · battery 0 (one device session) | C4.04.02 Software fuel gauge: the right curve, resistance, relaxation | PENDING T.03.252-W |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010801-1 | a flash write in progress; settings; library index | the loaded voltage sags below the regulators' dropout during a commit (cold or old cell, coincident peaks) → brown-out ([A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](04-regulators.md)) | boot without the clean-shutdown mark; record CRCs | discard invalid records | R.010801-1/3; no commit below the write fence (C4.04.04 Current peaks on a low or cold cell); staggered peaks |
| C.010801-2 | the owner's decisions based on the shown level | wrong curve class or an unrelaxed reading | — | — | R.010801-2/4 |

## 8. Protection and security

None specific to the cell physics: no software path writes to the cell or its protection board, whose own circuit guards
over-discharge ([A3.13.02 Battery: the protection PCB](../../board/13-battery-and-protection/02-protection-pcb.md)); a drain attack is an energy-accounting matter (C4.03.07 Per-task energy accounting and drain throttling).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Is the 4.35 V relative curve right for our cell, and what is the charge current? | **T.03.252-W**: full charge, cable out, music at the usual volume, screen off; log mV every minute until power-off (with the software fuel-gauge integral); before unplugging, log the charge current with a USB meter | 50 % of the run time at 3817 ± 30 mV; 20 % left at 3716 ± 25 mV; total 11-14 h; charge current 0.55-0.72 A | half-time reading below 3770 or above 3870 mV; total < 10 h; charge current outside the range | the curve (O.010801-3); R_path and the load correction (F.010801-8); runtime model ([A1.08.02 Capacity math: usable charge and energy, sensitivity per milliamp, off-state arithmetic, self-measurement limits](02-capacity-math.md)) |
| How long does the cell relax after unplugging? | **T.03.253-W**: unplug at ~60 % while charging, screen off, log for 40 min at rest load | mV falls another 15-50 mV after the first 3 s, most of it in 10 min; the displayed number never rises | flat within 5 mV after 3 s | R.010801-4 |
| What is the battery ADC referenced to, and what is the divider ratio? | T.03.024-W (C-12; with [A1.06.07 SAR ADCs: sampling capacitor, settling vs source impedance, reference and ratiometry](../06-analog-and-audio-physics/07-sar-adcs.md) / [A2.13.02 SARADC reference: what the converter measures against](../../chip/13-saradc/02-reference.md)); divider by continuity (T.01.615-C) | ∓ 4 % shift with the reference trim; a traced 2:1 | no change (the rail is the reference); another ratio | C-12; F.010801-11 |

## 10. Cross-links

- **Up:** [A3.13.01 Battery: the cell and its charge curve](../../board/13-battery-and-protection/01-cell-and-percent-curve.md) — the cell, its label and the percent curve in use; [A3.13.02 Battery: the protection PCB](../../board/13-battery-and-protection/02-protection-pcb.md) — the protection board that guards
  over-discharge; [A1.06.07 SAR ADCs: sampling capacitor, settling vs source impedance, reference and ratiometry](../06-analog-and-audio-physics/07-sar-adcs.md) — SAR ADC settling, ratiometry and the reference trap behind the battery reading.
- **Down:** C4.04.01 Battery cut-off and the write fence — the cut-off, warning and floor thresholds that apply R.010801-1; C4.04.02 Software fuel gauge: the right curve, resistance, relaxation — the fuel gauge, curve
  lookup, sag estimator and slow display; C4.04.04 Current peaks on a low or cold cell — staggering load peaks and the write fence; [A3.13.03 Battery: relaxation after a cable change](../../board/13-battery-and-protection/03-relaxation.md) — how fast the shown
  level may follow after a cable change; [A3.13.04 Battery: low voltage, load peaks and cold cells](../../board/13-battery-and-protection/04-low-voltage-and-peaks.md) — low voltage and peaks on this board; C10.01.01 Brown-out — what a brown-out does
  when a threshold is missed.
- **Sideways:** [A1.08.02 Capacity math: usable charge and energy, sensitivity per milliamp, off-state arithmetic, self-measurement limits](02-capacity-math.md) — capacity arithmetic and runtime from these voltages; [A1.08.03 Charging: CC/CV, the linear charger's thermal limit, what the SoC sees and cannot control](03-charging.md) — charging, the thermally limited
  current behind the 0.15-0.20 Ω estimate; [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](04-regulators.md) — regulator dropout and the 2.97 V IO floor; [A3.14.01 Regulators and rails](../../board/14-regulators-and-rails/01-ldo-and-rails.md) — the one
  minimum-battery-voltage formula and margin table; R1.01.12 C-12 Battery thresholds: 3400 vs 3450 mV, and a possibly blind ADC — conflict C-12 on the thresholds.

## 11. Sources

- RKNanoD DS V1.8 t3-6 (SARADC, preliminary); TI battery-impedance application material (SLYP819); Fernando & Dubarry, relaxation of
  commercial Li-ion cells, HNEI 2023; public device-tree battery tables of three phones (4.35 V / 4.40 V cells); general Li-ion
  behaviour (battery handbooks); Rockbox battery settings; munix@8e4d7b4 services/power/battery.c, services/power/include/munix/battery.h;
  REC:M5 (munix@8e4d7b4: tests/results/2026-11-29-m5-ap30.toml and its M5 test page).
