# A1.08.05 Heat: sources, thermal resistance, case temperature, no sensor

> A1.08.05 · working draft, January 2027 · "today" means MUNIX as of 1 January 2027 (commit 8e4d7b4); newer versions may differ

## 1. Summary

**Question.** Where does heat come from in the AP30, how far does it raise temperatures, what limits apply, and what can software know
or do about it?
**Answer.** Every watt leaves through conduction into the board and case and then convection and radiation to the air: a part's junction
sits θ·P above its surroundings (T_j = T_amb + θ_JA·P), the case surface P/(h·A) above ambient. The worst case is **charging + loud
playback + full screen ≈ 1.5-2 W** in a 68 × 53 × 17 mm case (surface 0.0113 m²): natural convection alone (h ≈ 10 W/m²K) gives a
surface rise of **≈ 13-18 K**; with radiation (≈ 5-6 W/m²K more) **≈ 8-12 K** in still air, more in a pocket. The largest single source,
the linear charger (≈ 1 W at 0.8 A), limits itself by die-temperature foldback at 120 °C. **No temperature sensor is readable by
software** (the cell's NTC goes to the charger only); the only indirect signals are the charger's STAT line, the PVTM ring count
(relative, after calibration) and a charge that takes longer than expected. So thermal protection is hardware's; software assumes no
temperature, keeps its own heat low while charging, and lets error counters drive fallbacks for margins that shrink when hot.
**Status:** physics [S]; source figures [D] from [V]/[S]; sensing options [U] (T.01.304-W).

## 2. Facts

| F-id | Statement | Mark | Source |
|---|---|---|---|
| F.010805-1 | Limits: RKNanoD junction ≤ 125 °C (absolute maximum), ambient −10 to 85 °C recommended, and "the reference software will limit the chipset temperature about 85 °C"; CS43198 ambient −20 to +70 °C functional, absolute-maximum operating ambient −50 to +115 °C, gain drift ± 100 ppm/°C; the charger candidate cuts its current back at 120 °C die and charges only inside an NTC window of 45-80 % of VIN; Li-ion cells typically charge at 0-45 °C and discharge at −20 to 60 °C [S] (this cell's own sheet [U]); panel operating range [U]. (chip homes: [A2.00.01 SoC overview: the RKNanoD-G in the AP30](../../chip/00-overview/01-soc-overview.md), [A3.01.01 CS43198 DAC: identity and role on the board](../../board/01-cs43198-dac/01-identity-and-role.md), [A3.12.01 Charger: identity and behaviour](../../board/12-charger/01-identity-and-behaviour.md)) | [V prelim] / [V] / [V candidate] / [S] / [U] | RKNanoD DS V1.8 t3-1, t3-2 note ②; CS43198 DS1156F2 t3-2, t3-3, t3-4; SC70562x DS |
| F.010805-2 | Heat sources: the charger at 0.8 A from 5 V into a 3.7 V cell (5.0 − 3.7) × 0.8 = **1.0 W** (more than its 120 °C limit allows at 118 °C/W → folds back, [A1.08.03 Charging: CC/CV, the linear charger's thermal limit, what the SoC sees and cannot control](03-charging.md)); backlight at full 4 LEDs × 15-20 mA × 3.0-3.2 V ≈ 0.18-0.26 W plus the driver's drop (at the default brightness 29-39 mA, [A1.07.05 LED backlight and flicker: Talbot-Plateau, the driver's limits, IEEE 1789, PWM in the audio band](../07-electromechanics-and-perception/05-led-backlight-and-flicker.md)); headphone amplifier at full balanced output (2 × 137 mW out) ≈ 0.2-0.4 W (class-AB efficiency 40-60 % [S]); DAC 26 mW quiescent (1.8 V rails, VP 3.6 V, 44.1 kHz, no signal, 25 °C) + its Class H output stage; SoC tens of mW [U]; panel ≈ 15 mA × ~3 V ≈ 45 mW. | [D] / [V] / [S] / [U] | § 3.2; CS43198 DS1156F2 t3-17; vendor output figures ([A3.02.01 RT6863: identity, outputs and the level it can deliver](../../board/02-rt6863-amplifier/01-identity-and-outputs.md)) |
| F.010805-3 | Case 68 × 53 × 17 mm; surface 2·(68·53 + 68·17 + 53·17) mm² = **0.0113 m²**; natural convection h ≈ 10 W/m²K; radiation adds h_rad = 4εσT³ ≈ 5-6 W/m²K at 300-320 K with ε ≈ 0.9. | [V vendor spec] (size) / [D] / [S] | vendor specification; heat-transfer textbooks |
| F.010805-4 | Charger package θ_JA 118 °C/W (the DFN2×2 figure); a leaded package on a ground pour may be 60-80 °C/W. | [V SC70562x DS] (DFN) / [S] / [U] (ours) | SC70562x DS thermal table |
| F.010805-5 | No temperature sensor on the SoC or the board that software can read; no sensor part identified on the photographs; the NTC goes to the charger only (no firmware reads it: only ADC0 and ADC1 are ever used). | [V absence: TRM V1.0] / [M photo] / [V code] | RKNanoD TRM V1.0; board photographs |
| F.010805-6 | Indirect signals: charger STAT open with USB present while V_bat < 4.2 V = charging stopped, possibly by temperature; the PVTM ring count (slows as temperature rises, speeds with supply; with a regulated core supply it tracks die temperature; relative only; home [A2.05.06 PVTM: the on-chip ring-oscillator monitor](../../chip/05-pmu/06-pvtm.md)); a charge time longer than expected (foldback). | [V candidate] / [V] (PVTM exists) / [S] / [D] | SC70562x DS table 1; RKNanoD TRM V1.0 ch. 4 (PVTM); [A1.03.05 RC and ring oscillators: the panel's RC oscillator, the PVTM ring oscillator (temperature, entropy)](../03-clocks-and-oscillators/05-rc-and-ring-oscillators.md) |
| F.010805-7 | The player's own ≈ 0.5 W (≈ 115 mA × 3.7 V + backlight) and the charger's ≈ 1 W share the same small case. | [D] | F.010805-2 |

## 3. Derivation

### 3.1 Thermal resistance and the junction temperature
*Statement.* In steady state heat flow P through a thermal resistance θ raises the hot side by ΔT = θ·P: T_j = T_amb + θ_JA·P.
*Assumptions.* Linear conduction and convection, steady state [S]. *Instance* [D]: the charger at 1 W and 118 °C/W would rise 118 K: impossible
below its 120 °C regulation point at any ambient above 2 °C, so it folds back ([A1.08.03 Charging: CC/CV, the linear charger's thermal limit, what the SoC sees and cannot control](03-charging.md) § 3.3: I_max = (T_reg − T_amb)/(θ_JA·ΔV)).
Lower θ (board copper) raises the current it can sustain.

### 3.2 Case temperature from surface convection and radiation
*Statement.* ΔT_case = P/(h·A), h = h_conv + h_rad.
*Derivation* [D]: worst case P = 1.5-2 W (charging + loud playback + full screen: ≈ 1.0 + 0.26 + 0.4 + small terms, F.010805-2).
Convection only (h = 10 W/m²K, A = 0.0113 m²): **13-18 K**. With radiation (h ≈ 15-16 W/m²K): **8-12 K**. The convection-only figure is
conservative by about a third (the first version's "15-20 K" used A ≈ 0.01 m² and convection only). In a pocket both h and the effective
area fall and the ambient rises, so the rise is larger. The charger's foldback limits the largest term by itself.
*Breaks if* the heat is concentrated (a hot spot over the charger) rather than spread over the case: local skin temperature higher than the
average [U] (T.01.814-B measures both).

### 3.3 What software controls
*Statement.* Software controls the backlight (the largest software-controlled source after the charger), the amplifier's output only through
the volume (never silently), core clocks (tens of mW) and the screen; it controls nothing in the charger.
*Consequence* [D]: lowering the player's own power while charging lowers T_amb at the charger and so raises the charge current (about
1.2 % of I_max per K at a 35 °C case, [A1.08.03 Charging: CC/CV, the linear charger's thermal limit, what the SoC sees and cannot control](03-charging.md) § 3.4); brightness first, then clocks and core B. Leakage doubles every 10-20 K
([A1.01.02 Leakage and temperature: subthreshold and gate leakage at 55 nm, what PD_HIGH off saves](../01-cmos-and-logic/02-leakage-and-temperature.md)) but stays small; timing margins shrink when hot ([A1.01.08 PVT corners: why "works on one unit at room temperature" proves little, and which rules need margins](../01-cmos-and-logic/08-pvt-corners.md)).

### 3.4 What can be known without a sensor
*Statement.* Only relative or indirect indicators exist (F.010805-5/6).
*Consequences* [D]: (a) STAT open + USB + V < 4.2 V is "not charging (maybe temperature)", never "full"; (b) a PVTM count recorded at a cool
boot and read periodically can indicate a relative rise after calibration (T.01.304-W); (c) errors rise when hot: interfaces near their
limits fall back on error counts; (d) no decision may assume a temperature. An absolute temperature limit (the "about 85 °C" of the
reference software, F.010805-1) cannot be implemented on this board.

### 3.5 Cold
*Statement.* Cold is the other corner: cell resistance × 1.5 per 10 °C (deeper sags → the loaded cut-off powers off earlier: correct
behaviour), LCD response slows (ghosting), crystals shift tens of ppm (irrelevant except for the RTC) ([A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](01-li-ion-cells.md), [A1.07.04 LCD physics: a command-mode IPS panel, LC response, DC balance, and the tear theorem](../07-electromechanics-and-perception/04-lcd-physics.md),
[A1.03.01 Crystal oscillators: Pierce oscillator, start-up time, bias and drive level, XTAL_READY](../03-clocks-and-oscillators/01-crystal-oscillators.md)).

## 4. Hardware constraints (forced by facts; no choices)

| R-id | Constraint | Trace | Cost to follow | Cost of breaking | Design status |
| --- | --- | --- | --- | --- | --- |
| R.010805-1 | No software-readable temperature exists (F.010805-5): thermal protection can only be hardware's (charger foldback and NTC window, cell protection), and no software decision can rest on a temperature value. | § 3.4; F.010805-5 | RAM 0 · code 0 · cycles 0 · battery 0 | decisions on a value nobody measures | SETTLED (forced by F.010805-5) |
| R.010805-2 | STAT open with USB present and V < 4.2 V means the charger stopped for temperature, input or fault, not that the cell is full. How it is shown: C4.04.05 Charge indication. | § 3.4 (a) | RAM 0 · code ≈ 20 B (one extra compare) [D] · cycles < 10 per sample · battery 0 | "full" shown on a hot or cold cell that stopped | WORKING |
| R.010805-3 | The player's own dissipation heats the charger's surroundings and so lowers its current: every watt saved while charging speeds the charge, brightness being the largest software-controlled term. How the charge screen and a PVTM-driven reduction use it: C4.03.05 On USB and charging, C10.06.02 Heat: no sensor, indirect signs, margins. | § 3.3 | RAM 0 · code 0 (existing levers) · cycles 0 · battery: 0.18-0.26 W less with the backlight off instead of at full brightness [D] | slower charging; a warmer case | WORKING |
| R.010805-4 | Timing margins of the fastest interfaces (50 MHz storage, a fast panel strobe) shrink when hot and no thermometer warns of it: their only signal is their own error count. The fallbacks: C10.06.02 Heat: no sensor, indirect signs, margins, C8.01.03 Bus timing policy: ≥ 66 ns by default, faster only as a per-unit proven option. | § 3.4 (c); [A1.01.08 PVT corners: why "works on one unit at room temperature" proves little, and which rules need margins](../01-cmos-and-logic/08-pvt-corners.md) | RAM 4 B per interface (counter) · code ≈ 40 B [D] · cycles < 10 per error · battery 0 | failures that appear only when hot | WORKING |

## 5. Edge cases

| E-id | Situation | Required behaviour | Test id |
| --- | --- | --- | --- |
| E.010805-1 | Hot pocket + charging | charge time grows (foldback); "full" may be shown wrongly by a naive STAT reading (R.010805-2) | T.01.810-B |
| E.010805-2 | Cold (below 0 °C) | earlier cut-off under load (correct); LCD ghosting | T.03.252-W |
| E.010805-3 | Charging + loud balanced playback + full screen (worst case ≈ 1.5-2 W) | nothing to do beyond R.010805-3; the charger folds back by itself | T.01.814-B |
| E.010805-4 | Crystal frequency shifts with temperature | tens of ppm: irrelevant except the RTC | — |

## 6. Optimisations

| O-id | Optimisation | Gain | Cost (RAM · code · cycles · battery) | Used by | Status |
|---|---|---|---|---|---|
| O.010805-1 | Charge screen at the lowest clock, screen off after the timeout, core B off | raises I_max by lowering T_amb (the player's ≈ 0.5 W vs the charger's ≈ 1 W) | RAM 0 · code 0 (existing levers) · cycles 0 · battery: ≈ 0.3-0.5 W less heat [D] | C4.03.05 On USB and charging, D3.00.03 The charge screen: what namix shows and does while the player only charges | PENDING T.01.810-B |
| O.010805-2 | PVTM drift → lower brightness while charging and playing loud | cooler case, faster charge | RAM 8 B (baseline, last count) · code ≈ 100 B [U] · cycles one PVTM read every 10 s · battery 0 | C10.06.02 Heat: no sensor, indirect signs, margins | PENDING T.01.304-W |

## 7. Corruption modes

| C-id | What is damaged | How | Detection | Recovery | Prevention |
|---|---|---|---|---|---|
| C.010805-1 | data on marginal interfaces (storage at 50 MHz, panel strobe) | timing margin shrinks when hot | error counters | retry at the slower setting | R.010805-4 |
| C.010805-2 | the cell's life (slow) | charging or sitting hot (Li-ion ages faster at high temperature [S]) | none in software | none | the hardware NTC window; R.010805-3 |

## 8. Protection and security

- Software cannot use heat to harm the cell: the charger's NTC window (if wired, T.01.807-C), its foldback and the cell's protection act
  without software ([A1.08.03 Charging: CC/CV, the linear charger's thermal limit, what the SoC sees and cannot control](03-charging.md) § 3.6).
- Keeping the device busy to heat it is a drain; per-task accounting and throttling with the screen off apply (C4.03.07 Per-task energy accounting and drain throttling).

## 9. Open questions

| Q | Test id | Expected | Refuting | What it decides |
|---|---|---|---|---|
| Is PVTM a usable thermometer? | **T.01.304-W** | monotonic drift of a few % during 30 min of charging + loud play + full backlight | no change above noise | O.010805-2 |
| Does the player's own power reduce the charge current by heat? | **T.01.810-B** (see [A1.08.03 Charging: CC/CV, the linear charger's thermal limit, what the SoC sees and cannot control](03-charging.md)) | lower current when the player is busy | no difference | O.010805-1's value |
| How hot does the case get in the worst case? | **T.01.814-B**: contact or IR thermometer on the case centre and over the charger after 30 min of charging + loud balanced playback + full screen at room temperature | case ≈ 8-18 K above ambient; the spot over the charger higher | > 30 K: a thermal design problem to report; < 8 K: θ lower than modelled | § 3.2 model |
| Is the NTC wired to the charger? | **T.01.807-C** | connected | open | R.010805-1's premise |

## 10. Cross-links

- **Up:** [A3.00.13 Thermal](../../board/00-board/13-thermal.md) — board-level thermal facts; [A3.12.01 Charger: identity and behaviour](../../board/12-charger/01-identity-and-behaviour.md) — the charger, the largest heat source; [A1.08.03 Charging: CC/CV, the linear charger's thermal limit, what the SoC sees and cannot control](03-charging.md) — the thermal
  current limit it obeys.
- **Down:** C10.06.02 Heat: no sensor, indirect signs, margins — overheating: what may react and how, without a thermometer; C4.04.05 Charge indication — charge indication that reads STAT
  correctly; [A3.12.03 Charger: charge safety lives outside software](../../board/12-charger/03-safety-outside-software.md) — charge safety kept outside software; C4.03.05 On USB and charging — the charging budget and the charge screen's heat.
- **Sideways:** [A1.01.02 Leakage and temperature: subthreshold and gate leakage at 55 nm, what PD_HIGH off saves](../01-cmos-and-logic/02-leakage-and-temperature.md) — leakage against temperature; [A1.01.08 PVT corners: why "works on one unit at room temperature" proves little, and which rules need margins](../01-cmos-and-logic/08-pvt-corners.md) — process, voltage and temperature corners; [A1.03.05 RC and ring oscillators: the panel's RC oscillator, the PVTM ring oscillator (temperature, entropy)](../03-clocks-and-oscillators/05-rc-and-ring-oscillators.md) —
  ring oscillators and PVTM as a relative thermometer; [A1.08.01 Li-ion cells: open-circuit curve, internal resistance, temperature, ageing](01-li-ion-cells.md) — the cold cell.

## 11. Sources

- RKNanoD DS V1.8 t3-1, t3-2 (note ②; preliminary); RKNanoD TRM V1.0 ch. 4 (PVTM); CS43198 DS1156F2 t3-2, t3-3, t3-4, t3-17;
  SC70562x DS (candidate charger); heat transfer by natural convection and radiation (textbook values); class-AB amplifier efficiency;
  vendor specification (case size).
