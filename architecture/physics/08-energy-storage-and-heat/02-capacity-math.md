# A1.08.02 Capacity math: usable charge and energy, sensitivity per milliamp, off-state arithmetic, self-measurement limits

> A1.08.02 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** How much charge and energy can the player use, what is one milliamp worth in minutes, how long does a switched-off
player keep its charge, and what can the player measure of its own consumption?
**Answer.** To the 3450 mV loaded cut-off (≈ 2 % left) a new cell gives **≈ 1176 mAh ≈ 4.5 Wh**. Whether runtime is charge-limited
(t = Q/I) or energy-limited (t = E/P) depends on the regulators, whose topology is unknown, so every battery figure is given for both.
Stock playback averages 105-122 mA single-ended and 138-159 mA balanced (battery side). Since t = Q/I, a saving ΔI at current I gains
Δt = Q·ΔI/(I·(I − ΔI)): at 112 mA, **1 mA ≈ 5.7 min**, 10 mA ≈ 62 min, 25 mA ≈ 3 h. A player switched off at the cut-off keeps its
last ~24 mAh for **about 14-27 days** (self-discharge plus drain) before the cell's protection disconnects it. From its own voltage the
player resolves its consumption only to **≈ 60 mA** over an hour on an absolute curve, or 20-30 mA as a difference in one region;
energy decisions need an external meter.
**Status:** arithmetic [D]; inputs WORKING (reviewers' runtimes [S], curve [S rel], topology [U]).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010802-1 | Cell 1200 mAh, 4.56 Wh label, 4.35 V class; OCV curve with 2 % at 3458 mV, 50 % at 3835 mV, 100 % at 4336 mV (law and curve: [A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](01-li-ion-cells.md); cell: [A3.13.01 Battery: the cell and its charge curve](../../board/13-battery-and-protection/01-cell-and-percent-curve.md)). | [M photo] / [S rel] | F.010801-1..4 |
| F.010802-2 | The thresholds that apply (home C4.04.01 Battery cut-off and the write fence): at munix@8e4d7b4 warning 3620 mV, power-off 3450 mV (≈ 2 % left under load), floor 3350 mV, no flash write below 3400 mV. | [V code] | munix@8e4d7b4:services/power/include/munix/battery.h:34-56 |
| F.010802-3 | Published stock runtimes: 3.5 mm 9 h 37 min, 10-11 h, 11.2 h; 4.4 mm 7 h 25 min, 8-9 h, 8.1 h; Bluetooth 7+ h. Vendor specification: "standby 60 days". Screen-on time, volume, gain and format mix unknown. | [S] / [U] | published reviews of the AP30 (three reviewers); vendor specification list |
| F.010802-4 | No coulomb counter or fuel gauge on the board; the only measurement is SARADC channel 0, 10-bit, ENOB 9.8-9.9 bits, behind a divider that is 2:1 on the evaluation board and not traced on the AP30 (4.88 mV per step at 2:1). | [V prelim DS V1.8 t3-6] · [S EVK] + [U AP30] (divider, C-12) | RKNanoD DS V1.8 t3-6; F.010801-11 |
| F.010802-5 | Regulator topology unknown: buck-looking parts with inductors (U13 + L1, U14 + L2/L3) and LDO-looking SOT-23-5 parts (U12, U15, U16). (home: [A3.14.01 Regulators and rails](../../board/14-regulators-and-rails/01-ldo-and-rails.md); law: [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](04-regulators.md)) | [M photo] / [U] | board photographs |
| F.010802-6 | Buck converters in PFM/skip mode typically reach 80-90 % efficiency at tens of mA and fall to 50-70 % below ~1 mA; a regulator's own quiescent current (tens of µA) sets a floor. | [S] / [U] | typical buck data sheets |
| F.010802-7 | Path resistance 0.15-0.20 Ω new and warm (an upper bound on the ohmic part); × 1.5 per 10 K colder; about × 2 after ~100 cycles. | [M+D] / [S] | F.010801-8, F.010801-9 |
| F.010802-8 | Off-state loads. Inventory A: RTC 0.25 µA (0.55 µA with CLKOUT on) [S rel: PCF8563 Rev 11.1 § 1-2]; charger battery drain 0.25 µA [V SC70562x DS, for the candidate; identity U]; protection IC typically 3-6 µA [S, U]; regulator shutdown currents < 1 µA each [S, U]: ≈ 5-10 µA. Inventory B adds, if present: a battery divider 200 k + 200 k on BAT+ if unswitched (4.2 V / 400 kΩ = 10.5 µA [D from EVK values; AP30 values U]); the CS43198's VP current in its "off" state, 6 µA (DS1156F2 t3-17 row 1: VP = 3.6 V, all other supplies 0 V; wiring U); a JieLi chip on the cell [U]: ≈ 15-25 µA. (home of the budget: C4.03.04 Off and shelf) | [D] / [V] / [S] / [U] | see the row; CS43198 DS1156F2 t3-17 |
| F.010802-9 | Flat middle of the curve: dV/dSoC ≈ 3 mV per % (45 % → 20 %). | [D] | F.010801-4 |
| F.A10802-10 | Li-ion self-discharge at room temperature ≈ 1-3 % per month (12-36 mAh per month for this cell), plus the protection IC's drain. | [S] | general Li-ion behaviour; F.010801-12 |

## 3. Derivation

### 3.1 Usable charge and energy
*Derivation* [D]: the cut-off falls at ≈ 2 % (F.010802-2), so **Q_use ≈ 0.98 × 1200 = 1176 mAh** for a new cell at room temperature. The
mean OCV over every table point from 2 to 100 % is 3903 mV ([A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](01-li-ion-cells.md) § 3.2); loaded at ~115 mA (−17 to −23 mV) ≈ 3880-3886 mV, so
**E_use ≈ 1.176 Ah × 3.88 V ≈ 4.56 Wh** (the label's 4.56 Wh is 1.2 Ah × 3.80 V nominal: the agreement is a coincidence, not a check).
Cold or aged: fewer mAh deliverable (80-90 % at 0 °C) and an earlier loaded cut-off ([A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](01-li-ion-cells.md) § 3.7).
*Breaks if* the cut-off moves (C-12) or the relative curve is off (± 5 points → Q_use ± 60 mAh): T.03.252-W.

### 3.2 Charge-limited or energy-limited: the regulator decides
*Statement.* A rail fed by an **LDO** from the cell draws I_bat = I_rail + I_q, independent of V_bat: runtime t = Q_use/I. A rail fed by a
**buck** draws P_bat = P_rail/η(load), so I_bat = P_rail/(η·V_bat) rises as the cell empties: runtime t = E_use/P.
*The rail → battery factor, both corners* [D]: buck 1/η ≈ 1.1-1.25 (80-90 %); LDO from the cell V_bat/V_rail ≈ 1.15 for 3.3 V, 2.1 for
1.8 V, 3.2 for 1.2 V (at V_bat ≈ 3.8 V). Because light-load efficiency falls (F.010802-6), **deep idle states save less at the battery
than at the rail** on a buck: a 1 mW rail saving at 2 mA load may be only 1.4-2 mW at the battery; on an LDO the factor stays V_bat/V_rail
at every load. A battery-side figure (like the ≈ 400 mW of playback) must never be compared with a rail-side sum without one of these
factors, and every battery figure in the tree is given for both corners until the topology is known (T.01.811-C, T.01.812-B).

### 3.3 Average current from runtimes
*Derivation* [D], I_avg = Q_use/t, P = I × 3.87 V (battery side):

| Use | Runtime [S] | I_avg | P_avg |
|---|---|---|---|
| 3.5 mm, moderate volume | 9.6 h / 10.5 h / 11.2 h | 122 / 112 / 105 mA | 473 / 434 / 406 mW |
| 4.4 mm balanced | 7.4 h / 8.5 h / 8.1 h | 159 / 138 / 145 mA | 615 / 534 / 561 mW |
| Bluetooth | ≥ 7 h | ≤ 168 mA | ≤ 650 mW |

Balanced costs **+26-40 mA (+100-155 mW)** over single-ended when each reviewer's two runtimes are paired (159 − 122 = 37, 138 − 112 = 26,
145 − 105 = 40 mA); pairing the extremes instead gives 16-54 mA. The reviewers' volumes were unequal, so this bounds, not measures, the
balanced cost. The figures bound the average; they do not decompose it (C4.03.01 Playback, screen off does, with ranges).

### 3.4 Sensitivity: what one milliamp is worth
*Statement.* t = Q/I ⇒ dt/dI = −Q/I²; a finite saving ΔI at average I gives Δt = Q·ΔI/(I·(I − ΔI)).
*Proof.* Δt = Q/(I − ΔI) − Q/I = Q·ΔI/(I(I − ΔI)). ∎
*Table* at I = 112 mA (10.5 h) [D]:

| Saving at the battery | New runtime | Gain |
|---|---|---|
| 1 mA | 10.59 h | +5.7 min (+0.9 %) |
| 5 mA | 10.99 h | +29 min (+4.7 %) |
| 10 mA | 11.53 h | +62 min (+9.8 %) |
| 15 mA | 12.12 h | +97 min (+15.5 %) |
| 25 mA | 13.5 h | +3 h (+28 %) |
| 40 mA | 16.3 h | +5.8 h (+56 %) |

*Consequence.* A change below ~0.5 mA at the battery (< 3 min of playback) buys too little to carry code complexity or risk on its own;
above ~5 mA it pays for a design change.
*Breaks if* the load is energy-limited (buck): then ΔP/P replaces ΔI/I; the ranking of levers is unchanged.

### 3.5 Losses in the cell's own resistance
*Derivation* [D]: P_loss = I²·R: at 112 mA and 0.15-0.20 Ω, **1.9-2.5 mW (0.4-0.6 %)**; at 0.45 Ω (cold or aged) 5.6 mW. Peaks matter more
for sag than for energy ([A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](01-li-ion-cells.md) § 3.3: a 300 mA peak adds 28-83 mV over the loaded threshold). Smoothing the load gains negligible
energy (I²R on < 1 % of the budget); staggering peaks is for the sag.

### 3.6 Off, shelf and standby
*Off-state drain alone* [D]: inventory A (≈ 5-10 µA): 1176 mAh / 10 µA ≈ 13 years; inventory B (≈ 15-25 µA): ≈ 5-9 years. Either way the
drain alone is not what empties a stored player: self-discharge (12-36 mAh per month, F.A10802-10) is larger.
*After an automatic power-off at the cut-off* [D]: the remaining ~2 % (≈ 24 mAh) are consumed by self-discharge (12-36 mAh per month) plus
the drain (20 µA ≈ 14.4 mAh per month), 26-50 mAh per month in total, so the cell reaches the protection IC's over-discharge trip (DW01-class
~2.4-2.5 V [S]) after **≈ 14-27 days**. (The first version's "≈ 50 days" counted the drain only.) After a protection trip the RTC loses
time and the cell ages faster, so the cut-off threshold is also a **shelf-life** parameter: lowering it gains minutes of play and costs
days of shelf life.
*"60-day standby"* [D]: 1176 mAh / 1440 h = **0.82 mA** average: far above the off state and far below playback, so it must describe a
soft-standby state with the SoC alive (or self-discharge plus a margin) [D/U]; the deepest alive state is budgeted at 0.3-2.2 mA in
C4.03.03 Paused and standby.
*Input disagreement:* inventory A omits the divider and the DAC's VP; inventory B includes them conditionally; the shelf time above uses
B's 20 µA and depends on self-discharge far more than on the inventory.

### 3.7 Can the player measure its own consumption?
*Statement.* Only through the battery voltage: over a window Δt at current I the OCV falls by ΔV = (I·Δt/Q)·(dV/dSoC).
*What one hour shows* [D]: in the flat middle dV/dSoC ≈ 3 mV/% (F.010802-9): 1 h at 112 mA = 9.5 % = 29 mV; a 10 mA difference over 1 h =
0.85 % = **2.6 mV**, half an ADC step (F.010802-4). With noise ≳ 1 LSB, averaging N readings improves the ADC's resolution as 1/√N (1000
readings over the hour → ~0.15 mV in principle), but the curve's own uncertainty then dominates.
*Resolution on an absolute curve* [D]: reading the state of charge from the curve at both ends of the hour, the curve's ± 15 mV
uncertainty on a 3 mV/% slope is ± 5 % of state of charge = ± 59 mAh, i.e. **± 59 mA** over one hour.
*Resolution as a difference in one region* [D]: comparing two loads in the same part of the curve, only the slope's uncertainty δ matters:
ΔI ≈ δ·I; with δ = 20-25 % (3 ± 0.6-0.75 mV/% [U]) at I = 112 mA that is **22-28 mA**, the origin of the "20-30 mA" figure, valid only for
a relative measurement and only with that δ.
*Conclusion.* The player cannot resolve consumption differences below ≈ 20-30 mA (relative) or ≈ 60 mA (absolute) from its own readings
in an hour; energy decisions need an external USB power meter (with a full battery the system runs from USB through the load-sharing path,
so the meter reads the system) or a bench supply on the battery pads.
*Meter method* [D]: with a diode/MOSFET load-sharing path the system current passes through the meter, so differences in mA at the meter ≈
differences at the battery within ~± 15 % (regulators see 4.3-4.7 V instead of 3.6-4.3 V); absolute values are not battery values; wait
30 s after each change, note the 10 s mean; test images keep their battery-mode policies behind a test flag (otherwise "on external power"
behaviour changes the state measured).

### 3.8 A software fuel gauge (what can be built without a coulomb counter)
*Statement.* An **estimated** current can be integrated: each driver reports its power state (backlight duty, panel awake/asleep, DAC/amp
on/off, core clocks, storage active/asleep, Bluetooth on/off), a calibrated table maps state → mA (filled once from the meter campaign),
and ∫I dt accumulates between voltage readings; combined with the voltage curve (the voltage corrects drift, the model smooths noise),
"time left" reacts at once to a state change instead of after minutes [D].
*Cost* [D]: a table of ~20 entries (≈ 80 B), one accumulator (8 B), an update per state change (tens of cycles). Accuracy bounded by the
table (± 10-20 % per state [U]), corrected by the voltage over hours; the table is per board. The service that may build it: C4.04.02 Software fuel gauge: the right curve, resistance, relaxation.

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010802-1 | Runtime follows t = Q/I (or E/P on a buck), so the worth of a power saving is fixed by its **battery** current: < ~0.5 mA is worth less than 3 min of playback, > ~5 mA is worth half an hour. How levers are ranked by it: C4.02.01 Ranked levers. | § 3.4 | RAM 0 · code 0 · cycles 0 · battery 0 (a way to judge) | complexity spent for minutes, or hours left on the table | WORKING |
| R.010802-2 | A rail-side saving becomes a battery-side saving only through the regulator factor (buck 1/η ≈ 1.1-1.25, lower efficiency at light load; LDO V_bat/V_rail ≈ 1.15-3.2); until the topology is traced, both corners are stated. | § 3.2; F.010802-5/6 | RAM 0 · code 0 · cycles 0 · battery 0 | levers over- or under-stated by up to × 3 | WORKING |
| R.010802-3 | The battery voltage resolves consumption only to ≈ 60 mA per hour (absolute) or 20-30 mA (relative, § 3.7): a smaller difference can only be measured with an external meter, with test images keeping their battery-mode policies. Who measures what: C4.04.03 The player cannot measure its own consumption. | § 3.7 | RAM 0 · code ≈ 20 B for a test flag [D] · cycles 0 · battery 0 | decisions on noise | WORKING |
| R.010802-4 | The cut-off voltage also sets how long a switched-off player keeps its charge (≈ 14-27 days from 2 %, § 3.6): lowering it trades days of shelf life, RTC time and cell ageing for minutes of play. The threshold: C4.04.01 Battery cut-off and the write fence (C-12). | § 3.6 | RAM 0 · code 0 · cycles 0 · battery: ~24 mAh kept in the cell at power-off | a protection trip, RTC loss, faster ageing | WORKING (C-12) |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010802-1 | Balanced output at high volume | +26-40 mA average; runtime estimated from the state table, not from single-ended figures | T.03.252-W (4.4 mm run) |
| E.010802-2 | Deep idle on a buck rail at < 1 mA load | efficiency 50-70 %: battery saving smaller than the rail saving | T.01.812-B |
| E.010802-3 | Player left off after an automatic power-off | ≈ 14-27 days to a protection trip; after that the RTC is invalid and the first boot needs USB | T.01.813-B |
| E.010802-4 | "Time left" after a state change (screen on) | a state-table model reacts at once; the voltage corrects over hours | — |
| E.010802-5 | Energy test with VBUS present | the meter reads the system through the load-sharing path (± 15 %); policies kept in battery mode by a test flag | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010802-1 | Software fuel gauge (state table × time, corrected by voltage) | "time left" follows state changes at once instead of after minutes | RAM ≈ 88 B (20-entry table + accumulator) [D] · code ≈ 300 B [U] · cycles tens per state change · battery 0 | C4.04.02 Software fuel gauge: the right curve, resistance, relaxation | PENDING the meter campaign (T.01.812-B and the state-by-state meter tests) |
| O.010802-2 | Rank levers by battery mA using § 3.4 | design effort goes where hours are | RAM 0 · code 0 · cycles 0 · battery 0 | C4.02.01 Ranked levers | WORKING |

## 7. Corruption modes

None: capacity arithmetic damages nothing; the corruption that follows from running a cell low (a brown-out during a write) is
C.010801-1 in [A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](01-li-ion-cells.md) and the hold-up analysis of [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](04-regulators.md).

## 8. Protection and security

- A drain attack (a program keeping the player busy) costs runtime by § 3.4; detection by per-task energy accounting, reaction by
  throttling with the screen off (C4.03.07 Per-task energy accounting and drain throttling).
- A product claim such as "60-day standby" must be derivable from § 3.6; a claim the arithmetic cannot support is a trust issue, not a
  security one.

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Whole-device runtime and curve | **T.03.252-W** | 11-14 h with the power levers in; ≥ 10.5 h with today's build | < 10 h | Q_use, the I_avg model |
| Regulator topology per rail | **T.01.811-C**: continuity trace of U12-U16 outputs to the rails | at least the 1.8 V DAC rail identified as LDO or buck | — | R.010802-2 factors |
| LDO or buck on the DAC rail, by current step | **T.01.812-B**: DAC power-down step at the meter | ≈ 14.5 mA (LDO) or ≈ 8 mA (buck) | neither | R.010802-2 |
| Off-state current | **T.01.813-B**: µA meter in series at the battery pads, player off (device test) | 15-25 µA (inventory B) or 5-10 µA (A) | > 50 µA: an unexpected always-on load | § 3.6 |
| Self-discharge of this cell | T.01.813-B extended: OCV of a switched-off player after 30 days | 1-3 % per month | > 5 % per month | the 14-27-day shelf figure |

## 10. Cross-links

- **Up:** [A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](01-li-ion-cells.md) — the OCV curve, the loaded voltage and R_path these sums start from; [A1.08.04 Regulators: LDO vs buck, no DVFS, minimum battery voltage, hold-up time, no brown-out detector, the power latch](04-regulators.md) — what the regulators do with
  the cell voltage; [A3.14.01 Regulators and rails](../../board/14-regulators-and-rails/01-ldo-and-rails.md) — which parts might make which rail.
- **Down:** C4.03.01 Playback, screen off — the playback budget with the screen off, decomposed; C4.03.03 Paused and standby — paused and standby budgets (0.3-2.2 mA);
  C4.03.04 Off and shelf — off and shelf budgets; C4.02.01 Ranked levers — power levers ranked by battery mA; C4.04.02 Software fuel gauge: the right curve, resistance, relaxation — the fuel gauge and its state
  table; C4.04.03 The player cannot measure its own consumption — what the player can and cannot measure of itself; C4.03.07 Per-task energy accounting and drain throttling — per-task energy accounting.
- **Sideways:** [A1.01.01 Switching energy: αCV²f, short-circuit and glitch power, energy per core cycle](../01-cmos-and-logic/01-switching-energy.md) — where the energy goes inside the SoC; A4.01.03 State power: what the player draws in each state — measured state power of the device;
  R1.01.12 C-12 Battery thresholds: 3400 vs 3450 mV, and a possibly blind ADC — conflict C-12 on the thresholds.

## 11. Sources

- RKNanoD DS V1.8 t3-6 (SARADC, preliminary); CS43198 DS1156F2 t3-17; PCF8563 Rev 11.1 § 1-2 (relative of the RTC); SC70562x DS
  (© 2022, for the candidate charger); typical buck-converter datasheets (light-load efficiency); general Li-ion behaviour
  (self-discharge, DW01-class protection thresholds); published AP30 reviews (runtimes); munix@8e4d7b4
  services/power/include/munix/battery.h.
